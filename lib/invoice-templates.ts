// The document layouts a user can pick in Settings. Pure, so the settings form
// and the invoice document (client and server) can both import it. The values
// match the Prisma `InvoiceTemplate` enum.
export const INVOICE_TEMPLATE_VALUES = ["CLASSIC", "MODERN", "COMPACT"] as const;
export type InvoiceTemplate = (typeof INVOICE_TEMPLATE_VALUES)[number];

export const DEFAULT_INVOICE_TEMPLATE: InvoiceTemplate = "CLASSIC";

export const INVOICE_TEMPLATES: { value: InvoiceTemplate; label: string; description: string }[] = [
  { value: "CLASSIC", label: "Classic", description: "Business name on the left, document title on the right." },
  { value: "MODERN", label: "Modern", description: "Title first, shaded table header and total." },
  { value: "COMPACT", label: "Compact", description: "Smaller type and tighter spacing, for long invoices." },
];
