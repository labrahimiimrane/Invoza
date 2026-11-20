import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { InvoiceDocument, type InvoiceDocumentData } from "@/components/invoices/invoice-document";
import { INVOICE_TEMPLATE_VALUES, type InvoiceTemplate } from "@/lib/invoice-templates";

const data: InvoiceDocumentData = {
  number: "INV-0042",
  issueDate: "2026-11-01",
  dueDate: "2026-12-01",
  paymentTerms: "Net 30",
  currency: "EUR",
  from: {
    name: "Acme Studio",
    email: "hello@acme.test",
    phone: "+31 20 000 0000",
    website: "acme.test",
    taxId: "NL123",
    address: "1 Main St\nAmsterdam",
    logoUrl: null,
  },
  billTo: { name: "Jane Client", companyName: "Client BV", email: "jane@client.test", billingAddress: "2 Side St" },
  lines: [
    { key: "a", description: "Design", quantity: "2", unitType: "HOUR", unitPrice: "50.00", taxRate: "21.00", lineTotal: "100.00" },
  ],
  subtotal: "100.00",
  discount: { label: "Discount (10%)", amount: "10.00" },
  taxTotal: "18.90",
  total: "108.90",
  notes: "Thanks for the work",
  paymentInstructions: "IBAN NL00 BANK 0000",
  footerText: "Acme Studio · KvK 1234",
};

const render = (template?: InvoiceTemplate) => renderToStaticMarkup(createElement(InvoiceDocument, { data: { ...data, template } }));
const text = (html: string) => html.replace(/<[^>]+>/g, "|").replace(/\|+/g, "|");

describe("InvoiceDocument templates", () => {
  it("renders the same content, in the same order, for every template", () => {
    const classic = text(render("CLASSIC"));
    for (const template of INVOICE_TEMPLATE_VALUES) expect(text(render(template))).toBe(classic);
    for (const field of ["Acme Studio", "Jane Client", "INV-0042", "Net 30", "Design", "Discount (10%)", "Thanks for the work", "IBAN NL00 BANK 0000", "Acme Studio · KvK 1234", "Total"]) {
      expect(classic).toContain(field);
    }
  });

  it("defaults to Classic", () => {
    expect(render()).toBe(render("CLASSIC"));
  });

  it("styles each template differently", () => {
    expect(new Set(INVOICE_TEMPLATE_VALUES.map(render)).size).toBe(INVOICE_TEMPLATE_VALUES.length);
  });
});
