import { describe, expect, it, vi } from "vitest";

// serviceSchema is pure; stub the loaders' dependencies so importing never connects.
vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/lib/auth-session", () => ({ requireUser: vi.fn() }));

const { serviceSchema } = await import("@/lib/services");

const input = (unitType: unknown) => ({ name: "Design", description: "", unitPrice: "150", unitType, defaultTaxRate: "0" });

describe("serviceSchema unitType", () => {
  it.each(["HOUR", "DAY", "PROJECT", "ITEM"])("accepts %s", (unit) => {
    expect(serviceSchema.safeParse(input(unit)).data?.unitType).toBe(unit);
  });

  it.each(["WEEK", "hour", ""])("rejects %j with a field message", (unit) => {
    const parsed = serviceSchema.safeParse(input(unit));
    expect(parsed.success).toBe(false);
    expect(parsed.error?.issues[0]).toMatchObject({ path: ["unitType"], message: "Choose a unit" });
  });
});
