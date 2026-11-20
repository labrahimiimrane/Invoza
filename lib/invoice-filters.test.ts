import { describe, expect, it, vi } from "vitest";

// isCurrencyCode lives beside the profile loaders; stub their dependencies so
// importing it never connects.
vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/lib/auth-session", () => ({ requireUser: vi.fn(), getCurrentUser: vi.fn() }));

const { MAX_SEARCH_LENGTH, RANGE_ERROR, filterByStatus, hasActiveFilters, invoiceWhere, parseDateRange, parseInvoiceFilters } =
  await import("@/lib/invoice-filters");

describe("parseInvoiceFilters", () => {
  it("returns no filters for empty params", () => {
    const filters = parseInvoiceFilters({});
    expect(filters).toEqual({});
    expect(hasActiveFilters(filters)).toBe(false);
  });

  it("reads every valid filter", () => {
    expect(
      parseInvoiceFilters({
        q: "  inv-001 ",
        client: "client_1",
        currency: "EUR",
        status: "OVERDUE",
        from: "2026-01-01",
        to: "2026-01-31",
      }),
    ).toEqual({
      q: "inv-001",
      clientId: "client_1",
      currency: "EUR",
      status: "OVERDUE",
      from: "2026-01-01",
      to: "2026-01-31",
      fromInput: "2026-01-01",
      toInput: "2026-01-31",
    });
  });

  it("uses the first value of a repeated param", () => {
    expect(parseInvoiceFilters({ status: ["PAID", "DRAFT"] }).status).toBe("PAID");
  });

  it("drops invalid values", () => {
    const filters = parseInvoiceFilters({
      q: "   ",
      client: "x".repeat(65),
      currency: "XYZ",
      status: "paid",
      from: "2026-02-30",
      to: "yesterday",
    });
    expect(filters).toEqual({});
  });

  it("ignores inherited object keys as statuses", () => {
    expect(parseInvoiceFilters({ status: "toString" }).status).toBeUndefined();
  });

  it("caps the search text", () => {
    expect(parseInvoiceFilters({ q: "a".repeat(150) }).q).toHaveLength(MAX_SEARCH_LENGTH);
  });

  it("reports a reversed range and applies neither bound", () => {
    const filters = parseInvoiceFilters({ from: "2026-03-01", to: "2026-02-01" });
    expect(filters.rangeError).toBe(RANGE_ERROR);
    expect(filters.from).toBeUndefined();
    expect(filters.to).toBeUndefined();
    expect(filters.fromInput).toBe("2026-03-01");
    expect(filters.toInput).toBe("2026-02-01");
    expect(hasActiveFilters(filters)).toBe(true);
  });

  it("accepts a single-day and a one-sided range", () => {
    expect(parseInvoiceFilters({ from: "2026-03-01", to: "2026-03-01" })).toMatchObject({
      from: "2026-03-01",
      to: "2026-03-01",
    });
    const onlyTo = parseInvoiceFilters({ to: "2026-03-01" });
    expect(onlyTo.from).toBeUndefined();
    expect(onlyTo.to).toBe("2026-03-01");
  });
});

const SCOPE = { userId: "user_1", businessId: "biz_1" };

describe("invoiceWhere", () => {
  it("is just the owner and business with no filters", () => {
    expect(invoiceWhere(SCOPE)).toEqual({ userId: "user_1", businessId: "biz_1" });
  });

  it("combines the owner and business with each filter", () => {
    expect(
      invoiceWhere(SCOPE, {
        q: "acme",
        clientId: "client_1",
        currency: "USD",
        from: "2026-01-01",
        to: "2026-01-31",
      }),
    ).toEqual({
      userId: "user_1",
      businessId: "biz_1",
      OR: [
        { number: { contains: "acme", mode: "insensitive" } },
        { clientName: { contains: "acme", mode: "insensitive" } },
        { clientCompanyName: { contains: "acme", mode: "insensitive" } },
      ],
      clientId: "client_1",
      currency: "USD",
      issueDate: { gte: new Date("2026-01-01T00:00:00Z"), lte: new Date("2026-01-31T00:00:00Z") },
    });
  });

  it("searches %, _ and backslash literally", () => {
    expect(invoiceWhere(SCOPE, { q: "50%_a\\b" }).OR).toContainEqual({
      number: { contains: "50\\%\\_a\\\\b", mode: "insensitive" },
    });
  });

  it("applies a one-sided range", () => {
    expect(invoiceWhere(SCOPE, { from: "2026-01-01" }).issueDate).toEqual({ gte: new Date("2026-01-01T00:00:00Z") });
  });
});

describe("filterByStatus", () => {
  const TODAY = "2026-11-19";
  const invoice = (id: string, overrides: Partial<{ status: "DRAFT" | "UNPAID" | "CANCELLED"; paid: string; dueDate: string }>) => ({
    id,
    status: "UNPAID" as "DRAFT" | "UNPAID" | "CANCELLED",
    total: "100.00",
    paid: "0.00",
    dueDate: TODAY,
    ...overrides,
  });
  const items = [
    invoice("draft", { status: "DRAFT", dueDate: "2026-01-01" }),
    invoice("cancelled", { status: "CANCELLED", dueDate: "2026-01-01" }),
    invoice("unpaid", {}),
    invoice("partial", { paid: "40.00" }),
    invoice("paid", { paid: "100.00", dueDate: "2026-01-01" }),
    invoice("overdue", { paid: "40.00", dueDate: "2026-11-18" }),
  ];
  const ids = (status: Parameters<typeof filterByStatus>[1]) => filterByStatus(items, status, TODAY).map((item) => item.id);

  it("keeps everything without a status", () => {
    expect(ids(undefined)).toHaveLength(items.length);
  });

  it("matches the derived status exactly", () => {
    expect(ids("DRAFT")).toEqual(["draft"]);
    expect(ids("CANCELLED")).toEqual(["cancelled"]);
    expect(ids("UNPAID")).toEqual(["unpaid"]);
    expect(ids("PARTIALLY_PAID")).toEqual(["partial"]);
    expect(ids("PAID")).toEqual(["paid"]);
    expect(ids("OVERDUE")).toEqual(["overdue"]);
  });
});

describe("parseDateRange", () => {
  it("returns nothing for empty params", () => {
    expect(parseDateRange({})).toEqual({});
  });

  it("applies a valid range", () => {
    expect(parseDateRange({ from: "2026-01-01", to: "2026-01-31" })).toEqual({
      from: "2026-01-01",
      to: "2026-01-31",
      fromInput: "2026-01-01",
      toInput: "2026-01-31",
    });
  });

  it("applies a one-sided range", () => {
    expect(parseDateRange({ to: " 2026-03-01 " })).toEqual({ to: "2026-03-01", toInput: "2026-03-01" });
  });

  it("drops invalid dates", () => {
    expect(parseDateRange({ from: "2026-02-30", to: "soon" })).toEqual({});
  });

  it("keeps a reversed range for redisplay but applies neither bound", () => {
    expect(parseDateRange({ from: "2026-02-01", to: "2026-01-01" })).toEqual({
      fromInput: "2026-02-01",
      toInput: "2026-01-01",
      rangeError: RANGE_ERROR,
    });
  });

  it("uses the first value of a repeated param", () => {
    expect(parseDateRange({ from: ["2026-01-05", "2026-01-09"] })).toEqual({
      from: "2026-01-05",
      fromInput: "2026-01-05",
    });
  });
});
