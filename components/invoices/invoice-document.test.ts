import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { InvoiceDocument, type InvoiceDocumentData } from "@/components/invoices/invoice-document";
import { INVOICE_TEMPLATE_VALUES, type InvoiceTemplate } from "@/lib/invoice-templates";
import { DEFAULT_APPEARANCE, type DocumentAppearance } from "@/lib/document-branding";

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

const render = (template?: InvoiceTemplate) =>
  renderToStaticMarkup(
    createElement(InvoiceDocument, { data: { ...data, appearance: template && { ...DEFAULT_APPEARANCE, template } } }),
  );
const LOGO = "/api/logo?v=1";
const brand = (appearance: Partial<DocumentAppearance>, extra: Partial<InvoiceDocumentData> = {}) =>
  renderToStaticMarkup(
    createElement(InvoiceDocument, {
      data: { ...data, ...extra, from: { ...data.from!, logoUrl: LOGO }, appearance: { ...DEFAULT_APPEARANCE, ...appearance } },
    }),
  );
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

describe("InvoiceDocument branding", () => {
  it("adds nothing with the default branding", () => {
    for (const template of INVOICE_TEMPLATE_VALUES) {
      const html = brand({ template });
      expect(html).not.toContain("style=");
      expect(html).not.toContain("--doc-accent");
      expect(html).not.toMatch(/font-(serif|mono)/);
      expect(html).toContain('class="max-h-16 max-w-48 object-contain object-left"');
    }
  });

  it("sets the accent variable and accent classes only with an accent", () => {
    const html = brand({ accentColor: "#1f4e79" });
    expect(html).toContain('style="--doc-accent:#1f4e79"');
    expect(html).toContain("text-(--doc-accent)");
    expect(html).toContain("border-(--doc-accent)");
    expect(brand({ accentColor: null })).not.toContain("--doc-accent");
  });

  it.each([
    ["SERIF", "font-serif"],
    ["MONO", "font-mono"],
  ] as const)("applies the %s font to the document", (documentFont, cls) => {
    expect(brand({ documentFont })).toMatch(new RegExp(`<article class="[^"]*\\b${cls}\\b`));
  });

  it.each([null, "CENTER"] as const)("shows the logo instead of the header name (position %s)", (logoPosition) => {
    const html = brand({ logoPosition });
    const header = html.slice(html.indexOf("<header"), html.indexOf("</header>"));
    expect(html).toContain(`<img src="${LOGO}" alt="Acme Studio"`);
    // Visible header text only: the logo's alt text is the name.
    expect(text(header)).not.toContain("Acme Studio");
    // The From section still names the business.
    expect(html.slice(html.indexOf("</header>"))).toContain("Acme Studio");
  });

  it("shows the header name when there is no logo", () => {
    const html = renderToStaticMarkup(createElement(InvoiceDocument, { data }));
    const header = html.slice(html.indexOf("<header"), html.indexOf("</header>"));
    expect(header).toContain("Acme Studio");
    expect(html).not.toContain("<img");
  });

  it("keeps the logo in the header brand block by default", () => {
    const html = brand({});
    // React may also emit a preload <link> for the image, so look for the <img> itself.
    expect(html.indexOf(`<img src="${LOGO}"`)).toBeGreaterThan(html.indexOf("<header"));
  });

  it.each([
    ["LEFT", "flex justify-start", "object-left"],
    ["CENTER", "flex justify-center", "object-center"],
    ["RIGHT", "flex justify-end", "object-right"],
  ] as const)("places the logo %s in its own row above the header", (logoPosition, row, object) => {
    const html = brand({ logoPosition });
    expect(html).toContain(`<div class="${row}"><img src="${LOGO}" alt="Acme Studio" class="max-h-16 max-w-48 object-contain ${object}"/></div><header`);
    expect(html.match(/<img /g)).toHaveLength(1);
  });

  it.each([
    ["SMALL", "max-h-10 max-w-32"],
    ["LARGE", "max-h-24 max-w-64"],
  ] as const)("sizes the logo %s", (logoSize, cls) => {
    expect(brand({ logoSize })).toContain(`class="${cls} object-contain object-left"`);
  });

  it("shows no logo without one, whatever the placement", () => {
    const html = renderToStaticMarkup(
      createElement(InvoiceDocument, { data: { ...data, appearance: { ...DEFAULT_APPEARANCE, logoPosition: "CENTER" } } }),
    );
    expect(html).not.toContain("<img");
    expect(html).not.toContain("justify-center");
  });

  it("replaces the document titles, escaping the text", () => {
    expect(brand({})).toContain(">INVOICE</h2>");
    expect(brand({}, { kind: "estimate" })).toContain(">ESTIMATE</h2>");
    expect(brand({ invoiceTitle: "Tax Invoice" })).toContain(">Tax Invoice</h2>");
    expect(brand({ estimateTitle: "Quote" }, { kind: "estimate" })).toContain(">Quote</h2>");
    expect(brand({ estimateTitle: "Quote" })).toContain(">INVOICE</h2>");
    const html = brand({ invoiceTitle: "<b>Bill</b>" });
    expect(html).toContain("&lt;b&gt;Bill&lt;/b&gt;");
    expect(html).not.toContain("<b>");
  });
});

// Regression guard for the default look (F-46): every existing document renders
// with the default appearance, so any change to this markup restyles them all.
// The no-logo snapshots were checked against the markup before branding (31).
describe("InvoiceDocument default markup", () => {
  it.each(INVOICE_TEMPLATE_VALUES.flatMap((template) => (["invoice", "estimate"] as const).map((kind) => [template, kind] as const)))(
    "%s %s",
    (template, kind) => {
      expect(
        renderToStaticMarkup(createElement(InvoiceDocument, { data: { ...data, kind, appearance: { ...DEFAULT_APPEARANCE, template } } })),
      ).toMatchSnapshot();
    },
  );

  it("with a logo", () => {
    expect(brand({})).toMatchSnapshot();
  });
});
