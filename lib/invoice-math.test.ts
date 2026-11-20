import { describe, expect, it } from "vitest";
import {
  DISCOUNT_AMOUNT_ERROR,
  DISCOUNT_PERCENT_ERROR,
  DISCOUNT_TYPE_ERROR,
  DISCOUNT_TOO_LARGE_ERROR,
  calculateInvoice,
  parseDiscount,
  previewInvoice,
} from "@/lib/invoice-math";

const line = (unitPrice: string, taxRate = "0", quantity = "1") => ({ quantity, unitPrice, taxRate });
const shares = (result: ReturnType<typeof calculateInvoice>) => result.lines.map((l) => l.discountAllocation);

describe("calculateInvoice without a discount", () => {
  it("keeps today's per-line tax and totals", () => {
    const result = calculateInvoice([line("100.00", "20"), line("50.00", "0", "2")]);
    expect(result.lines).toEqual([
      { lineTotal: "100.00", discountAllocation: "0.00", lineTax: "20.00" },
      { lineTotal: "100.00", discountAllocation: "0.00", lineTax: "0.00" },
    ]);
    expect(result).toMatchObject({ subtotal: "200.00", discountTotal: "0.00", taxTotal: "20.00", total: "220.00" });
    expect(result.discountTooLarge).toBe(false);
  });

  it("treats a null discount the same as none", () => {
    expect(calculateInvoice([line("10.00", "10")], null)).toEqual(calculateInvoice([line("10.00", "10")]));
  });
});

describe("calculateInvoice with a discount", () => {
  it("applies a percentage before per-line tax (worked example 1)", () => {
    const result = calculateInvoice([line("100.00", "20"), line("50.00", "0")], { type: "PERCENT", value: "10" });
    expect(shares(result)).toEqual(["10.00", "5.00"]);
    expect(result).toMatchObject({ subtotal: "150.00", discountTotal: "15.00", taxTotal: "18.00", total: "153.00" });
  });

  it("spreads leftover cents to the largest line (worked example 2)", () => {
    const result = calculateInvoice([line("33.33"), line("33.33"), line("33.34")], { type: "FIXED", value: "10.00" });
    expect(shares(result)).toEqual(["3.33", "3.33", "3.34"]);
    expect(result).toMatchObject({ subtotal: "100.00", discountTotal: "10.00", total: "90.00" });
  });

  it("hands out several leftover cents, largest lines first, ties in line order", () => {
    // 0.05 over 10 + 10 + 10 + 3: shares floor to 0.01, 0.01, 0.01, 0.00 (0.03),
    // so the 2 leftover cents go to the first two 10.00 lines.
    const result = calculateInvoice([line("10.00"), line("3.00"), line("10.00"), line("10.00")], {
      type: "FIXED",
      value: "0.05",
    });
    expect(shares(result)).toEqual(["0.02", "0.00", "0.02", "0.01"]);
    expect(result.discountTotal).toBe("0.05");
  });

  it("never gives a line more than its total", () => {
    // A discount equal to the subtotal gives every line exactly its total.
    const full = calculateInvoice([line("1.00"), line("0.01")], { type: "FIXED", value: "1.01" });
    expect(shares(full)).toEqual(["1.00", "0.01"]);
    // 0.03 over 0.01 + 0.01 + 0.02: shares floor to 0.00, 0.00, 0.01; the 0.02 line
    // takes one leftover cent (now equal to its total) and the next goes to line 1.
    const result = calculateInvoice([line("0.01"), line("0.01"), line("0.02")], { type: "FIXED", value: "0.03" });
    expect(shares(result)).toEqual(["0.01", "0.00", "0.02"]);
    result.lines.forEach((l) => expect(Number(l.discountAllocation)).toBeLessThanOrEqual(Number(l.lineTotal)));
  });

  it("makes a 100% discount cover every line, with no tax", () => {
    const result = calculateInvoice([line("100.00", "20"), line("50.25", "10")], { type: "PERCENT", value: "100" });
    expect(shares(result)).toEqual(["100.00", "50.25"]);
    expect(result).toMatchObject({ discountTotal: "150.25", taxTotal: "0.00", total: "0.00" });
  });

  it("rounds a percentage of the subtotal half up", () => {
    // 1000.05 x 10% = 100.005 -> 100.01
    const result = calculateInvoice([line("1000.05")], { type: "PERCENT", value: "10" });
    expect(result.discountTotal).toBe("100.01");
    expect(result.total).toBe("900.04");
  });

  it("gives every line a zero share when the subtotal is zero", () => {
    const result = calculateInvoice([line("0.00", "20"), line("0", "5")], { type: "PERCENT", value: "50" });
    expect(shares(result)).toEqual(["0.00", "0.00"]);
    expect(result).toMatchObject({ discountTotal: "0.00", total: "0.00", discountTooLarge: false });
  });

  it("flags a fixed discount above the subtotal and doesn't apply it", () => {
    const result = calculateInvoice([line("40.00", "10")], { type: "FIXED", value: "40.01" });
    expect(result.discountTooLarge).toBe(true);
    expect(result).toMatchObject({ discountTotal: "0.00", taxTotal: "4.00", total: "44.00" });
  });

  it("allows a fixed discount equal to the subtotal", () => {
    const result = calculateInvoice([line("40.00", "10")], { type: "FIXED", value: "40" });
    expect(result).toMatchObject({ discountTooLarge: false, discountTotal: "40.00", taxTotal: "0.00", total: "0.00" });
  });

  it("floors shares exactly on very large invoices (F-19)", () => {
    // D x line / subtotal is 107053128.72999999998... and 150913627.47..., so the
    // exact floors are .72 and .47 and the leftover cent goes to the larger line.
    // 20-digit Decimal division used to round the first share up to .73.
    const result = calculateInvoice([line("207494039.82"), line("292505960.35")], {
      type: "FIXED",
      value: "257966756.20",
    });
    expect(shares(result)).toEqual(["107053128.72", "150913627.48"]);
    expect(result.discountTotal).toBe("257966756.20");
  });

  it("flags a subtotal above the column limit even when a discount shrinks the total (F-22)", () => {
    const result = calculateInvoice([line("9000000000.00"), line("9000000000.00")], { type: "PERCENT", value: "50" });
    expect(result).toMatchObject({ subtotal: "18000000000.00", total: "9000000000.00", oversizedTotal: true });
    expect(result.oversizedLines).toEqual([]);
  });

  it("does not flag a subtotal exactly at the limit", () => {
    const result = calculateInvoice([line("9999999999.99")], { type: "FIXED", value: "1" });
    expect(result.oversizedTotal).toBe(false);
  });

  it("always sums shares exactly to the discount", () => {
    const lines = [line("12.34", "7"), line("0.99"), line("456.78", "21"), line("3.21", "5", "3")];
    const result = calculateInvoice(lines, { type: "PERCENT", value: "13.37" });
    const sum = result.lines.reduce((total, l) => total + Math.round(Number(l.discountAllocation) * 100), 0);
    expect(sum).toBe(Math.round(Number(result.discountTotal) * 100));
  });
});

describe("parseDiscount", () => {
  it("treats an empty type as no discount and ignores the value", () => {
    expect(parseDiscount("", "")).toEqual({ ok: true, discount: null });
    expect(parseDiscount("", "abc")).toEqual({ ok: true, discount: null });
  });

  it("accepts fixed amounts above zero with up to 2 decimals", () => {
    expect(parseDiscount("FIXED", " 10 ")).toEqual({ ok: true, discount: { type: "FIXED", value: "10" } });
    expect(parseDiscount("FIXED", "10.50")).toEqual({ ok: true, discount: { type: "FIXED", value: "10.50" } });
    expect(parseDiscount("FIXED", "0.01")).toEqual({ ok: true, discount: { type: "FIXED", value: "0.01" } });
  });

  it.each(["", "0", "0.00", "-5", "10.555", "1e3", "abc", "12345678901"])("rejects fixed %j", (value) => {
    expect(parseDiscount("FIXED", value)).toEqual({ ok: false, error: DISCOUNT_AMOUNT_ERROR });
  });

  it("accepts percentages from 0.01 to 100", () => {
    expect(parseDiscount("PERCENT", "0.01")).toEqual({ ok: true, discount: { type: "PERCENT", value: "0.01" } });
    expect(parseDiscount("PERCENT", "12.5")).toEqual({ ok: true, discount: { type: "PERCENT", value: "12.5" } });
    expect(parseDiscount("PERCENT", "100")).toEqual({ ok: true, discount: { type: "PERCENT", value: "100" } });
  });

  it.each(["", "0", "0.00", "100.01", "101", "12.345", "-1", "abc"])("rejects percent %j", (value) => {
    expect(parseDiscount("PERCENT", value)).toEqual({ ok: false, error: DISCOUNT_PERCENT_ERROR });
  });

  it("accepts 100.00 and a leading zero, rejects a blank value", () => {
    expect(parseDiscount("PERCENT", "100.00")).toEqual({ ok: true, discount: { type: "PERCENT", value: "100.00" } });
    expect(parseDiscount("FIXED", "010")).toEqual({ ok: true, discount: { type: "FIXED", value: "010" } });
    expect(parseDiscount("FIXED", "   ")).toEqual({ ok: false, error: DISCOUNT_AMOUNT_ERROR });
    expect(parseDiscount("PERCENT", "   ")).toEqual({ ok: false, error: DISCOUNT_PERCENT_ERROR });
  });

  it("rejects an unknown type", () => {
    expect(parseDiscount("COUPON", "10")).toEqual({ ok: false, error: DISCOUNT_TYPE_ERROR });
  });
});

const formLine = (unitPrice: string, taxRate = "0") => ({
  key: unitPrice,
  serviceId: "",
  description: "Work",
  unitType: "",
  quantity: "1",
  unitPrice,
  taxRate,
});

describe("previewInvoice discount handling", () => {
  it("applies a valid discount like the server", () => {
    const preview = previewInvoice([formLine("100.00", "20"), formLine("50.00")], {
      discountType: "PERCENT",
      discountValue: "10",
    });
    expect(preview).toMatchObject({ discountTotal: "15.00", taxTotal: "18.00", total: "153.00", discountNotApplied: null });
  });

  it("leaves out an invalid discount and says why", () => {
    const preview = previewInvoice([formLine("100.00")], { discountType: "PERCENT", discountValue: "150" });
    expect(preview).toMatchObject({ discountTotal: "0.00", total: "100.00", discountNotApplied: DISCOUNT_PERCENT_ERROR });
  });

  it("leaves out a fixed discount above the subtotal and says why", () => {
    const preview = previewInvoice([formLine("40.00", "10")], { discountType: "FIXED", discountValue: "40.01" });
    expect(preview).toMatchObject({ discountTotal: "0.00", total: "44.00", discountNotApplied: DISCOUNT_TOO_LARGE_ERROR });
  });

  it("only counts complete lines toward the discount", () => {
    const preview = previewInvoice([formLine("100.00"), formLine("abc")], { discountType: "FIXED", discountValue: "10" });
    expect(preview).toMatchObject({ subtotal: "100.00", discountTotal: "10.00", incompleteCount: 1, discountNotApplied: null });
  });

  it("shows an oversized subtotal as too large (F-22)", () => {
    const preview = previewInvoice([formLine("9000000000.00"), formLine("9000000000.00")], {
      discountType: "PERCENT",
      discountValue: "50",
    });
    expect(preview.totalTooLarge).toBe(true);
  });

  it("reports nothing when there is no discount", () => {
    const preview = previewInvoice([formLine("100.00")]);
    expect(preview).toMatchObject({ discountTotal: "0.00", discountNotApplied: null });
  });
});
