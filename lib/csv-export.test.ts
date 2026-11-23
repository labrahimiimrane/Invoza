import { describe, expect, it } from "vitest";
import { clientCsv, exportFilename, invoiceCsv, invoiceExportQuery } from "@/lib/csv-export";
import { parseInvoiceFilters } from "@/lib/invoice-filters";
import type { InvoiceExportRow } from "@/lib/invoices";

const TODAY = "2026-06-15";
const HEADER =
  "Number,Client,Company,Client email,Issue date,Due date,Status,Currency,Subtotal,Discount,Tax,Total,Paid,Balance";

function row(overrides: Partial<InvoiceExportRow> = {}): InvoiceExportRow {
  return {
    id: "inv_1",
    number: "INV-001",
    clientName: "Acme",
    clientCompanyName: null,
    clientEmail: null,
    issueDate: "2026-06-01",
    dueDate: "2026-06-30",
    status: "UNPAID",
    currency: "USD",
    subtotal: "100.00",
    discountTotal: "0.00",
    taxTotal: "0.00",
    total: "100.00",
    paid: "0.00",
    ...overrides,
  };
}

// The data lines of a CSV string, without the BOM, header, and trailing CRLF.
const dataLines = (csv: string) => csv.replace(/^\uFEFF/, "").split("\r\n").slice(1, -1);

describe("invoiceCsv", () => {
  it("writes the header and every column in order", () => {
    const csv = invoiceCsv(
      [
        row({
          clientCompanyName: "Acme Ltd",
          clientEmail: "a@acme.test",
          subtotal: "200.00",
          discountTotal: "20.00",
          taxTotal: "36.00",
          total: "216.00",
          paid: "16.00",
          currency: "EUR",
        }),
      ],
      TODAY,
    );
    expect(csv.startsWith(`\uFEFF${HEADER}\r\n`)).toBe(true);
    expect(dataLines(csv)).toEqual([
      "INV-001,Acme,Acme Ltd,a@acme.test,2026-06-01,2026-06-30,Partially paid,EUR,200.00,20.00,36.00,216.00,16.00,200.00",
    ]);
  });

  it("writes only the header for no invoices", () => {
    expect(invoiceCsv([], TODAY)).toBe(`\uFEFF${HEADER}\r\n`);
  });

  it.each([
    [row({ status: "DRAFT" }), "Draft"],
    [row(), "Unpaid"],
    [row({ paid: "40.00" }), "Partially paid"],
    [row({ paid: "100.00" }), "Paid"],
    [row({ dueDate: "2026-06-14" }), "Overdue"],
    [row({ status: "CANCELLED", dueDate: "2026-01-01" }), "Cancelled"],
  ])("labels the derived status (%#)", (invoice, label) => {
    expect(dataLines(invoiceCsv([invoice], TODAY))[0].split(",")[6]).toBe(label);
  });

  it("computes the balance exactly in Decimal", () => {
    const cells = dataLines(invoiceCsv([row({ total: "100.10", paid: "66.74" })], TODAY))[0].split(",");
    expect(cells.slice(-2)).toEqual(["66.74", "33.36"]);
  });

  it("guards formula-like text but never amounts or dates", () => {
    const cells = dataLines(invoiceCsv([row({ clientName: "=HYPERLINK(1)", number: "-5" })], TODAY))[0].split(",");
    expect(cells[0]).toBe("'-5");
    expect(cells[1]).toBe("'=HYPERLINK(1)");
    expect(cells[4]).toBe("2026-06-01");
    expect(cells[11]).toBe("100.00");
  });

  it("quotes text containing commas", () => {
    expect(dataLines(invoiceCsv([row({ clientCompanyName: "Acme, Inc." })], TODAY))[0]).toContain(',"Acme, Inc.",');
  });
});

describe("clientCsv", () => {
  it("writes the client columns with blanks for missing values", () => {
    const csv = clientCsv([
      { id: "c1", name: "Zoë", companyName: null, email: "z@x.test", phone: "+44 20", billingAddress: "1 Main St\nLondon" },
    ]);
    expect(csv).toBe('\uFEFFName,Company,Email,Phone,Billing address\r\nZoë,,z@x.test,\'+44 20,"1 Main St\nLondon"\r\n');
  });

  it("writes only the header for no clients", () => {
    expect(clientCsv([])).toBe("\uFEFFName,Company,Email,Phone,Billing address\r\n");
  });
});

describe("exportFilename", () => {
  it("names the file by kind and date", () => {
    expect(exportFilename("invoices", TODAY)).toBe("invoices-2026-06-15.csv");
    expect(exportFilename("clients", TODAY)).toBe("clients-2026-06-15.csv");
  });
});

describe("invoiceExportQuery", () => {
  it("is empty with no filters", () => {
    expect(invoiceExportQuery({})).toBe("");
  });

  it("carries the applied filters under the filter bar's param names", () => {
    const query = invoiceExportQuery({
      q: "acme co",
      clientId: "c1",
      currency: "USD",
      status: "OVERDUE",
      from: "2026-01-01",
      to: "2026-02-01",
    });
    expect(query).toBe("?q=acme+co&client=c1&currency=USD&status=OVERDUE&from=2026-01-01&to=2026-02-01");
  });

  it("leaves out an unapplied reversed range", () => {
    const filters = parseInvoiceFilters({ from: "2026-03-01", to: "2026-02-01", currency: "EUR" });
    expect(invoiceExportQuery(filters)).toBe("?currency=EUR");
  });
});
