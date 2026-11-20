import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/lib/auth-session", () => ({ requireUser: vi.fn(), getCurrentUser: vi.fn() }));

const { estimateInvoiceFormValues } = await import("@/lib/invoices");
type EstimateDetail = import("@/lib/estimates").EstimateDetail;

const item = (overrides: Partial<EstimateDetail["items"][number]> = {}): EstimateDetail["items"][number] => ({
  id: "item_1",
  serviceId: "service_1",
  description: "Design",
  quantity: "2.00",
  unitType: "HOUR",
  unitPrice: "50.00",
  taxRate: "10.00",
  lineTotal: "100.00",
  discountAllocation: "0.00",
  ...overrides,
});

const estimate = (overrides: Partial<EstimateDetail> = {}): EstimateDetail => ({
  id: "est_1",
  number: "EST-0003",
  clientId: "client_1",
  clientName: "Acme",
  clientCompanyName: null,
  clientEmail: null,
  clientBillingAddress: null,
  issueDate: "2026-10-01",
  expiryDate: "2026-10-31",
  status: "ACCEPTED",
  currency: "EUR",
  notes: "Thanks",
  subtotal: "130.00",
  discountType: "FIXED",
  discountValue: "5.00",
  discountTotal: "5.00",
  taxTotal: "12.50",
  total: "137.50",
  items: [item(), item({ id: "item_2", serviceId: null, description: "Hosting", quantity: "1.00", unitType: null, unitPrice: "30.00", taxRate: "0.00", lineTotal: "30.00" })],
  invoice: null,
  ...overrides,
});

const NO_DEFAULTS = { paymentTermsDays: null, paymentInstructions: null };
const TODAY = "2026-11-20";

describe("estimateInvoiceFormValues", () => {
  it("copies client, currency and notes with today's issue date and no due date without default terms", () => {
    expect(estimateInvoiceFormValues(estimate(), TODAY, NO_DEFAULTS).header).toEqual({
      clientId: "client_1",
      currency: "EUR",
      issueDate: TODAY,
      paymentTerms: "",
      dueDate: "",
      notes: "Thanks",
      paymentInstructions: "",
    });
  });

  it("uses the Settings default terms and instructions, never the expiry date", () => {
    const { header } = estimateInvoiceFormValues(estimate(), TODAY, { paymentTermsDays: 14, paymentInstructions: "IBAN 123" });
    expect(header.paymentTerms).toBe("14");
    expect(header.dueDate).toBe("2026-12-04");
    expect(header.paymentInstructions).toBe("IBAN 123");
    expect(Object.values(header)).not.toContain("2026-10-31");
  });

  it("copies the snapshot lines in order, with null service and unit as blank", () => {
    expect(estimateInvoiceFormValues(estimate(), TODAY, NO_DEFAULTS).lines).toEqual([
      { serviceId: "service_1", description: "Design", quantity: "2.00", unitType: "HOUR", unitPrice: "50.00", taxRate: "10.00" },
      { serviceId: "", description: "Hosting", quantity: "1.00", unitType: "", unitPrice: "30.00", taxRate: "0.00" },
    ]);
  });

  it("copies the discount, or none", () => {
    expect(estimateInvoiceFormValues(estimate(), TODAY, NO_DEFAULTS).discount).toEqual({ discountType: "FIXED", discountValue: "5.00" });
    expect(
      estimateInvoiceFormValues(estimate({ discountType: null, discountValue: null }), TODAY, NO_DEFAULTS).discount,
    ).toEqual({ discountType: "", discountValue: "" });
  });

  it("turns null notes into an empty string", () => {
    expect(estimateInvoiceFormValues(estimate({ notes: null }), TODAY, NO_DEFAULTS).header.notes).toBe("");
  });
});
