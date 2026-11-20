import { describe, expect, it, vi } from "vitest";

// pickActiveBusiness is pure; stub the loaders' dependencies so importing never connects.
vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/lib/auth-session", () => ({ requireUser: vi.fn() }));
vi.mock("next/headers", () => ({ cookies: vi.fn() }));

const { pickActiveBusiness } = await import("@/lib/business-session");

const oldest = { id: "b1", name: "First" };
const newer = { id: "b2", name: "Second" };

describe("pickActiveBusiness", () => {
  it("uses the cookie's business when it is one of the user's", () => {
    expect(pickActiveBusiness([oldest, newer], "b2")).toBe(newer);
  });

  it("falls back to the oldest business for an unknown or foreign id", () => {
    expect(pickActiveBusiness([oldest, newer], "someone-elses")).toBe(oldest);
  });

  it("falls back to the oldest business without a cookie", () => {
    expect(pickActiveBusiness([oldest, newer], undefined)).toBe(oldest);
    expect(pickActiveBusiness([oldest, newer], "")).toBe(oldest);
  });

  it("returns null when the user has no business", () => {
    expect(pickActiveBusiness([], "b1")).toBeNull();
  });
});
