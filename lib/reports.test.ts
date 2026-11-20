import { describe, expect, it } from "vitest";
import { monthsBetween, summarizeReport, summarizeRevenue, type ReportInvoiceRow } from "@/lib/reports";

const TODAY = "2026-06-15";

let seq = 0;
function row(overrides: Partial<ReportInvoiceRow> = {}): ReportInvoiceRow {
  seq += 1;
  return {
    id: `inv_${seq}`,
    number: `INV-${String(seq).padStart(3, "0")}`,
    clientId: "client_a",
    clientName: "Acme",
    clientCompanyName: null,
    issueDate: "2026-06-01",
    dueDate: "2026-06-30",
    status: "UNPAID",
    currency: "USD",
    total: "100.00",
    payments: [],
    ...overrides,
  };
}

describe("monthsBetween", () => {
  it("lists every month inclusive", () => {
    expect(monthsBetween("2026-03", "2026-05")).toEqual(["2026-03", "2026-04", "2026-05"]);
  });

  it("crosses a year boundary", () => {
    expect(monthsBetween("2025-11", "2026-02")).toEqual(["2025-11", "2025-12", "2026-01", "2026-02"]);
  });

  it("returns one month when start equals end and none when reversed", () => {
    expect(monthsBetween("2026-04", "2026-04")).toEqual(["2026-04"]);
    expect(monthsBetween("2026-05", "2026-04")).toEqual([]);
  });
});

describe("summarizeRevenue", () => {
  it("returns nothing for no payments", () => {
    expect(summarizeRevenue([])).toEqual([]);
  });

  it("totals each currency separately over a shared month span with zero months", () => {
    const revenue = summarizeRevenue([
      { currency: "USD", paymentDate: "2025-12-10", amount: "50.00" },
      { currency: "USD", paymentDate: "2025-12-20", amount: "25.50" },
      { currency: "EUR", paymentDate: "2026-02-01", amount: "10.00" },
    ]);
    expect(revenue.map((r) => [r.currency, r.total, r.count])).toEqual([
      ["EUR", "10.00", 1],
      ["USD", "75.50", 2],
    ]);
    const usd = revenue.find((r) => r.currency === "USD")!;
    expect(usd.months.map((m) => [m.month, m.amount])).toEqual([
      ["2025-12", "75.50"],
      ["2026-01", "0.00"],
      ["2026-02", "0.00"],
    ]);
  });
});

describe("summarizeReport", () => {
  it("returns empty sections for no invoices", () => {
    expect(summarizeReport([], TODAY)).toEqual({
      paid: { invoices: [], totals: [] },
      outstanding: { invoices: [], totals: [] },
      overdue: { invoices: [], totals: [] },
      clients: [],
    });
  });

  it("leaves Draft and Cancelled out of everything", () => {
    const report = summarizeReport([row({ status: "DRAFT" }), row({ status: "CANCELLED" })], TODAY);
    expect(report.paid.invoices).toEqual([]);
    expect(report.outstanding.invoices).toEqual([]);
    expect(report.clients).toEqual([]);
  });

  it("puts fully paid invoices in Paid with their total", () => {
    const report = summarizeReport([row({ total: "80.00", payments: ["30.00", "50.00"] })], TODAY);
    expect(report.paid.totals).toEqual([{ currency: "USD", count: 1, amount: "80.00" }]);
    expect(report.paid.invoices[0]).toMatchObject({ status: "PAID", balance: "0.00" });
    expect(report.outstanding.invoices).toEqual([]);
  });

  it("counts Overdue inside Outstanding and splits a partial payment", () => {
    const report = summarizeReport(
      [
        row({ total: "100.00", payments: ["40.00"] }),
        row({ total: "200.00", dueDate: "2026-06-01", payments: [] }),
      ],
      TODAY,
    );
    expect(report.outstanding.totals).toEqual([{ currency: "USD", count: 2, amount: "260.00" }]);
    expect(report.overdue.totals).toEqual([{ currency: "USD", count: 1, amount: "200.00" }]);
    expect(report.outstanding.invoices.map((i) => i.status).sort()).toEqual(["OVERDUE", "PARTIALLY_PAID"]);
    expect(report.clients).toEqual([
      {
        clientId: "client_a",
        name: "Acme",
        companyName: null,
        currency: "USD",
        count: 2,
        invoiced: "300.00",
        paid: "40.00",
        outstanding: "260.00",
        lastIssueDate: "2026-06-01",
      },
    ]);
  });

  it("treats a legacy stored PAID with no payments as unpaid", () => {
    const report = summarizeReport([row({ status: "PAID" })], TODAY);
    expect(report.paid.invoices).toEqual([]);
    expect(report.outstanding.invoices[0].status).toBe("UNPAID");
  });

  it("never combines currencies", () => {
    const report = summarizeReport([row({ currency: "USD" }), row({ currency: "EUR", total: "50.00" })], TODAY);
    expect(report.outstanding.totals).toEqual([
      { currency: "EUR", count: 1, amount: "50.00" },
      { currency: "USD", count: 1, amount: "100.00" },
    ]);
    expect(report.clients.map((c) => [c.currency, c.invoiced])).toEqual([
      ["EUR", "50.00"],
      ["USD", "100.00"],
    ]);
  });

  it("keeps invoiced = paid + outstanding per client and currency, sorted by name", () => {
    const report = summarizeReport(
      [
        row({ clientId: "client_z", clientName: "Zeta", total: "120.00", payments: ["20.00"], issueDate: "2026-05-02" }),
        row({ clientId: "client_z", clientName: "Zeta", total: "30.00", payments: ["30.00"], issueDate: "2026-05-20" }),
        row({ clientId: "client_b", clientName: "Beta", total: "10.00" }),
      ],
      TODAY,
    );
    expect(report.clients.map((c) => c.name)).toEqual(["Beta", "Zeta"]);
    const zeta = report.clients[1];
    expect(zeta).toMatchObject({ count: 2, invoiced: "150.00", paid: "50.00", outstanding: "100.00", lastIssueDate: "2026-05-20" });
  });

  it("sorts invoices by issue date, newest first, then number descending", () => {
    const report = summarizeReport(
      [
        row({ number: "INV-A", issueDate: "2026-05-01" }),
        row({ number: "INV-B", issueDate: "2026-06-01" }),
        row({ number: "INV-C", issueDate: "2026-06-01" }),
      ],
      TODAY,
    );
    expect(report.outstanding.invoices.map((i) => i.number)).toEqual(["INV-C", "INV-B", "INV-A"]);
  });
});
