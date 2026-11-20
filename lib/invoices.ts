import { cache } from "react";
import { z } from "zod";
import { type DiscountType, type InvoiceStatus } from "@/app/generated/prisma/client";
import { getBusinessProfile, isCurrencyCode } from "@/lib/business-profile";
import { listClients } from "@/lib/clients";
import type { EstimateDetail } from "@/lib/estimates";
import { isValidId } from "@/lib/form";
import {
  INVOICE_FIELDS,
  DUE_DATE_TOO_LATE_ERROR,
  addDays,
  blankInvoiceHeader,
  isCalendarDate,
  parsePaymentTerms,
  type DiscountField,
  type InvoiceFailure,
  type InvoiceField,
  type LineField,
} from "@/lib/invoice-fields";
import { type DiscountInput, type InvoiceAmounts } from "@/lib/invoice-math";
import {
  INVALID_ERROR,
  ITEMS_READ_ERROR,
  checkedAmounts,
  collectIssues,
  dateField,
  formReader,
  parseLinesAndDiscount,
  toDate,
  type ParsedLine,
} from "@/lib/line-items-form";
import type { InvoiceExportRow } from "@/lib/csv-export";
import { invoiceWhere, type DateRange, type InvoiceFilters } from "@/lib/invoice-filters";
import {
  mergeActivity,
  revenueMonths,
  summarizeMonthlyRevenue,
  type Activity,
  type CurrencyRevenue,
} from "@/lib/dashboard";
import { summarizeInvoiceStats, type InvoiceStats } from "@/lib/invoice-stats";
import { paymentBalance } from "@/lib/payments";
import { summarizeReport, summarizeRevenue, type InvoiceReport, type ReportRevenue } from "@/lib/reports";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth-session";
import { getInvoiceSettings } from "@/lib/invoice-settings";
import { listServices } from "@/lib/services";
import { type UnitType } from "@/lib/units";
import { optionalText } from "@/lib/validation";

export { INVALID_ERROR } from "@/lib/line-items-form";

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

export type ParsedInvoice = {
  clientId: string;
  currency: string;
  issueDate: Date;
  dueDate: Date;
  notes: string | null;
  paymentTermsDays: number | null;
  paymentInstructions: string | null;
  discount: DiscountInput | null;
  items: ParsedLine[];
  amounts: InvoiceAmounts;
};

export function parseInvoiceForm(
  formData: FormData,
): { ok: true; data: ParsedInvoice } | { ok: false; result: InvoiceFailure } {
  const read = formReader(formData);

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
    collectIssues(header.error.issues, [], fieldErrors);
    if (termsDays !== null && fieldErrors.dueDate) {
      // A derived date can only fail by passing year 9999; report it on the terms.
      delete fieldErrors.dueDate;
      if (termsApply) fieldErrors.paymentTerms = DUE_DATE_TOO_LATE_ERROR;
    }
  }

  const lines = parseLinesAndDiscount(read, "invoice", fieldErrors);
  if (lines.status === "unreadable") return { ok: false, result: { success: false, error: ITEMS_READ_ERROR } };

  if (!header.success || !terms.ok || lines.status !== "ok") {
    return { ok: false, result: { success: false, error: INVALID_ERROR, fieldErrors } };
  }

  const checked = checkedAmounts(lines.items, lines.discount, "invoice");
  if (!checked.ok) return { ok: false, result: checked.result };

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
      discount: lines.discount,
      items: lines.items,
      amounts: checked.amounts,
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
  return {
    profile,
    clients,
    services,
    defaultTaxRate: settings.defaultTaxRate,
    headerDefaults: {
      paymentTermsDays: settings.defaultPaymentTermsDays,
      paymentInstructions: settings.defaultPaymentInstructions,
    },
    footerText: settings.footerText,
    template: settings.invoiceTemplate,
  };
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
  // Sum of the invoice's payments, for deriving its status.
  paid: string;
};

export type InvoiceItemDTO = {
  id: string;
  serviceId: string | null;
  description: string;
  quantity: string;
  unitType: UnitType | null;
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
  balance: string;
  // The estimate this invoice was converted from, if it still exists.
  sourceEstimate: { id: string; number: string } | null;
};

export type InvoiceFormValues = {
  header: Record<InvoiceField, string>;
  lines: Record<LineField, string>[];
  discount: Record<DiscountField, string>;
};

// Pre-fills a new invoice from an existing one. Number, status and payments are
// never copied. The issue date is `today`; the due date follows the copied terms,
// or starts blank so an old due date is never carried over silently.
export function duplicateFormValues(invoice: InvoiceDetail, today: string): InvoiceFormValues {
  const days = invoice.paymentTermsDays;
  return {
    header: {
      clientId: invoice.clientId,
      currency: invoice.currency,
      issueDate: today,
      paymentTerms: days === null ? "" : String(days),
      dueDate: days === null ? "" : addDays(today, days),
      notes: invoice.notes ?? "",
      paymentInstructions: invoice.paymentInstructions ?? "",
    },
    // Stored snapshot values, already in position order, never current service prices.
    lines: invoice.items.map((item) => ({
      serviceId: item.serviceId ?? "",
      description: item.description,
      quantity: item.quantity,
      unitType: item.unitType ?? "",
      unitPrice: item.unitPrice,
      taxRate: item.taxRate,
    })),
    discount: { discountType: invoice.discountType ?? "", discountValue: invoice.discountValue ?? "" },
  };
}

// Pre-fills a new invoice from an estimate's stored snapshot. Terms and
// instructions start from the Settings defaults, like a blank invoice; the
// estimate's number, status and expiry date are never copied.
export function estimateInvoiceFormValues(
  estimate: EstimateDetail,
  today: string,
  defaults: Parameters<typeof blankInvoiceHeader>[2],
): InvoiceFormValues {
  return {
    header: {
      ...blankInvoiceHeader(today, estimate.currency, defaults),
      clientId: estimate.clientId,
      notes: estimate.notes ?? "",
    },
    // Stored snapshot values, already in position order, never current service prices.
    lines: estimate.items.map((item) => ({
      serviceId: item.serviceId ?? "",
      description: item.description,
      quantity: item.quantity,
      unitType: item.unitType ?? "",
      unitPrice: item.unitPrice,
      taxRate: item.taxRate,
    })),
    discount: { discountType: estimate.discountType ?? "", discountValue: estimate.discountValue ?? "" },
  };
}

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

// Lists also read payment amounts so each row's status can be derived.
const LIST_ROW_SELECT = { ...LIST_SELECT, payments: { select: { amount: true } } } as const;

type Money = { toFixed(digits: number): string };
type ListRow = Omit<InvoiceListItem, "issueDate" | "dueDate" | "total" | "paid"> & {
  issueDate: Date;
  dueDate: Date;
  total: Money;
  payments: { amount: Money }[];
};

const toListItem = ({ payments, ...row }: ListRow): InvoiceListItem => ({
  ...row,
  issueDate: toDateString(row.issueDate),
  dueDate: toDateString(row.dueDate),
  total: row.total.toFixed(2),
  paid: paymentBalance(row.total.toFixed(2), payments.map((payment) => payment.amount.toFixed(2))).paid,
});

const NEWEST_FIRST = [{ createdAt: "desc" as const }, { number: "desc" as const }];

// Status filtering needs today's date, so the page applies filterByStatus itself.
export async function listInvoices(filters?: InvoiceFilters): Promise<InvoiceListItem[]> {
  // Pages are not protected by the (app) layout alone, so every loader checks the
  // session itself.
  const { id: userId } = await requireUser();
  const rows = await prisma.invoice.findMany({
    where: invoiceWhere(userId, filters),
    orderBy: NEWEST_FIRST,
    select: LIST_ROW_SELECT,
  });
  return rows.map(toListItem);
}

// The list rows plus the totals breakdown, for the CSV export. Same scope and
// order as listInvoices; the route applies filterByStatus.
export async function listInvoicesForExport(filters: InvoiceFilters): Promise<InvoiceExportRow[]> {
  const { id: userId } = await requireUser();
  const rows = await prisma.invoice.findMany({
    where: invoiceWhere(userId, filters),
    orderBy: NEWEST_FIRST,
    select: { ...LIST_ROW_SELECT, clientEmail: true, subtotal: true, discountTotal: true, taxTotal: true },
  });
  return rows.map(({ clientEmail, subtotal, discountTotal, taxTotal, ...row }) => ({
    ...toListItem(row),
    clientEmail,
    subtotal: subtotal.toFixed(2),
    discountTotal: discountTotal.toFixed(2),
    taxTotal: taxTotal.toFixed(2),
  }));
}

// The currencies the user's invoices use, for the list's currency filter.
export async function listInvoiceCurrencies(): Promise<string[]> {
  const { id: userId } = await requireUser();
  const rows = await prisma.invoice.findMany({
    where: { userId },
    distinct: ["currency"],
    orderBy: { currency: "asc" },
    select: { currency: true },
  });
  return rows.map((row) => row.currency);
}

// The dashboard feed: invoices created and payments recorded, newest first.
export async function listRecentActivity(limit: number): Promise<Activity[]> {
  const { id: userId } = await requireUser();
  const [invoices, payments] = await Promise.all([
    prisma.invoice.findMany({
      where: { userId },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: limit,
      select: { id: true, createdAt: true, number: true, clientName: true, total: true, currency: true },
    }),
    prisma.payment.findMany({
      where: { userId },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: limit,
      select: { id: true, invoiceId: true, createdAt: true, amount: true, invoice: { select: { number: true, currency: true } } },
    }),
  ]);
  return mergeActivity(
    invoices.map((row) => ({
      kind: "invoice" as const,
      id: row.id,
      invoiceId: row.id,
      at: row.createdAt.toISOString(),
      number: row.number,
      clientName: row.clientName,
      total: row.total.toFixed(2),
      currency: row.currency,
    })),
    payments.map((row) => ({
      kind: "payment" as const,
      id: row.id,
      invoiceId: row.invoiceId,
      at: row.createdAt.toISOString(),
      number: row.invoice.number,
      amount: row.amount.toFixed(2),
      currency: row.invoice.currency,
    })),
    limit,
  );
}

// Payments received per currency for the months ending with `today`'s (YYYY-MM-DD, UTC).
export async function getMonthlyRevenue(today: string): Promise<CurrencyRevenue[]> {
  const { id: userId } = await requireUser();
  const months = revenueMonths(today);
  const rows = await prisma.payment.findMany({
    where: { userId, paymentDate: { gte: new Date(`${months[0]}-01T00:00:00Z`), lte: new Date(`${today}T00:00:00Z`) } },
    select: { amount: true, paymentDate: true, invoice: { select: { currency: true } } },
  });
  return summarizeMonthlyRevenue(
    rows.map((row) => ({
      currency: row.invoice.currency,
      paymentDate: toDateString(row.paymentDate),
      amount: row.amount.toFixed(2),
    })),
    months,
  );
}

// Dashboard totals from each invoice's derived status (see lib/invoice-stats.ts).
// `today` is YYYY-MM-DD, UTC.
export async function getInvoiceStats(today: string): Promise<InvoiceStats> {
  const { id: userId } = await requireUser();
  const rows = await prisma.invoice.findMany({
    where: { userId },
    select: { status: true, currency: true, dueDate: true, total: true, payments: { select: { amount: true } } },
  });
  return summarizeInvoiceStats(
    rows.map((row) => ({
      status: row.status,
      currency: row.currency,
      dueDate: toDateString(row.dueDate),
      total: row.total.toFixed(2),
      payments: row.payments.map((payment) => payment.amount.toFixed(2)),
    })),
    today,
  );
}

export type Report = InvoiceReport & { revenue: ReportRevenue[] };

// The financial report for the applied range (inclusive, YYYY-MM-DD, UTC).
// Invoice sections cover invoices issued in the range and revenue covers
// payments dated in it; statuses are derived as of `today`.
export async function getReport(range: Pick<DateRange, "from" | "to">, today: string): Promise<Report> {
  const { id: userId } = await requireUser();
  const bounds =
    range.from || range.to
      ? { ...(range.from && { gte: toDate(range.from) }), ...(range.to && { lte: toDate(range.to) }) }
      : undefined;
  const [invoices, payments] = await Promise.all([
    prisma.invoice.findMany({
      where: { userId, ...(bounds && { issueDate: bounds }) },
      select: {
        id: true,
        number: true,
        clientId: true,
        issueDate: true,
        dueDate: true,
        status: true,
        currency: true,
        total: true,
        payments: { select: { amount: true } },
        client: { select: { name: true, companyName: true } },
      },
    }),
    prisma.payment.findMany({
      where: { userId, ...(bounds && { paymentDate: bounds }) },
      select: { amount: true, paymentDate: true, invoice: { select: { currency: true } } },
    }),
  ]);
  const report = summarizeReport(
    invoices.map((row) => ({
      id: row.id,
      number: row.number,
      clientId: row.clientId,
      clientName: row.client.name,
      clientCompanyName: row.client.companyName,
      issueDate: toDateString(row.issueDate),
      dueDate: toDateString(row.dueDate),
      status: row.status,
      currency: row.currency,
      total: row.total.toFixed(2),
      payments: row.payments.map((payment) => payment.amount.toFixed(2)),
    })),
    today,
  );
  const revenue = summarizeRevenue(
    payments.map((row) => ({
      currency: row.invoice.currency,
      paymentDate: toDateString(row.paymentDate),
      amount: row.amount.toFixed(2),
    })),
  );
  return { ...report, revenue };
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
          unitType: true,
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
      sourceEstimate: { select: { id: true, number: true } },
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
