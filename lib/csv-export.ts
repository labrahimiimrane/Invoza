// Maps owned invoice and client rows to CSV. Amounts stay 2-decimal strings with
// currency in its own column; currencies are never combined.
import type { ClientDTO } from "@/lib/clients";
import { safeText, toCsv } from "@/lib/csv";
import type { InvoiceFilters } from "@/lib/invoice-filters";
import { STATUS_LABELS, deriveStatus } from "@/lib/invoice-status";
import type { InvoiceListItem } from "@/lib/invoices";
import { paymentBalance } from "@/lib/payments";

export type InvoiceExportRow = InvoiceListItem & {
  clientEmail: string | null;
  subtotal: string;
  discountTotal: string;
  taxTotal: string;
};

const INVOICE_HEADER = [
  "Number",
  "Client",
  "Company",
  "Client email",
  "Issue date",
  "Due date",
  "Status",
  "Currency",
  "Subtotal",
  "Discount",
  "Tax",
  "Total",
  "Paid",
  "Balance",
];

const CLIENT_HEADER = ["Name", "Company", "Email", "Phone", "Billing address"];

// `today` is YYYY-MM-DD (UTC), so Status matches the badge the list shows.
export function invoiceCsv(rows: InvoiceExportRow[], today: string): string {
  return toCsv(
    INVOICE_HEADER,
    rows.map((row) => [
      safeText(row.number),
      safeText(row.clientName),
      safeText(row.clientCompanyName),
      safeText(row.clientEmail),
      row.issueDate,
      row.dueDate,
      STATUS_LABELS[deriveStatus({ ...row, today })],
      row.currency,
      row.subtotal,
      row.discountTotal,
      row.taxTotal,
      row.total,
      row.paid,
      paymentBalance(row.total, [row.paid]).balance,
    ]),
  );
}

export function clientCsv(rows: ClientDTO[]): string {
  return toCsv(
    CLIENT_HEADER,
    rows.map((row) => [
      safeText(row.name),
      safeText(row.companyName),
      safeText(row.email),
      safeText(row.phone),
      safeText(row.billingAddress),
    ]),
  );
}

export const exportFilename = (kind: "invoices" | "clients", today: string) => `${kind}-${today}.csv`;

// The applied list filters as a query string for the export link, using the
// same param names the filter bar submits. A reversed range applies no bounds.
export function invoiceExportQuery(filters: InvoiceFilters): string {
  const params = new URLSearchParams();
  if (filters.q) params.set("q", filters.q);
  if (filters.clientId) params.set("client", filters.clientId);
  if (filters.currency) params.set("currency", filters.currency);
  if (filters.status) params.set("status", filters.status);
  if (filters.from) params.set("from", filters.from);
  if (filters.to) params.set("to", filters.to);
  const query = params.toString();
  return query ? `?${query}` : "";
}
