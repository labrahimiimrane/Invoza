import { describe, expect, it, vi } from "vitest";

// businessProfileSchema is pure; stub the loader's dependencies so importing never connects.
vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/lib/auth-session", () => ({ requireUser: vi.fn() }));

const { businessProfileSchema } = await import("@/lib/business-profile");

const input = (extra: { website?: string; taxId?: string }) => ({
  name: "Acme",
  email: "",
  phone: "",
  address: "",
  currency: "EUR",
  website: "",
  taxId: "",
  ...extra,
});

describe("businessProfileSchema website and taxId", () => {
  it("trims both values", () => {
    const parsed = businessProfileSchema.parse(input({ website: "  acme.example  ", taxId: " NL123456789B01 " }));
    expect(parsed).toMatchObject({ website: "acme.example", taxId: "NL123456789B01" });
  });

  it("stores empty or blank values as null", () => {
    expect(businessProfileSchema.parse(input({ website: "", taxId: "   " }))).toMatchObject({ website: null, taxId: null });
  });

  it("accepts values at the length limits", () => {
    const parsed = businessProfileSchema.safeParse(input({ website: "w".repeat(200), taxId: "t".repeat(50) }));
    expect(parsed.success).toBe(true);
  });

  it.each([
    ["website", "w".repeat(201), "Website must be 200 characters or fewer"],
    ["taxId", "t".repeat(51), "Tax ID must be 50 characters or fewer"],
  ])("rejects a too-long %s", (field, value, message) => {
    const parsed = businessProfileSchema.safeParse(input({ [field]: value }));
    expect(parsed.success).toBe(false);
    expect(parsed.error?.issues[0]).toMatchObject({ path: [field], message });
  });
});

describe("toBusinessProfileDTO", async () => {
  const { toBusinessProfileDTO } = await import("@/lib/business-profile");
  const row = {
    name: "Acme",
    email: null,
    phone: null,
    address: null,
    website: null,
    taxId: null,
    currency: "EUR",
  };

  it("has no logo URL without a logo", () => {
    expect(toBusinessProfileDTO({ ...row, logoUpdatedAt: null })).toEqual({ ...row, logoUrl: null });
  });

  it("replaces the logo timestamp with the versioned URL", () => {
    const dto = toBusinessProfileDTO({ ...row, logoUpdatedAt: new Date(1_700_000_000_000) });
    expect(dto).toEqual({ ...row, logoUrl: "/api/logo?v=1700000000000" });
    expect(dto).not.toHaveProperty("logoUpdatedAt");
  });
});
