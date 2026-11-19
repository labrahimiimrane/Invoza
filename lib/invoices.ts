import { cache } from "react";
import { z } from "zod";
import { Prisma, type DiscountType, type InvoiceStatus } from "@/app/generated/prisma/client";
import { getBusinessProfile, isCurrencyCode } from "@/lib/business-profile";
import { listClients } from "@/lib/clients";
import { isValidId } from "@/lib/form";
import {
  INVOICE_FIELDS,
  MAX_LINES,
  DUE_DATE_TOO_LATE_ERROR,
  addDays,
  isCalendarDate,
  isValidQuantity,
  parsePaymentTerms,
  type InvoiceFailure,
} from "@/lib/invoice-fields";
import {
  DISCOUNT_TOO_LARGE_ERROR,
  calculateInvoice,
  parseDiscount,
  type DiscountInput,
  type InvoiceAmounts,
} from "@/lib/invoice-math";
import { DECIMAL_2DP, RATE_2DP, isRateInRange } from "@/lib/money";
import { paymentBalance } from "@/lib/payments";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth-session";
import { getInvoiceSettings } from "@/lib/invoice-settings";
import { listServices } from "@/lib/services";
import { optionalText } from "@/lib/validation";

export const INVALID_ERROR = "Please fix the highlighted fields.";
const ITEMS_READ_ERROR = "Something went wrong reading the line items. Try again.";

const dateField = z.string().trim().refine(isCalendarDate, "Enter a valid date");

const headerSchema = z
  .object({
    clientId: z.string().trim().refine(isValidId, "Choose a client"),
    currency: z.string().trim().refine(isCurrencyCode, "Choose a currency"),
    issueDate: dateField,
    dueDate: dateField,
    notes: optionalText(2000, "Notes"),
    paymentInstructions: optionalText(2000, "Payment instructions"),
  })
  // ISO dates compare correctly as strings.
  .refine((value) => value.dueDate >= value.issueDate, {
    path: ["dueDate"],
    message: "Due date can't be before the issue date",
  });

const lineSchema = z.object({
  serviceId: z
    .string()
    .refine((value) => value === "" || isValidId(value), "Choose a service or Custom item")
    .transform((value) => (value === "" ? null : value)),
  description: z.string().trim().min(1, "Describe this line").max(500, "Description must be 500 characters or fewer"),
  quantity: z
    .string()
    .trim()
    .refine(isValidQuantity, "Enter a quantity greater than 0, up to 2 decimals"),
  unitPrice: z.string().trim().regex(DECIMAL_2DP, "Enter an amount like 150 or 150.50"),
  taxRate: z
    .string()
    .trim()
    .refine((value) => RATE_2DP.test(value) && isRateInRange(value), "Enter a rate between 0 and 100, up to 2 decimals"),
});

const itemsSchema = z
  .array(lineSchema)
  .min(1, "Please add at least one line item.")
  .max(MAX_LINES, `An invoice can have up to ${MAX_LINES} lines.`);

export type ParsedInvoice = {
  clientId: string;
  currency: string;
  issueDate: Date;
  dueDate: Date;
  notes: string | null;
  paymentTermsDays: number | null;
  paymentInstructions: string | null;
  discount: DiscountInput | null;
  items: z.output<typeof lineSchema>[];
  amounts: InvoiceAmounts;
};

const toDate = (value: string) => new Date(`${value}T00:00:00Z`);

const collect = (issues: z.core.$ZodIssue[], prefix: string[], into: Record<string, string>) => {
  for (const issue of issues) {
    const key = [...prefix, ...issue.path.map(String)].join(".");
    into[key || "items"] ??= issue.message;
  }
};

export function parseInvoiceForm(
  formData: FormData,
): { ok: true; data: ParsedInvoice } | { ok: false; result: InvoiceFailure } {
  const read = (name: string) => {
    const value = formData.get(name);
    return typeof value === "string" ? value : "";
  };

  let rawItems: unknown;
  try {
    rawItems = JSON.parse(read("items"));
  } catch {
    return { ok: false, result: { success: false, error: ITEMS_READ_ERROR } };
  }

  const fieldErrors: Record<string, string> = {};
  const terms = parsePaymentTerms(read("paymentTerms"));
  if (!terms.ok) fieldErrors.paymentTerms = terms.error;
  const termsDays = terms.ok ? terms.days : null;

  const headerInput: Record<string, string> = Object.fromEntries(INVOICE_FIELDS.map((field) => [field, read(field)]));
  // With terms set, the due date is derived from the issue date and the submitted
  // one is ignored: the form shows it read-only, so it never gets its own error.
  const termsApply = termsDays !== null && isCalendarDate(headerInput.issueDate.trim());
  if (termsApply) headerInput.dueDate = addDays(headerInput.issueDate.trim(), termsDays);
  const header = headerSchema.safeParse(headerInput);
  if (!header.success) {
    collect(header.error.issues, [], fieldErrors);
    if (termsDays !== null && fieldErrors.dueDate) {
      // A derived date can only fail by passing year 9999; report it on the terms.
      delete fieldErrors.dueDate;
      if (termsApply) fieldErrors.paymentTerms = DUE_DATE_TOO_LATE_ERROR;
    }
  }

  const items = itemsSchema.safeParse(rawItems);
  if (!items.success) {
    // A non-array payload or wrong-typed line is a client bug, not user input.
    const malformed = items.error.issues.some(
      (issue) => issue.code === "invalid_type" && (issue.path.length === 0 || issue.path.length === 2),
    );
    if (malformed) return { ok: false, result: { success: false, error: ITEMS_READ_ERROR } };
    collect(items.error.issues, ["items"], fieldErrors);
  }

  const discount = parseDiscount(read("discountType"), read("discountValue"));
  if (!discount.ok) fieldErrors.discountValue = discount.error;

  if (!header.success || !terms.ok || !items.success || !discount.ok) {
    return { ok: false, result: { success: false, error: INVALID_ERROR, fieldErrors } };
  }

  const amounts = calculateInvoice(items.data, discount.discount);
  if (amounts.discountTooLarge) {
    fieldErrors.discountValue = DISCOUNT_TOO_LARGE_ERROR;
    return { ok: false, result: { success: false, error: INVALID_ERROR, fieldErrors } };
  }
  if (amounts.oversizedLines.length > 0) {
    for (const index of amounts.oversizedLines) fieldErrors[`items.${index}.unitPrice`] = "This line total is too large";
    return { ok: false, result: { success: false, error: INVALID_ERROR, fieldErrors } };
  }
  if (amounts.oversizedTotal) {
    return { ok: false, result: { success: false, error: "The invoice total is too large." } };
  }

  return {
    ok: true,
    data: {
      clientId: header.data.clientId,
      currency: header.data.currency,
      issueDate: toDate(header.data.issueDate),
      dueDate: toDate(header.data.dueDate),
      notes: header.data.notes,
      paymentTermsDays: termsDays,
      paymentInstructions: header.data.paymentInstructions,
      discount: discount.discount,
      items: items.data,
      amounts,
    },
  };
}

export async function getInvoiceFormData() {
  const [profile, clients, services, settings] = await Promise.all([
    getBusinessProfile(),
    listClients(),
    listServices(),
    getInvoiceSettings(),
  ]);
  return { profile, clients, services, defaultTaxRate: settings.defaultTaxRate };
}

// Decimals cross the server/client boundary as fixed 2-decimal strings and
// @db.Date columns (UTC midnight) as YYYY-MM-DD.
export type InvoiceListItem = {
  id: string;
  number: string;
  clientName: string;
  clientCompanyName: string | null;
  issueDate: string;
  dueDate: string;
  status: InvoiceStatus;
  total: string;
  currency: string;
};

export type InvoiceItemDTO = {
  id: string;
  serviceId: string | null;
  description: string;
  quantity: string;
  unitPrice: string;
  taxRate: string;
  lineTotal: string;
  discountAllocation: string;
};

export type PaymentDTO = {
  id: string;
  amount: string;
  paymentDate: string;
  method: string;
  reference: string | null;
  notes: string | null;
};

export type InvoiceDetail = InvoiceListItem & {
  clientId: string;
  clientEmail: string | null;
  clientBillingAddress: string | null;
  notes: string | null;
  paymentTermsDays: number | null;
  paymentInstructions: string | null;
  subtotal: string;
  discountType: DiscountType | null;
  discountValue: string | null;
  discountTotal: string;
  taxTotal: string;
  items: InvoiceItemDTO[];
  payments: PaymentDTO[];
  paid: string;
  balance: string;
};

const toDateString = (date: Date) => date.toISOString().slice(0, 10);

const LIST_SELECT = {
  id: true,
  number: true,
  clientName: true,
  clientCompanyName: true,
  issueDate: true,
  dueDate: true,
  status: true,
  total: true,
  currency: true,
} as const;

type ListRow = Omit<InvoiceListItem, "issueDate" | "dueDate" | "total"> & {
  issueDate: Date;
  dueDate: Date;
  total: { toFixed(digits: number): string };
};

const toListItem = (row: ListRow): InvoiceListItem => ({
  ...row,
  issueDate: toDateString(row.issueDate),
  dueDate: toDateString(row.dueDate),
  total: row.total.toFixed(2),
});

const NEWEST_FIRST = [{ createdAt: "desc" as const }, { number: "desc" as const }];

export async function listInvoices(): Promise<InvoiceListItem[]> {
  // Pages are not protected by the (app) layout alone, so every loader checks the
  // session itself.
  const { id: userId } = await requireUser();
  const rows = await prisma.invoice.findMany({ where: { userId }, orderBy: NEWEST_FIRST, select: LIST_SELECT });
  return rows.map(toListItem);
}

export async function listRecentInvoices(limit: number): Promise<InvoiceListItem[]> {
  const { id: userId } = await requireUser();
  const rows = await prisma.invoice.findMany({ where: { userId }, orderBy: NEWEST_FIRST, select: LIST_SELECT, take: limit });
  return rows.map(toListItem);
}

// One total per currency, never converted. Amounts are fixed 2-decimal strings.
export type StatGroup = { count: number; totals: { currency: string; amount: string }[] };
export type InvoiceStats = { outstanding: StatGroup; overdue: StatGroup; paid: StatGroup; draftCount: number };

type Decimal = InstanceType<typeof Prisma.Decimal>;

// Sums stay in Decimal; an empty group's _sum is null and counts as 0.
function sumByCurrency(rows: { currency: string; count: number; sum: Decimal | null }[]): StatGroup {
  const byCurrency = new Map<string, Decimal>();
  let count = 0;
  for (const row of rows) {
    count += row.count;
    byCurrency.set(row.currency, (byCurrency.get(row.currency) ?? new Prisma.Decimal(0)).plus(row.sum ?? 0));
  }
  const totals = [...byCurrency]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([currency, amount]) => ({ currency, amount: amount.toFixed(2) }));
  return { count, totals };
}

// Overdue is derived as in lib/invoice-status.ts: unpaid and due before `today`
// (YYYY-MM-DD, UTC), or a legacy stored OVERDUE. Outstanding includes overdue.
export async function getInvoiceStats(today: string): Promise<InvoiceStats> {
  const { id: userId } = await requireUser();
  const [byStatus, overdue] = await Promise.all([
    prisma.invoice.groupBy({ by: ["status", "currency"], where: { userId }, _sum: { total: true }, _count: { _all: true } }),
    prisma.invoice.groupBy({
      by: ["currency"],
      where: { userId, OR: [{ status: "UNPAID", dueDate: { lt: new Date(`${today}T00:00:00Z`) } }, { status: "OVERDUE" }] },
      _sum: { total: true },
      _count: { _all: true },
    }),
  ]);
  const rows = (statuses: InvoiceStatus[]) =>
    byStatus
      .filter((row) => statuses.includes(row.status))
      .map((row) => ({ currency: row.currency, count: row._count._all, sum: row._sum.total }));

  return {
    outstanding: sumByCurrency(rows(["UNPAID", "OVERDUE"])),
    overdue: sumByCurrency(overdue.map((row) => ({ currency: row.currency, count: row._count._all, sum: row._sum.total }))),
    paid: sumByCurrency(rows(["PAID"])),
    draftCount: rows(["DRAFT"]).reduce((total, row) => total + row.count, 0),
  };
}

// cache() shares one lookup between generateMetadata and the page in a single render.
export const getInvoice = cache(async (id: string): Promise<InvoiceDetail | null> => {
  const { id: userId } = await requireUser();
  const row = await prisma.invoice.findUnique({
    where: { id, userId },
    select: {
      ...LIST_SELECT,
      clientId: true,
      clientEmail: true,
      clientBillingAddress: true,
      notes: true,
      paymentTermsDays: true,
      paymentInstructions: true,
      subtotal: true,
      discountType: true,
      discountValue: true,
      discountTotal: true,
      taxTotal: true,
      items: {
        orderBy: { position: "asc" },
        select: {
          id: true,
          serviceId: true,
          description: true,
          quantity: true,
          unitPrice: true,
          taxRate: true,
          lineTotal: true,
          discountAllocation: true,
        },
      },
      payments: {
        orderBy: [{ paymentDate: "asc" }, { createdAt: "asc" }],
        select: { id: true, amount: true, paymentDate: true, method: true, reference: true, notes: true },
      },
    },
  });
  if (!row) return null;
  return {
    ...paymentBalance(row.total.toFixed(2), row.payments.map((payment) => payment.amount.toFixed(2))),
    ...row,
    issueDate: toDateString(row.issueDate),
    dueDate: toDateString(row.dueDate),
    subtotal: row.subtotal.toFixed(2),
    discountValue: row.discountValue?.toFixed(2) ?? null,
    discountTotal: row.discountTotal.toFixed(2),
    taxTotal: row.taxTotal.toFixed(2),
    total: row.total.toFixed(2),
    items: row.items.map((item) => ({
      ...item,
      quantity: item.quantity.toFixed(2),
      unitPrice: item.unitPrice.toFixed(2),
      taxRate: item.taxRate.toFixed(2),
      lineTotal: item.lineTotal.toFixed(2),
      discountAllocation: item.discountAllocation.toFixed(2),
    })),
    payments: row.payments.map((payment) => ({
      ...payment,
      amount: payment.amount.toFixed(2),
      paymentDate: toDateString(payment.paymentDate),
    })),
  };
});
