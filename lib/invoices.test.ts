import { describe, expect, it, vi } from "vitest";

// parseInvoiceForm is pure, but its module also holds the data loaders; stub
// their database and session dependencies so importing it never connects.
vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/lib/auth-session", () => ({ requireUser: vi.fn(), getCurrentUser: vi.fn() }));

const { parseInvoiceForm } = await import("@/lib/invoices");
const { DISCOUNT_PERCENT_ERROR, DISCOUNT_TOO_LARGE_ERROR } = await import("@/lib/invoice-math");
const { PAYMENT_TERMS_ERROR } = await import("@/lib/invoice-fields");

const form = (discount: { discountType?: string; discountValue?: string }, unitPrice = "40.00") => {
  const data = new FormData();
  data.set("clientId", "client_1");
  data.set("currency", "USD");
  data.set("issueDate", "2026-11-19");
  data.set("dueDate", "2026-12-19");
  data.set("notes", "");
  data.set("items", JSON.stringify([{ serviceId: "", description: "Work", quantity: "1", unitPrice, taxRate: "10" }]));
  if (discount.discountType !== undefined) data.set("discountType", discount.discountType);
  if (discount.discountValue !== undefined) data.set("discountValue", discount.discountValue);
  return data;
};

describe("parseInvoiceForm discount wiring", () => {
  it("stores a valid discount and its amounts", () => {
    const parsed = parseInvoiceForm(form({ discountType: "FIXED", discountValue: "10" }));
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.data.discount).toEqual({ type: "FIXED", value: "10" });
    expect(parsed.data.amounts).toMatchObject({ discountTotal: "10.00", taxTotal: "3.00", total: "33.00" });
    expect(parsed.data.amounts.lines[0].discountAllocation).toBe("10.00");
  });

  it("rejects a fixed discount above the subtotal on discountValue", () => {
    const parsed = parseInvoiceForm(form({ discountType: "FIXED", discountValue: "40.01" }));
    expect(parsed.ok).toBe(false);
    if (parsed.ok) return;
    expect(parsed.result.fieldErrors).toEqual({ discountValue: DISCOUNT_TOO_LARGE_ERROR });
  });

  it("rejects an invalid percentage on discountValue", () => {
    const parsed = parseInvoiceForm(form({ discountType: "PERCENT", discountValue: "120" }));
    expect(parsed.ok).toBe(false);
    if (parsed.ok) return;
    expect(parsed.result.fieldErrors).toEqual({ discountValue: DISCOUNT_PERCENT_ERROR });
  });

  it("ignores a value when no discount type is set", () => {
    const parsed = parseInvoiceForm(form({ discountType: "", discountValue: "999" }));
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.data.discount).toBeNull();
    expect(parsed.data.amounts).toMatchObject({ discountTotal: "0.00", total: "44.00" });
  });

  it("rejects a subtotal above the column limit even when the discounted total fits (F-22)", () => {
    const data = form({ discountType: "PERCENT", discountValue: "50" });
    data.set(
      "items",
      JSON.stringify(
        ["9000000000.00", "9000000000.00"].map((unitPrice) => ({
          serviceId: "",
          description: "Work",
          quantity: "1",
          unitPrice,
          taxRate: "0",
        })),
      ),
    );
    const parsed = parseInvoiceForm(data);
    expect(parsed.ok).toBe(false);
    if (parsed.ok) return;
    expect(parsed.result).toEqual({ success: false, error: "The invoice total is too large." });
  });

  it("treats missing discount fields as no discount", () => {
    const parsed = parseInvoiceForm(form({}));
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.data.discount).toBeNull();
  });
});

describe("parseInvoiceForm payment terms and instructions", () => {
  const withHeader = (fields: Record<string, string>) => {
    const data = form({});
    for (const [name, value] of Object.entries(fields)) data.set(name, value);
    return data;
  };
  const errorsOf = (data: FormData) => {
    const parsed = parseInvoiceForm(data);
    expect(parsed.ok).toBe(false);
    return parsed.ok ? {} : (parsed.result.fieldErrors ?? {});
  };

  it("derives the due date from the terms and ignores the submitted one", () => {
    const parsed = parseInvoiceForm(withHeader({ paymentTerms: "30", dueDate: "2030-01-01" }));
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.data.paymentTermsDays).toBe(30);
    expect(parsed.data.dueDate.toISOString().slice(0, 10)).toBe("2026-12-19");
  });

  it("accepts terms with a blank due date", () => {
    const parsed = parseInvoiceForm(withHeader({ paymentTerms: "0", dueDate: "" }));
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.data.paymentTermsDays).toBe(0);
    expect(parsed.data.dueDate.toISOString().slice(0, 10)).toBe("2026-11-19");
  });

  it("rejects invalid terms on paymentTerms", () => {
    expect(errorsOf(withHeader({ paymentTerms: "400" }))).toEqual({ paymentTerms: PAYMENT_TERMS_ERROR });
  });

  it("keeps the manual due date and its rules when terms are blank", () => {
    const parsed = parseInvoiceForm(withHeader({ paymentTerms: "" }));
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.data.paymentTermsDays).toBeNull();
    expect(parsed.data.dueDate.toISOString().slice(0, 10)).toBe("2026-12-19");
    expect(errorsOf(withHeader({ dueDate: "2026-11-01" }))).toEqual({
      dueDate: "Due date can't be before the issue date",
    });
  });

  it("reports only the issue date when terms are set and the issue date is invalid", () => {
    expect(errorsOf(withHeader({ paymentTerms: "30", issueDate: "", dueDate: "" }))).toEqual({
      issueDate: "Enter a valid date",
    });
  });

  it("trims instructions, stores blank as null, and limits them to 2000 characters", () => {
    const parsed = parseInvoiceForm(withHeader({ paymentInstructions: "  IBAN NL00 BANK 0123\n  " }));
    expect(parsed.ok && parsed.data.paymentInstructions).toBe("IBAN NL00 BANK 0123");
    const blank = parseInvoiceForm(withHeader({ paymentInstructions: "   " }));
    expect(blank.ok && blank.data.paymentInstructions).toBeNull();
    expect(errorsOf(withHeader({ paymentInstructions: "x".repeat(2001) }))).toEqual({
      paymentInstructions: "Payment instructions must be 2000 characters or fewer",
    });
  });
});

describe("parseInvoiceForm derived due date limits", () => {
  it("reports terms that push the due date past 9999 on paymentTerms", () => {
    const data = form({});
    data.set("issueDate", "9999-12-20");
    data.set("paymentTerms", "30");
    const parsed = parseInvoiceForm(data);
    expect(parsed.ok).toBe(false);
    if (parsed.ok) return;
    expect(parsed.result.fieldErrors).toEqual({ paymentTerms: "These terms put the due date past the year 9999" });
  });
});

describe("parseInvoiceForm currency", () => {
  const withCurrency = (currency: string | null) => {
    const data = form({});
    if (currency === null) data.delete("currency");
    else data.set("currency", currency);
    return data;
  };

  it("stores a valid ISO 4217 code", () => {
    const parsed = parseInvoiceForm(withCurrency("EUR"));
    expect(parsed.ok && parsed.data.currency).toBe("EUR");
  });

  it.each([["missing", null], ["lowercase", "eur"], ["unknown", "XYZ"], ["two-letter", "US"], ["blank", ""]])(
    "rejects a %s code on currency",
    (_label, currency) => {
      const parsed = parseInvoiceForm(withCurrency(currency));
      expect(parsed.ok).toBe(false);
      expect(parsed.ok ? null : parsed.result.fieldErrors?.currency).toBe("Choose a currency");
    },
  );

  it("reports a currency error alongside other field errors", () => {
    const data = withCurrency("XYZ");
    data.set("issueDate", "not-a-date");
    const parsed = parseInvoiceForm(data);
    const errors = parsed.ok ? {} : (parsed.result.fieldErrors ?? {});
    expect(errors.currency).toBe("Choose a currency");
    expect(errors.issueDate).toBe("Enter a valid date");
  });
});

describe("parseInvoiceForm line units", () => {
  const withUnit = (unitType?: unknown) => {
    const data = form({});
    const line: Record<string, unknown> = { serviceId: "", description: "Work", quantity: "2", unitPrice: "40.00", taxRate: "10" };
    if (unitType !== undefined) line.unitType = unitType;
    data.set("items", JSON.stringify([line]));
    return data;
  };

  it.each(["HOUR", "DAY", "PROJECT", "ITEM"])("stores the %s unit", (unit) => {
    const parsed = parseInvoiceForm(withUnit(unit));
    expect(parsed.ok && parsed.data.items[0].unitType).toBe(unit);
  });

  it.each([["blank", ""], ["missing", undefined]])("stores a %s unit as no unit", (_label, unit) => {
    const parsed = parseInvoiceForm(withUnit(unit));
    expect(parsed.ok).toBe(true);
    expect(parsed.ok && parsed.data.items[0].unitType).toBeNull();
  });

  it.each(["WEEK", "hour"])("rejects the unknown unit %s on the line field", (unit) => {
    const parsed = parseInvoiceForm(withUnit(unit));
    expect(parsed.ok).toBe(false);
    expect(parsed.ok ? null : parsed.result.fieldErrors?.["items.0.unitType"]).toBe("Choose a unit or No unit");
  });
});
