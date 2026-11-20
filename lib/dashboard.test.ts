import { describe, expect, it } from "vitest";
import {
  formatMonth,
  mergeActivity,
  revenueMonths,
  summarizeMonthlyRevenue,
  type InvoiceActivity,
  type PaymentActivity,
} from "@/lib/dashboard";

describe("revenueMonths", () => {
  it("lists six months, oldest first, ending with the current month", () => {
    expect(revenueMonths("2026-11-20")).toEqual(["2026-06", "2026-07", "2026-08", "2026-09", "2026-10", "2026-11"]);
  });

  it("rolls back across a year", () => {
    expect(revenueMonths("2027-02-28")).toEqual(["2026-09", "2026-10", "2026-11", "2026-12", "2027-01", "2027-02"]);
  });

  it("works on the last day of a long month", () => {
    expect(revenueMonths("2026-03-31", 2)).toEqual(["2026-02", "2026-03"]);
  });
});

describe("formatMonth", () => {
  it("labels a month in UTC", () => {
    expect(formatMonth("2026-01")).toBe("Jan 2026");
  });
});

describe("summarizeMonthlyRevenue", () => {
  const months = ["2026-09", "2026-10", "2026-11"];

  it("returns nothing for no payments", () => {
    expect(summarizeMonthlyRevenue([], months)).toEqual([]);
  });

  it("fills empty months with zero and sums exactly in cents", () => {
    const result = summarizeMonthlyRevenue(
      [
        { currency: "USD", paymentDate: "2026-11-01", amount: "0.10" },
        { currency: "USD", paymentDate: "2026-11-30", amount: "0.20" },
        { currency: "USD", paymentDate: "2026-09-15", amount: "0.15" },
      ],
      months,
    );
    expect(result).toEqual([
      {
        currency: "USD",
        max: "0.30",
        months: [
          { month: "2026-09", amount: "0.15", percent: "50.00" },
          { month: "2026-10", amount: "0.00", percent: "0.00" },
          { month: "2026-11", amount: "0.30", percent: "100.00" },
        ],
      },
    ]);
  });

  it("keeps currencies separate with their own scale, sorted by code", () => {
    const result = summarizeMonthlyRevenue(
      [
        { currency: "USD", paymentDate: "2026-10-02", amount: "1000.00" },
        { currency: "EUR", paymentDate: "2026-10-02", amount: "3.00" },
        { currency: "EUR", paymentDate: "2026-11-02", amount: "1.00" },
      ],
      months,
    );
    expect(result.map((r) => r.currency)).toEqual(["EUR", "USD"]);
    expect(result[0].months.map((m) => m.percent)).toEqual(["0.00", "100.00", "33.33"]);
    expect(result[1].max).toBe("1000.00");
  });

  it("ignores payments outside the window, including future months", () => {
    const result = summarizeMonthlyRevenue(
      [
        { currency: "USD", paymentDate: "2026-08-31", amount: "5.00" },
        { currency: "USD", paymentDate: "2026-12-01", amount: "5.00" },
        { currency: "GBP", paymentDate: "2025-11-01", amount: "5.00" },
      ],
      months,
    );
    expect(result).toEqual([]);
  });

  it("gives zero bars when the largest month is zero", () => {
    const result = summarizeMonthlyRevenue([{ currency: "USD", paymentDate: "2026-10-05", amount: "0.00" }], months);
    expect(result[0].max).toBe("0.00");
    expect(result[0].months.every((m) => m.percent === "0.00")).toBe(true);
  });
});

describe("mergeActivity", () => {
  const invoice = (id: string, at: string): InvoiceActivity => ({
    kind: "invoice",
    id,
    invoiceId: id,
    at,
    number: `INV-${id}`,
    clientName: "Acme",
    total: "10.00",
    currency: "USD",
  });
  const payment = (id: string, at: string): PaymentActivity => ({
    kind: "payment",
    id,
    invoiceId: "i1",
    at,
    number: "INV-i1",
    amount: "5.00",
    currency: "USD",
  });

  it("orders invoices and payments newest first", () => {
    const result = mergeActivity(
      [invoice("i1", "2026-11-01T10:00:00.000Z"), invoice("i2", "2026-11-03T10:00:00.000Z")],
      [payment("p1", "2026-11-02T10:00:00.000Z")],
      10,
    );
    expect(result.map((a) => a.id)).toEqual(["i2", "p1", "i1"]);
  });

  it("breaks ties by id, descending", () => {
    const at = "2026-11-01T10:00:00.000Z";
    expect(mergeActivity([invoice("a", at)], [payment("b", at)], 10).map((a) => a.id)).toEqual(["b", "a"]);
  });

  it("keeps only the newest `limit` items", () => {
    const invoices = [1, 2, 3].map((n) => invoice(`i${n}`, `2026-11-0${n}T00:00:00.000Z`));
    const payments = [4, 5].map((n) => payment(`p${n}`, `2026-11-0${n}T00:00:00.000Z`));
    expect(mergeActivity(invoices, payments, 3).map((a) => a.id)).toEqual(["p5", "p4", "i3"]);
  });

  it("handles invoice-only and payment-only feeds", () => {
    expect(mergeActivity([invoice("i1", "2026-11-01T00:00:00.000Z")], [], 10)).toHaveLength(1);
    expect(mergeActivity([], [payment("p1", "2026-11-01T00:00:00.000Z")], 10)).toHaveLength(1);
    expect(mergeActivity([], [], 10)).toEqual([]);
  });
});
