import { describe, expect, it } from "vitest";
import { summarizeInvoiceStats, type StatsRow } from "@/lib/invoice-stats";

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
  it("returns empty groups for no invoices", () => {
    const empty = { count: 0, totals: [] };
    expect(summarizeInvoiceStats([], TODAY)).toEqual({ outstanding: empty, overdue: empty, paid: empty, draftCount: 0 });
  });

  it("counts a partly paid invoice by its balance due", () => {
    const stats = summarizeInvoiceStats([row({ payments: ["30.00", "10.50"] })], TODAY);
    expect(stats.outstanding).toEqual({ count: 1, totals: [{ currency: "USD", amount: "59.50" }] });
    expect(stats.paid.count).toBe(0);
  });

  it("includes overdue balances in outstanding", () => {
    const stats = summarizeInvoiceStats(
      [row({ dueDate: "2026-11-18", payments: ["25.00"] }), row({ total: "40.00" })],
      TODAY,
    );
    expect(stats.overdue).toEqual({ count: 1, totals: [{ currency: "USD", amount: "75.00" }] });
    expect(stats.outstanding).toEqual({ count: 2, totals: [{ currency: "USD", amount: "115.00" }] });
  });

  it("sums paid invoices by their totals, per currency, sorted", () => {
    const stats = summarizeInvoiceStats(
      [
        row({ currency: "USD", payments: ["100.00"] }),
        row({ currency: "EUR", total: "50.00", payments: ["20.00", "30.00"] }),
        row({ currency: "USD", total: "0.10", payments: ["0.10"] }),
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
  });

  it("leaves Draft out of the money totals and Cancelled out of everything", () => {
    const stats = summarizeInvoiceStats(
      [row({ status: "DRAFT", dueDate: "2026-01-01" }), row({ status: "CANCELLED", dueDate: "2026-01-01" })],
      TODAY,
    );
    const empty = { count: 0, totals: [] };
    expect(stats).toEqual({ outstanding: empty, overdue: empty, paid: empty, draftCount: 1 });
  });
});
