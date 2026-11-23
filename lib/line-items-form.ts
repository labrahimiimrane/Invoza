// Line-item, discount and amount parsing shared by the invoice and estimate
// forms, so both apply exactly the same rules. Pure: no database or session.
import { z } from "zod";
import { isValidId } from "@/lib/form";
import { MAX_LINES, isCalendarDate, isValidQuantity, type DiscountField, type LineField } from "@/lib/invoice-fields";
import {
  DISCOUNT_TOO_LARGE_ERROR,
  calculateInvoice,
  parseDiscount,
  type DiscountInput,
  type InvoiceAmounts,
} from "@/lib/invoice-math";
import { DECIMAL_2DP, RATE_2DP, isRateInRange } from "@/lib/money";
import { isUnitType, type UnitType } from "@/lib/units";

export const INVALID_ERROR = "Please fix the highlighted fields.";
export const ITEMS_READ_ERROR = "Something went wrong reading the line items. Try again.";

// The document a form saves, for messages: "invoice" or "estimate".
export type DocumentNoun = "invoice" | "estimate";

export type FormFailure = { success: false; error: string; fieldErrors?: Record<string, string> };

export const dateField = z.string().trim().refine(isCalendarDate, "Enter a valid date");

export const lineSchema = z.object({
  serviceId: z
    .string()
    .refine((value) => value === "" || isValidId(value), "Choose a service or Custom item")
    .transform((value) => (value === "" ? null : value)),
  description: z.string().trim().min(1, "Describe this line").max(500, "Description must be 500 characters or fewer"),
  quantity: z
    .string()
    .trim()
    .refine(isValidQuantity, "Enter a quantity greater than 0, up to 2 decimals"),
  // "" (or absent, from older forms) means no unit.
  unitType: z
    .string()
    .optional()
    .default("")
    .refine((value) => value === "" || isUnitType(value), "Choose a unit or No unit")
    .transform((value): UnitType | null => (value === "" ? null : (value as UnitType))),
  unitPrice: z.string().trim().regex(DECIMAL_2DP, "Enter an amount like 150 or 150.50"),
  taxRate: z
    .string()
    .trim()
    .refine((value) => RATE_2DP.test(value) && isRateInRange(value), "Enter a rate between 0 and 100, up to 2 decimals"),
});

export type ParsedLine = z.output<typeof lineSchema>;

const itemsSchema = (noun: DocumentNoun) =>
  z
    .array(lineSchema)
    .min(1, "Please add at least one line item.")
    .max(MAX_LINES, `An ${noun} can have up to ${MAX_LINES} lines.`);

export const toDate = (value: string) => new Date(`${value}T00:00:00Z`);

export const formReader = (formData: FormData) => (name: string) => {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
};

export const collectIssues = (issues: z.core.$ZodIssue[], prefix: string[], into: Record<string, string>) => {
  for (const issue of issues) {
    const key = [...prefix, ...issue.path.map(String)].join(".");
    into[key || "items"] ??= issue.message;
  }
};

// Parses the JSON "items" payload and the discount, adding field errors to
// `fieldErrors`. "unreadable" means a client bug (not user input): the caller
// reports ITEMS_READ_ERROR alone.
export function parseLinesAndDiscount(
  read: (name: string) => string,
  noun: DocumentNoun,
  fieldErrors: Record<string, string>,
):
  | { status: "ok"; items: ParsedLine[]; discount: DiscountInput | null }
  | { status: "invalid" }
  | { status: "unreadable" } {
  let rawItems: unknown;
  try {
    rawItems = JSON.parse(read("items"));
  } catch {
    return { status: "unreadable" };
  }

  const items = itemsSchema(noun).safeParse(rawItems);
  if (!items.success) {
    // A non-array payload or wrong-typed line is a client bug, not user input.
    const malformed = items.error.issues.some(
      (issue) => issue.code === "invalid_type" && (issue.path.length === 0 || issue.path.length === 2),
    );
    if (malformed) return { status: "unreadable" };
    collectIssues(items.error.issues, ["items"], fieldErrors);
  }

  const discount = parseDiscount(read("discountType"), read("discountValue"));
  if (!discount.ok) fieldErrors.discountValue = discount.error;

  return items.success && discount.ok ? { status: "ok", items: items.data, discount: discount.discount } : { status: "invalid" };
}

// Calculates the stored amounts and rejects ones that can't be saved.
export function checkedAmounts(
  items: ParsedLine[],
  discount: DiscountInput | null,
  noun: DocumentNoun,
): { ok: true; amounts: InvoiceAmounts } | { ok: false; result: FormFailure } {
  const fieldErrors: Record<string, string> = {};
  const amounts = calculateInvoice(items, discount);
  if (amounts.discountTooLarge) {
    fieldErrors.discountValue = DISCOUNT_TOO_LARGE_ERROR;
    return { ok: false, result: { success: false, error: INVALID_ERROR, fieldErrors } };
  }
  if (amounts.oversizedLines.length > 0) {
    for (const index of amounts.oversizedLines) fieldErrors[`items.${index}.unitPrice`] = "This line total is too large";
    return { ok: false, result: { success: false, error: INVALID_ERROR, fieldErrors } };
  }
  if (amounts.oversizedTotal) {
    return { ok: false, result: { success: false, error: `The ${noun} total is too large.` } };
  }
  return { ok: true, amounts };
}

// Form values from a stored invoice or estimate snapshot (edit, duplicate, convert).
// Takes the snapshot as saved, never current service prices. Invoice and estimate
// items share this shape, so a new line field is mapped in one place.
type SnapshotLine = {
  serviceId: string | null;
  description: string;
  quantity: string;
  unitType: string | null;
  unitPrice: string;
  taxRate: string;
};

export const snapshotFormLines = (items: SnapshotLine[]): Record<LineField, string>[] =>
  items.map((item) => ({
    serviceId: item.serviceId ?? "",
    description: item.description,
    quantity: item.quantity,
    unitType: item.unitType ?? "",
    unitPrice: item.unitPrice,
    taxRate: item.taxRate,
  }));

export const snapshotFormDiscount = (doc: {
  discountType: string | null;
  discountValue: string | null;
}): Record<DiscountField, string> => ({ discountType: doc.discountType ?? "", discountValue: doc.discountValue ?? "" });
