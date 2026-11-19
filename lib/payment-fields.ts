// Client-safe payment constants and types, shared by the record form and the
// server rules in lib/payments.ts.

export const PAYMENT_METHODS = ["BANK_TRANSFER", "CASH", "CARD", "PAYPAL", "CHEQUE", "OTHER"] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  BANK_TRANSFER: "Bank transfer",
  CASH: "Cash",
  CARD: "Card",
  PAYPAL: "PayPal",
  CHEQUE: "Cheque",
  OTHER: "Other",
};

export const isPaymentMethod = (value: unknown): value is PaymentMethod =>
  typeof value === "string" && (PAYMENT_METHODS as readonly string[]).includes(value);

// Stored codes outside the list (never written by the app) show as-is.
export const paymentMethodLabel = (method: string) => (isPaymentMethod(method) ? PAYMENT_METHOD_LABELS[method] : method);

export const PAYMENT_FIELDS = ["amount", "paymentDate", "method", "reference", "notes"] as const;
export type PaymentField = (typeof PAYMENT_FIELDS)[number];

export type RecordPaymentResult =
  | { success: true }
  | {
      success: false;
      error: string;
      fieldErrors?: Partial<Record<PaymentField, string>>;
      values?: Record<PaymentField, string>;
    };

export type DeletePaymentResult = { success: true } | { success: false; error: string };

export const PAYMENT_AMOUNT_FORMAT_ERROR = "Enter an amount like 150 or 150.50";
export const PAYMENT_AMOUNT_ZERO_ERROR = "Enter an amount greater than 0";
export const PAYMENT_DATE_ERROR = "Enter a valid date";
export const PAYMENT_METHOD_ERROR = "Choose a payment method";
export const PAYMENT_DRAFT_ERROR = "Set the status to Unpaid to record payments.";
export const PAYMENT_CANCELLED_ERROR = "Reopen this invoice to record payments.";
export const PAYMENT_PAID_IN_FULL_ERROR = "This invoice is already paid in full.";
