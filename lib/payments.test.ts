import { describe, expect, it } from "vitest";
import {
  PAYMENT_AMOUNT_FORMAT_ERROR,
  PAYMENT_AMOUNT_ZERO_ERROR,
  PAYMENT_DATE_ERROR,
  PAYMENT_CANCELLED_ERROR,
  PAYMENT_DRAFT_ERROR,
  PAYMENT_METHOD_ERROR,
  PAYMENT_PAID_IN_FULL_ERROR,
} from "@/lib/payment-fields";
import { CURRENCY_LOCKED_ERROR, checkInvoiceEdit, checkNewPayment, parsePaymentForm, paymentBalance } from "@/lib/payments";

const form = (overrides: Record<string, string> = {}) => {
  const data = new FormData();
  const values = { amount: "150.50", paymentDate: "2026-11-19", method: "BANK_TRANSFER", reference: "", notes: "", ...overrides };
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
};

const fieldErrors = (overrides: Record<string, string>) => {
  const parsed = parsePaymentForm(form(overrides));
  if (parsed.ok) throw new Error("expected a failure");
  return parsed.fieldErrors;
};

describe("parsePaymentForm", () => {
  it("accepts valid input and stores blank reference and notes as null", () => {
    expect(parsePaymentForm(form({ amount: " 150.50 " }))).toMatchObject({
      ok: true,
      data: { amount: "150.50", paymentDate: "2026-11-19", method: "BANK_TRANSFER", reference: null, notes: null },
    });
  });

  it("keeps a trimmed reference and notes", () => {
    const parsed = parsePaymentForm(form({ reference: " TX-1 ", notes: " thanks " }));
    expect(parsed.ok && parsed.data).toMatchObject({ reference: "TX-1", notes: "thanks" });
  });

  it.each(["abc", "1.234", "-5", "", "1e3"])("rejects the malformed amount %j", (amount) => {
    expect(fieldErrors({ amount }).amount).toBe(PAYMENT_AMOUNT_FORMAT_ERROR);
  });

  it.each(["0", "0.00"])("rejects the zero amount %j", (amount) => {
    expect(fieldErrors({ amount }).amount).toBe(PAYMENT_AMOUNT_ZERO_ERROR);
  });

  it.each(["2026-02-30", "19/11/2026", ""])("rejects the invalid date %j", (paymentDate) => {
    expect(fieldErrors({ paymentDate }).paymentDate).toBe(PAYMENT_DATE_ERROR);
  });

  it.each(["", "BITCOIN", "cash"])("rejects the method %j", (method) => {
    expect(fieldErrors({ method }).method).toBe(PAYMENT_METHOD_ERROR);
  });

  it("rejects a reference or notes over their limits", () => {
    const errors = fieldErrors({ reference: "r".repeat(101), notes: "n".repeat(501) });
    expect(errors.reference).toBe("Reference must be 100 characters or fewer");
    expect(errors.notes).toBe("Notes must be 500 characters or fewer");
    expect(parsePaymentForm(form({ reference: "r".repeat(100), notes: "n".repeat(500) })).ok).toBe(true);
  });
});

describe("paymentBalance", () => {
  it("owes the full total with no payments", () => {
    expect(paymentBalance("100.00", [])).toEqual({ paid: "0.00", balance: "100.00" });
  });

  it("adds partial payments without float drift", () => {
    expect(paymentBalance("0.30", ["0.10", "0.20"])).toEqual({ paid: "0.30", balance: "0.00" });
    expect(paymentBalance("1000.00", ["333.33", "333.33"])).toEqual({ paid: "666.66", balance: "333.34" });
  });
});

describe("checkNewPayment", () => {
  const base = { status: "UNPAID", amount: "50.00", balance: "50.00", currency: "USD" };

  it("refuses a Draft invoice", () => {
    expect(checkNewPayment({ ...base, status: "DRAFT" })).toEqual({ error: PAYMENT_DRAFT_ERROR });
  });

  it("refuses a Cancelled invoice", () => {
    expect(checkNewPayment({ ...base, status: "CANCELLED" })).toEqual({ error: PAYMENT_CANCELLED_ERROR });
  });

  it("allows exactly the balance on an Unpaid invoice", () => {
    expect(checkNewPayment(base)).toBeNull();
  });

  it("refuses one cent over the balance on the amount field", () => {
    expect(checkNewPayment({ ...base, amount: "50.01" })).toEqual({
      field: "amount",
      error: "This is more than the balance due ($50.00)",
    });
  });

  it("refuses any payment once the balance is 0", () => {
    expect(checkNewPayment({ ...base, amount: "0.01", balance: "0.00" })).toEqual({ error: PAYMENT_PAID_IN_FULL_ERROR });
  });
});

describe("checkInvoiceEdit", () => {
  const base = { newTotal: "100.00", newCurrency: "USD", currentCurrency: "USD", paid: "40.00", hasPayments: true };

  it("allows anything when there are no payments", () => {
    expect(checkInvoiceEdit({ ...base, hasPayments: false, paid: "0", newCurrency: "EUR", newTotal: "1.00" })).toBeNull();
  });

  it("refuses a currency change once payments exist", () => {
    expect(checkInvoiceEdit({ ...base, newCurrency: "EUR" })?.fieldErrors).toEqual({ currency: CURRENCY_LOCKED_ERROR });
  });

  it("refuses a total below the amount paid and allows one equal to it", () => {
    expect(checkInvoiceEdit({ ...base, newTotal: "39.99" })).toEqual({
      error: "This invoice has $40.00 in payments. The total can't be less than that.",
    });
    expect(checkInvoiceEdit({ ...base, newTotal: "40.00" })).toBeNull();
  });
});
