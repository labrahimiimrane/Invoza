import { describe, expect, it, vi } from "vitest";

// parseInvoiceForm is pure, but its module also holds the data loaders; stub
// their database and session dependencies so importing it never connects.
vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/lib/auth-session", () => ({ requireUser: vi.fn(), getCurrentUser: vi.fn() }));

const { parseInvoiceForm } = await import("@/lib/invoices");
const { DISCOUNT_PERCENT_ERROR, DISCOUNT_TOO_LARGE_ERROR } = await import("@/lib/invoice-math");

const form = (discount: { discountType?: string; discountValue?: string }, unitPrice = "40.00") => {
  const data = new FormData();
  data.set("clientId", "client_1");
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
