import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/lib/auth-session", () => ({ requireUser: vi.fn(), getCurrentUser: vi.fn() }));

const { duplicateFormValues } = await import("@/lib/invoices");
type InvoiceDetail = import("@/lib/invoices").InvoiceDetail;

const item = (overrides: Partial<InvoiceDetail["items"][number]> = {}): InvoiceDetail["items"][number] => ({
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

const source = (overrides: Partial<InvoiceDetail> = {}): InvoiceDetail => ({
  id: "inv_1",
  number: "INV-0007",
  clientId: "client_1",
  clientName: "Acme",
  clientCompanyName: null,
  clientEmail: null,
  clientBillingAddress: null,
  issueDate: "2026-01-05",
  dueDate: "2026-02-04",
  status: "PAID",
  currency: "EUR",
  notes: "Thanks",
  paymentTermsDays: 30,
  paymentInstructions: "IBAN 123",
  subtotal: "100.00",
  discountType: "PERCENT",
  discountValue: "10.00",
  discountTotal: "10.00",
  taxTotal: "9.00",
  total: "99.00",
  paid: "99.00",
  balance: "0.00",
  sourceEstimate: null,
  items: [item()],
  payments: [{ id: "pay_1", amount: "99.00", paymentDate: "2026-01-10", method: "Bank", reference: null, notes: null }],
  ...overrides,
});

describe("duplicateFormValues", () => {
  it("copies the header with today's issue date and a due date from the terms", () => {
    expect(duplicateFormValues(source(), "2026-11-20").header).toEqual({
      clientId: "client_1",
      currency: "EUR",
      issueDate: "2026-11-20",
      paymentTerms: "30",
      dueDate: "2026-12-20",
      notes: "Thanks",
      paymentInstructions: "IBAN 123",
    });
  });

  it("leaves terms and the due date blank when the source has no terms", () => {
    const { header } = duplicateFormValues(source({ paymentTermsDays: null }), "2026-11-20");
    expect(header.paymentTerms).toBe("");
    expect(header.dueDate).toBe("");
    expect(header.issueDate).toBe("2026-11-20");
  });

  it("maps null notes and instructions to empty strings", () => {
    const { header } = duplicateFormValues(source({ notes: null, paymentInstructions: null }), "2026-11-20");
    expect(header.notes).toBe("");
    expect(header.paymentInstructions).toBe("");
  });

  it("copies the discount, or none", () => {
    expect(duplicateFormValues(source(), "2026-11-20").discount).toEqual({ discountType: "PERCENT", discountValue: "10.00" });
    expect(duplicateFormValues(source({ discountType: null, discountValue: null }), "2026-11-20").discount).toEqual({
      discountType: "",
      discountValue: "",
    });
  });

  it("copies stored line values in order, with a missing service or unit as blank", () => {
    const items = [
      item({ id: "a", description: "First" }),
      item({ id: "b", serviceId: null, description: "Custom", quantity: "1.50", unitType: null, unitPrice: "20.00", taxRate: "0.00" }),
    ];
    expect(duplicateFormValues(source({ items }), "2026-11-20").lines).toEqual([
      { serviceId: "service_1", description: "First", quantity: "2.00", unitType: "HOUR", unitPrice: "50.00", taxRate: "10.00" },
      { serviceId: "", description: "Custom", quantity: "1.50", unitType: "", unitPrice: "20.00", taxRate: "0.00" },
    ]);
  });
});
