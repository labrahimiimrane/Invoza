import { cache } from "react";
import { z } from "zod";
import { type DiscountType, type EstimateStatus } from "@/app/generated/prisma/client";
import { requireUser } from "@/lib/auth-session";
import { isCurrencyCode } from "@/lib/business-profile";
import {
  ESTIMATE_FIELDS,
  EXPIRY_BEFORE_ISSUE_ERROR,
  type EstimateFailure,
  type EstimateField,
} from "@/lib/estimate-fields";
import type { LinkedInvoice } from "@/lib/estimate-status";
import { isValidId } from "@/lib/form";
import type { DiscountField, LineField } from "@/lib/invoice-fields";
import type { DiscountInput, InvoiceAmounts } from "@/lib/invoice-math";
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
import { prisma } from "@/lib/prisma";
import type { UnitType } from "@/lib/units";
import { optionalText } from "@/lib/validation";

const headerSchema = z
  .object({
    clientId: z.string().trim().refine(isValidId, "Choose a client"),
    currency: z.string().trim().refine(isCurrencyCode, "Choose a currency"),
    issueDate: dateField,
    expiryDate: z.string().trim().min(1, "Enter an expiry date").pipe(dateField),
    notes: optionalText(2000, "Notes"),
  })
  // ISO dates compare correctly as strings.
  .refine((value) => value.expiryDate >= value.issueDate, { path: ["expiryDate"], message: EXPIRY_BEFORE_ISSUE_ERROR });

export type ParsedEstimate = {
  clientId: string;
  currency: string;
  issueDate: Date;
  expiryDate: Date;
  notes: string | null;
  discount: DiscountInput | null;
  items: ParsedLine[];
  amounts: InvoiceAmounts;
};

// Same line, discount and amount rules as parseInvoiceForm.
export function parseEstimateForm(
  formData: FormData,
): { ok: true; data: ParsedEstimate } | { ok: false; result: EstimateFailure } {
  const read = formReader(formData);
  const fieldErrors: Record<string, string> = {};

  const header = headerSchema.safeParse(Object.fromEntries(ESTIMATE_FIELDS.map((field) => [field, read(field)])));
  if (!header.success) collectIssues(header.error.issues, [], fieldErrors);

  const lines = parseLinesAndDiscount(read, "estimate", fieldErrors);
  if (lines.status === "unreadable") return { ok: false, result: { success: false, error: ITEMS_READ_ERROR } };
  if (!header.success || lines.status !== "ok") {
    return { ok: false, result: { success: false, error: INVALID_ERROR, fieldErrors } };
  }

  const checked = checkedAmounts(lines.items, lines.discount, "estimate");
  if (!checked.ok) return { ok: false, result: checked.result };

  return {
    ok: true,
    data: {
      clientId: header.data.clientId,
      currency: header.data.currency,
      issueDate: toDate(header.data.issueDate),
      expiryDate: toDate(header.data.expiryDate),
      notes: header.data.notes,
      discount: lines.discount,
      items: lines.items,
      amounts: checked.amounts,
    },
  };
}

// Decimals cross to the UI as fixed 2-decimal strings and @db.Date columns
// (UTC midnight) as YYYY-MM-DD.
export type EstimateListItem = {
  id: string;
  number: string;
  clientName: string;
  clientCompanyName: string | null;
  issueDate: string;
  expiryDate: string;
  status: EstimateStatus;
  total: string;
  currency: string;
};

export type EstimateItemDTO = {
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

export type EstimateDetail = EstimateListItem & {
  clientId: string;
  clientEmail: string | null;
  clientBillingAddress: string | null;
  notes: string | null;
  subtotal: string;
  discountType: DiscountType | null;
  discountValue: string | null;
  discountTotal: string;
  taxTotal: string;
  items: EstimateItemDTO[];
  // The invoice converted from this estimate, if one still exists.
  invoice: LinkedInvoice | null;
};

export type EstimateFormValues = {
  header: Record<EstimateField, string>;
  lines: Record<LineField, string>[];
  discount: Record<DiscountField, string>;
};

const toDateString = (date: Date) => date.toISOString().slice(0, 10);

const LIST_SELECT = {
  id: true,
  number: true,
  clientName: true,
  clientCompanyName: true,
  issueDate: true,
  expiryDate: true,
  status: true,
  total: true,
  currency: true,
} as const;

export async function listEstimates(): Promise<EstimateListItem[]> {
  // Pages are not protected by the (app) layout alone, so every loader checks the session.
  const { id: userId } = await requireUser();
  const rows = await prisma.estimate.findMany({
    where: { userId },
    orderBy: [{ issueDate: "desc" }, { createdAt: "desc" }],
    select: LIST_SELECT,
  });
  return rows.map((row) => ({
    ...row,
    issueDate: toDateString(row.issueDate),
    expiryDate: toDateString(row.expiryDate),
    total: row.total.toFixed(2),
  }));
}

// cache() shares one lookup between generateMetadata and the page in a single render.
// Another user's estimate is a miss, exactly like a missing one.
export const getEstimate = cache(async (id: string): Promise<EstimateDetail | null> => {
  const { id: userId } = await requireUser();
  if (!isValidId(id)) return null;
  const row = await prisma.estimate.findUnique({
    where: { id, userId },
    select: {
      ...LIST_SELECT,
      clientId: true,
      clientEmail: true,
      clientBillingAddress: true,
      notes: true,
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
      invoice: { select: { id: true, number: true } },
    },
  });
  if (!row) return null;
  return {
    ...row,
    issueDate: toDateString(row.issueDate),
    expiryDate: toDateString(row.expiryDate),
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
  };
});

// The edit form starts from the stored snapshot values, never current service prices.
export function estimateFormValues(estimate: EstimateDetail): EstimateFormValues {
  return {
    header: {
      clientId: estimate.clientId,
      currency: estimate.currency,
      issueDate: estimate.issueDate,
      expiryDate: estimate.expiryDate,
      notes: estimate.notes ?? "",
    },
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
