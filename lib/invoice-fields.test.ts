import { describe, expect, it } from "vitest";
import { PAYMENT_TERMS_ERROR, addDays, blankInvoiceHeader, dueDateFromTerms, parsePaymentTerms, paymentTermsLabel } from "@/lib/invoice-fields";

describe("parsePaymentTerms", () => {
  it.each([
    ["", null],
    ["   ", null],
    ["0", 0],
    ["30", 30],
    [" 30 ", 30],
    ["365", 365],
    ["030", 30],
  ])("accepts %j as %j", (value, days) => {
    expect(parsePaymentTerms(value)).toEqual({ ok: true, days });
  });

  it.each(["366", "-1", "1.5", "abc", "1e2", "1000"])("rejects %j", (value) => {
    expect(parsePaymentTerms(value)).toEqual({ ok: false, error: PAYMENT_TERMS_ERROR });
  });
});

describe("addDays", () => {
  it.each([
    ["2026-11-19", 0, "2026-11-19"],
    ["2026-11-19", 30, "2026-12-19"],
    ["2026-01-31", 1, "2026-02-01"],
    ["2026-12-15", 30, "2027-01-14"],
    ["2028-02-28", 1, "2028-02-29"],
  ])("%s + %i days = %s", (date, days, expected) => {
    expect(addDays(date, days)).toBe(expected);
  });
});

describe("dueDateFromTerms", () => {
  it.each([
    ["2026-11-19", 30, "2026-12-19"],
    ["9999-12-01", 30, "9999-12-31"],
    ["9999-12-20", 30, ""],
    ["9999-12-31", 1, ""],
  ])("%s + %i days = %j", (date, days, expected) => {
    expect(dueDateFromTerms(date, days)).toBe(expected);
  });
});

describe("paymentTermsLabel", () => {
  it("labels 0 days as due on receipt and others as Net N", () => {
    expect(paymentTermsLabel(0)).toBe("Due on receipt");
    expect(paymentTermsLabel(30)).toBe("Net 30");
  });
});

describe("blankInvoiceHeader", () => {
  const none = { paymentTermsDays: null, paymentInstructions: null };

  it("leaves terms, due date and instructions blank without defaults", () => {
    expect(blankInvoiceHeader("2026-11-20", "EUR", none)).toEqual({
      clientId: "",
      currency: "EUR",
      issueDate: "2026-11-20",
      paymentTerms: "",
      dueDate: "",
      notes: "",
      paymentInstructions: "",
    });
  });

  it.each([
    [0, "2026-11-20"],
    [30, "2026-12-20"],
  ])("sets %i days of terms and the due date %s", (days, dueDate) => {
    const header = blankInvoiceHeader("2026-11-20", "EUR", { ...none, paymentTermsDays: days });
    expect(header).toMatchObject({ paymentTerms: String(days), dueDate });
  });

  it("pre-fills the default instructions", () => {
    const header = blankInvoiceHeader("2026-11-20", "USD", { ...none, paymentInstructions: "Pay by bank transfer" });
    expect(header.paymentInstructions).toBe("Pay by bank transfer");
  });
});
