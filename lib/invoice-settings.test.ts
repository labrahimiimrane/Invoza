import { describe, expect, it, vi } from "vitest";
import { PAYMENT_TERMS_ERROR } from "@/lib/invoice-fields";

// The schema and mapper are pure; stub the loaders' dependencies so importing never connects.
vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/lib/auth-session", () => ({ requireUser: vi.fn() }));

const { invoiceSettingsSchema, toInvoiceSettingsDTO } = await import("@/lib/invoice-settings");

const { DEFAULT_INVOICE_SETTINGS } = await import("@/lib/invoice-settings");

const input = (
  extra: Partial<Record<"defaultPaymentTerms" | "defaultPaymentInstructions" | "footerText" | "invoiceTemplate", string>>,
) => ({
  numberPrefix: "INV-",
  nextNumber: "1",
  defaultTaxRate: "",
  defaultPaymentTerms: "",
  defaultPaymentInstructions: "",
  footerText: "",
  invoiceTemplate: "CLASSIC",
  ...extra,
});

describe("invoiceSettingsSchema defaults and footer", () => {
  it("stores blank values as null", () => {
    expect(invoiceSettingsSchema.parse(input({ defaultPaymentInstructions: "  " }))).toMatchObject({
      defaultPaymentTerms: null,
      defaultPaymentInstructions: null,
      footerText: null,
    });
  });

  it.each([
    ["0", 0],
    ["30", 30],
    [" 14 ", 14],
    ["365", 365],
  ])("accepts %j days as %i", (value, days) => {
    expect(invoiceSettingsSchema.parse(input({ defaultPaymentTerms: value })).defaultPaymentTerms).toBe(days);
  });

  it.each(["366", "-1", "1.5", "abc"])("rejects %j days with the terms error", (value) => {
    const parsed = invoiceSettingsSchema.safeParse(input({ defaultPaymentTerms: value }));
    expect(parsed.success).toBe(false);
    expect(parsed.error?.issues[0]).toMatchObject({ path: ["defaultPaymentTerms"], message: PAYMENT_TERMS_ERROR });
  });

  it("trims and keeps the instructions and footer, including line breaks", () => {
    const parsed = invoiceSettingsSchema.parse(
      input({ defaultPaymentInstructions: " IBAN NL00 BANK 0123 4567 89\nRef: invoice number ", footerText: " Thank you! " }),
    );
    expect(parsed.defaultPaymentInstructions).toBe("IBAN NL00 BANK 0123 4567 89\nRef: invoice number");
    expect(parsed.footerText).toBe("Thank you!");
  });

  it.each([
    ["defaultPaymentInstructions", 2000, "Payment instructions must be 2000 characters or fewer"],
    ["footerText", 500, "Footer text must be 500 characters or fewer"],
  ])("limits %s to %i characters", (field, max, message) => {
    expect(invoiceSettingsSchema.safeParse(input({ [field]: "x".repeat(max) })).success).toBe(true);
    const parsed = invoiceSettingsSchema.safeParse(input({ [field]: "x".repeat(max + 1) }));
    expect(parsed.error?.issues[0]).toMatchObject({ path: [field], message });
  });
});

describe("toInvoiceSettingsDTO", () => {
  it("maps a stored row, formatting the tax rate", () => {
    const row = {
      numberPrefix: "INV-",
      nextNumber: 7,
      defaultTaxRate: { toFixed: (digits: number) => (21).toFixed(digits) },
      defaultPaymentTermsDays: 30,
      defaultPaymentInstructions: "Pay by bank transfer",
      footerText: "Thanks",
      invoiceTemplate: "MODERN" as const,
    };
    expect(toInvoiceSettingsDTO(row)).toEqual({
      numberPrefix: "INV-",
      nextNumber: 7,
      defaultTaxRate: "21.00",
      defaultPaymentTermsDays: 30,
      defaultPaymentInstructions: "Pay by bank transfer",
      footerText: "Thanks",
      invoiceTemplate: "MODERN",
    });
  });

  it("keeps nulls for unset values", () => {
    const row = {
      numberPrefix: "INV-",
      nextNumber: 1,
      defaultTaxRate: null,
      defaultPaymentTermsDays: null,
      defaultPaymentInstructions: null,
      footerText: null,
      invoiceTemplate: "CLASSIC" as const,
    };
    expect(toInvoiceSettingsDTO(row)).toMatchObject({ defaultTaxRate: null, defaultPaymentTermsDays: null, footerText: null });
  });
});

describe("invoiceSettingsSchema template", () => {
  it.each(["CLASSIC", "MODERN", "COMPACT"])("accepts %s", (invoiceTemplate) => {
    const parsed = invoiceSettingsSchema.safeParse(input({ invoiceTemplate }));
    expect(parsed.success && parsed.data.invoiceTemplate).toBe(invoiceTemplate);
  });

  it.each(["", "FANCY", "classic"])("rejects %j with a field error", (invoiceTemplate) => {
    const parsed = invoiceSettingsSchema.safeParse(input({ invoiceTemplate }));
    expect(parsed.success).toBe(false);
    expect(parsed.error?.issues).toEqual([expect.objectContaining({ path: ["invoiceTemplate"], message: "Choose a template" })]);
  });

  it("defaults to Classic before settings are saved", () => {
    expect(DEFAULT_INVOICE_SETTINGS.invoiceTemplate).toBe("CLASSIC");
  });
});
