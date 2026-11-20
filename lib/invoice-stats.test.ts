import { describe, expect, it } from "vitest";
import { Prisma } from "@/app/generated/prisma/browser";
import { summarizeInvoiced, summarizeInvoiceStats, type StatGroup, type StatsRow } from "@/lib/invoice-stats";

const TODAY = "2026-11-19";
const row = (overrides: Partial<StatsRow> = {}): StatsRow => ({
  status: "UNPAID",
  currency: "USD",
  dueDate: TODAY,
  total: "100.00",
  payments: [],
  ...overrides,
});

describe("summarizeInvoiceStats", () => {
  const empty = { count: 0, totals: [] };

  it("returns empty groups for no invoices", () => {
    expect(summarizeInvoiceStats([], TODAY)).toEqual({
      invoiced: empty,
      paid: empty,
      outstanding: empty,
      overdue: empty,
      draftCount: 0,
    });
  });

  it("counts a partly paid invoice in Paid by its payments and in Outstanding by its balance", () => {
    const stats = summarizeInvoiceStats([row({ payments: ["30.00", "10.50"] })], TODAY);
    expect(stats.invoiced).toEqual({ count: 1, totals: [{ currency: "USD", amount: "100.00" }] });
    expect(stats.paid).toEqual({ count: 1, totals: [{ currency: "USD", amount: "40.50" }] });
    expect(stats.outstanding).toEqual({ count: 1, totals: [{ currency: "USD", amount: "59.50" }] });
  });

  it("includes overdue balances in outstanding", () => {
    const stats = summarizeInvoiceStats(
      [row({ dueDate: "2026-11-18", payments: ["25.00"] }), row({ total: "40.00" })],
      TODAY,
    );
    expect(stats.overdue).toEqual({ count: 1, totals: [{ currency: "USD", amount: "75.00" }] });
    expect(stats.outstanding).toEqual({ count: 2, totals: [{ currency: "USD", amount: "115.00" }] });
  });

  it("sums payments per currency, sorted, and leaves fully paid invoices out of Outstanding", () => {
    const stats = summarizeInvoiceStats(
      [
        row({ currency: "USD", payments: ["100.00"] }),
        row({ currency: "EUR", total: "50.00", payments: ["20.00", "30.00"] }),
        row({ currency: "USD", total: "0.10", payments: ["0.10"] }),
        row({ currency: "USD", total: "9.00" }),
      ],
      TODAY,
    );
    expect(stats.paid).toEqual({
      count: 3,
      totals: [
        { currency: "EUR", amount: "50.00" },
        { currency: "USD", amount: "100.10" },
      ],
    });
    expect(stats.outstanding).toEqual({ count: 1, totals: [{ currency: "USD", amount: "9.00" }] });
  });

  it("keeps Invoiced = Paid + Outstanding in each currency", () => {
    const stats = summarizeInvoiceStats(
      [
        row({ total: "100.00", payments: ["33.33"] }),
        row({ total: "20.05", payments: ["20.05"] }),
        row({ total: "7.00", dueDate: "2026-01-01" }),
        row({ currency: "EUR", total: "12.34", payments: ["0.01"] }),
      ],
      TODAY,
    );
    expect(stats.invoiced.totals).toHaveLength(2);
    for (const { currency, amount } of stats.invoiced.totals) {
      const pick = (group: StatGroup) => group.totals.find((t) => t.currency === currency)?.amount ?? "0";
      expect(new Prisma.Decimal(pick(stats.paid)).plus(pick(stats.outstanding)).toFixed(2)).toBe(amount);
    }
  });

  it("leaves Draft out of the money totals and Cancelled out of everything", () => {
    const stats = summarizeInvoiceStats(
      [row({ status: "DRAFT", dueDate: "2026-01-01" }), row({ status: "CANCELLED", dueDate: "2026-01-01" })],
      TODAY,
    );
    expect(stats).toEqual({ invoiced: empty, paid: empty, outstanding: empty, overdue: empty, draftCount: 1 });
  });
});

describe("summarizeInvoiced", () => {
  it("returns an empty group for no invoices", () => {
    expect(summarizeInvoiced([])).toEqual({ count: 0, totals: [] });
  });

  it("leaves out drafts and cancelled invoices", () => {
    expect(summarizeInvoiced([row({ status: "DRAFT" }), row({ status: "CANCELLED" })])).toEqual({ count: 0, totals: [] });
  });

  it("counts unpaid and legacy paid or overdue invoices by their totals", () => {
    const group = summarizeInvoiced([row(), row({ status: "PAID", total: "20.00" }), row({ status: "OVERDUE", total: "5.25" })]);
    expect(group).toEqual({ count: 3, totals: [{ currency: "USD", amount: "125.25" }] });
  });

  it("sums exactly and keeps currencies separate, sorted", () => {
    const group = summarizeInvoiced([
      row({ currency: "USD", total: "0.10" }),
      row({ currency: "EUR", total: "50.00" }),
      row({ currency: "USD", total: "0.20" }),
      row({ currency: "EUR", status: "DRAFT", total: "999.00" }),
    ]);
    expect(group).toEqual({
      count: 3,
      totals: [
        { currency: "EUR", amount: "50.00" },
        { currency: "USD", amount: "0.30" },
      ],
    });
  });
});
