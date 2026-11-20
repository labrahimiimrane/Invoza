import { describe, expect, it, vi } from "vitest";

// parseEstimateForm is pure, but its module also holds the data loaders; stub
// their database and session dependencies so importing it never connects.
vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/lib/auth-session", () => ({ requireUser: vi.fn(), getCurrentUser: vi.fn() }));

const { parseEstimateForm, estimateFormValues } = await import("@/lib/estimates");
const { EXPIRY_BEFORE_ISSUE_ERROR, formatEstimateNumber } = await import("@/lib/estimate-fields");
const { calculateInvoice, DISCOUNT_TOO_LARGE_ERROR } = await import("@/lib/invoice-math");
const { INVALID_ERROR, ITEMS_READ_ERROR } = await import("@/lib/line-items-form");

const LINES = [
  { serviceId: "", description: "Design", quantity: "2", unitType: "HOUR", unitPrice: "40.00", taxRate: "10" },
  { serviceId: "", description: "Build", quantity: "1", unitPrice: "120", taxRate: "0" },
];

const form = (overrides: Record<string, string> = {}, items: unknown = LINES) => {
  const data = new FormData();
  const values: Record<string, string> = {
    clientId: "cm3client0000000000000001",
    currency: "USD",
    issueDate: "2026-11-19",
    expiryDate: "2026-12-19",
    notes: "",
    items: typeof items === "string" ? items : JSON.stringify(items),
    ...overrides,
  };
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
};

const failure = (data: FormData) => {
  const parsed = parseEstimateForm(data);
  if (parsed.ok) throw new Error("expected a failure");
  return parsed.result;
};

describe("parseEstimateForm", () => {
  it("parses a valid estimate with the same totals as invoices", () => {
    const parsed = parseEstimateForm(form());
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.data.expiryDate.toISOString()).toBe("2026-12-19T00:00:00.000Z");
    expect(parsed.data.discount).toBeNull();
    expect(parsed.data.items[0].unitType).toBe("HOUR");
    expect(parsed.data.amounts).toEqual(calculateInvoice(parsed.data.items, null));
    expect(parsed.data.amounts).toMatchObject({ subtotal: "200.00", taxTotal: "8.00", total: "208.00" });
  });

  it("applies a percentage discount through the shared math", () => {
    const parsed = parseEstimateForm(form({ discountType: "PERCENT", discountValue: "10" }));
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.data.discount).toEqual({ type: "PERCENT", value: "10" });
    expect(parsed.data.amounts).toEqual(calculateInvoice(parsed.data.items, parsed.data.discount));
    expect(parsed.data.amounts.discountTotal).toBe("20.00");
  });

  it("requires an expiry date", () => {
    expect(failure(form({ expiryDate: "" })).fieldErrors).toEqual({ expiryDate: "Enter an expiry date" });
    expect(failure(form({ expiryDate: "2026-02-30" })).fieldErrors).toEqual({ expiryDate: "Enter a valid date" });
  });

  it("rejects an expiry before the issue date, but allows the same day", () => {
    expect(failure(form({ expiryDate: "2026-11-18" })).fieldErrors).toEqual({ expiryDate: EXPIRY_BEFORE_ISSUE_ERROR });
    expect(parseEstimateForm(form({ expiryDate: "2026-11-19" })).ok).toBe(true);
  });

  it("rejects an invalid client id", () => {
    expect(failure(form({ clientId: "" })).fieldErrors).toEqual({ clientId: "Choose a client" });
  });

  it("requires at least one line and at most 100", () => {
    expect(failure(form({}, [])).fieldErrors).toEqual({ items: "Please add at least one line item." });
    const many = Array.from({ length: 101 }, () => LINES[1]);
    expect(failure(form({}, many)).fieldErrors).toEqual({ items: "An estimate can have up to 100 lines." });
  });

  it("reports line field errors by index alongside header errors", () => {
    const result = failure(form({ expiryDate: "" }, [LINES[0], { ...LINES[1], quantity: "0" }]));
    expect(result.error).toBe(INVALID_ERROR);
    expect(result.fieldErrors).toEqual({
      expiryDate: "Enter an expiry date",
      "items.1.quantity": "Enter a quantity greater than 0, up to 2 decimals",
    });
  });

  it("treats a malformed items payload as a read error", () => {
    expect(failure(form({}, "not json"))).toEqual({ success: false, error: ITEMS_READ_ERROR });
    expect(failure(form({}, { not: "an array" }))).toEqual({ success: false, error: ITEMS_READ_ERROR });
  });

  it("rejects a fixed discount above the subtotal", () => {
    expect(failure(form({ discountType: "FIXED", discountValue: "200.01" })).fieldErrors).toEqual({
      discountValue: DISCOUNT_TOO_LARGE_ERROR,
    });
  });

  it("names the estimate when the total is too large", () => {
    const huge = Array.from({ length: 2 }, () => ({ ...LINES[1], unitPrice: "9000000000" }));
    expect(failure(form({}, huge))).toEqual({ success: false, error: "The estimate total is too large." });
  });
});

describe("formatEstimateNumber", () => {
  it("pads like invoice numbers with the EST- prefix", () => {
    expect(formatEstimateNumber(1)).toBe("EST-0001");
    expect(formatEstimateNumber(12345)).toBe("EST-12345");
  });
});

describe("estimateFormValues", () => {
  it("pre-fills the edit form from the stored snapshot", () => {
    const values = estimateFormValues({
      id: "e1",
      number: "EST-0001",
      clientId: "c1",
      clientName: "Acme",
      clientCompanyName: null,
      clientEmail: null,
      clientBillingAddress: null,
      issueDate: "2026-11-19",
      expiryDate: "2026-12-19",
      status: "SENT",
      currency: "EUR",
      notes: null,
      subtotal: "80.00",
      discountType: "FIXED",
      discountValue: "5.00",
      discountTotal: "5.00",
      taxTotal: "0.00",
      total: "75.00",
      items: [
        {
          id: "i1",
          serviceId: null,
          description: "Work",
          quantity: "2.00",
          unitType: null,
          unitPrice: "40.00",
          taxRate: "0.00",
          lineTotal: "80.00",
          discountAllocation: "5.00",
        },
      ],
      invoice: null,
    });
    expect(values).toEqual({
      header: { clientId: "c1", currency: "EUR", issueDate: "2026-11-19", expiryDate: "2026-12-19", notes: "" },
      lines: [{ serviceId: "", description: "Work", quantity: "2.00", unitType: "", unitPrice: "40.00", taxRate: "0.00" }],
      discount: { discountType: "FIXED", discountValue: "5.00" },
    });
  });
});
