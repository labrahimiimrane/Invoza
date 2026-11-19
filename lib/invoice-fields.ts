// Client-safe invoice form constants and types. Keep this free of server imports:
// the invoice form (a client component) imports it.

export const INVOICE_FIELDS = ["clientId", "issueDate", "dueDate", "notes"] as const;
export type InvoiceField = (typeof INVOICE_FIELDS)[number];
export const LINE_FIELDS = ["serviceId", "description", "quantity", "unitPrice", "taxRate"] as const;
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
      // Keys: "clientId", "issueDate", "dueDate", "notes", "discountValue", "items", "items.<index>.<field>".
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
