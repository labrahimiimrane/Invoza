// Client-safe invoice form constants and types. Keep this free of server imports:
// the invoice form (a client component) imports it.

// In on-screen order, which the form uses to focus the first invalid field.
export const INVOICE_FIELDS = ["clientId", "currency", "issueDate", "paymentTerms", "dueDate", "notes", "paymentInstructions"] as const;
export type InvoiceField = (typeof INVOICE_FIELDS)[number];
export const LINE_FIELDS = ["serviceId", "description", "quantity", "unitType", "unitPrice", "taxRate"] as const;
export type LineField = (typeof LINE_FIELDS)[number];
export const MAX_LINES = 100;
// Read alongside the header; the only error key is "discountValue".
export const DISCOUNT_FIELDS = ["discountType", "discountValue"] as const;
export type DiscountField = (typeof DISCOUNT_FIELDS)[number];

// Quantity: up to 8 integer digits and 2 decimals (fits Decimal(10, 2)), and above 0.
export const QUANTITY = /^\d{1,8}(\.\d{1,2})?$/;
export const isValidQuantity = (value: string) => QUANTITY.test(value) && /[1-9]/.test(value);

// `key` is a client-only React key; the server ignores it.
export type InvoiceLineInput = { key: string } & Record<LineField, string>;

export type CreateInvoiceResult =
  | { success: true; data: { id: string; number: string; clientName: string; total: string; currency: string } }
  | {
      success: false;
      error: string;
      // Keys: the INVOICE_FIELDS, "discountValue", "items", "items.<index>.<field>".
      fieldErrors?: Record<string, string>;
    };

// Update and delete redirect on success, so their results only hold failures.
export type InvoiceFailure = Extract<CreateInvoiceResult, { success: false }>;

// Display a validated decimal quantity without trailing zeros: "2.00" -> "2", "1.50" -> "1.5".
export const formatQuantity = (quantity: string) =>
  quantity.includes(".") ? quantity.replace(/\.?0+$/, "") : quantity;

// Invoice numbers are the settings prefix plus the counter padded to 4 digits.
// Client-safe so the Settings form can preview the next number.
export const formatInvoiceNumber = (prefix: string, value: number) => `${prefix}${String(value).padStart(4, "0")}`;

// Payment terms: a whole number of days from 0 to 365; blank means no terms, so the
// due date is set by hand.
export const PAYMENT_TERMS_ERROR = "Enter a whole number of days from 0 to 365";
export const MAX_PAYMENT_TERMS_DAYS = 365;

export function parsePaymentTerms(value: string): { ok: true; days: number | null } | { ok: false; error: string } {
  const trimmed = value.trim();
  if (trimmed === "") return { ok: true, days: null };
  if (!/^\d{1,3}$/.test(trimmed)) return { ok: false, error: PAYMENT_TERMS_ERROR };
  const days = Number(trimmed);
  return days <= MAX_PAYMENT_TERMS_DAYS ? { ok: true, days } : { ok: false, error: PAYMENT_TERMS_ERROR };
}

// A real calendar date in YYYY-MM-DD form, compared as UTC midnight.
export const isCalendarDate = (value: string) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
};

export const DUE_DATE_TOO_LATE_ERROR = "These terms put the due date past the year 9999";

// Adds days to a YYYY-MM-DD calendar date at UTC midnight (no DST shifts).
export function addDays(isoDate: string, days: number): string {
  const date = new Date(`${isoDate}T00:00:00Z`);
  return new Date(date.getTime() + days * 86_400_000).toISOString().slice(0, 10);
}

// The due date payment terms give; "" when it would pass the year 9999, which
// the server rejects with DUE_DATE_TOO_LATE_ERROR.
export function dueDateFromTerms(issueDate: string, days: number): string {
  const due = addDays(issueDate, days);
  return isCalendarDate(due) ? due : "";
}

export const paymentTermsLabel = (days: number) => (days === 0 ? "Due on receipt" : `Net ${days}`);

// The header a new blank invoice starts with. Settings defaults pre-fill the terms
// (due date = today + days, as the form derives it) and the payment instructions.
export function blankInvoiceHeader(
  today: string,
  currency: string,
  defaults: { paymentTermsDays: number | null; paymentInstructions: string | null },
): Record<InvoiceField, string> {
  const days = defaults.paymentTermsDays;
  return {
    clientId: "",
    currency,
    issueDate: today,
    paymentTerms: days === null ? "" : String(days),
    dueDate: days === null ? "" : addDays(today, days),
    notes: "",
    paymentInstructions: defaults.paymentInstructions ?? "",
  };
}
