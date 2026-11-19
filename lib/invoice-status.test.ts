import { describe, expect, it } from "vitest";
import { deriveStatus, isSettableStatus, settableStatus } from "@/lib/invoice-status";

const TODAY = "2026-11-19";
const base = { status: "UNPAID" as const, total: "100.00", paid: "0.00", dueDate: TODAY, today: TODAY };

describe("deriveStatus", () => {
  it("keeps Draft and Cancelled, even past due and unpaid", () => {
    expect(deriveStatus({ ...base, status: "DRAFT", dueDate: "2026-01-01" })).toBe("DRAFT");
    expect(deriveStatus({ ...base, status: "CANCELLED", dueDate: "2026-01-01" })).toBe("CANCELLED");
  });

  it("is Unpaid with no payments, and not overdue on the due date itself", () => {
    expect(deriveStatus(base)).toBe("UNPAID");
  });

  it("is Overdue the day after the due date", () => {
    expect(deriveStatus({ ...base, dueDate: "2026-11-18" })).toBe("OVERDUE");
  });

  it("is Paid when payments equal the total, even past due", () => {
    expect(deriveStatus({ ...base, paid: "100.00" })).toBe("PAID");
    expect(deriveStatus({ ...base, paid: "100.00", dueDate: "2026-01-01" })).toBe("PAID");
  });

  it("is Partially paid one cent short, or Overdue once past due", () => {
    expect(deriveStatus({ ...base, paid: "99.99" })).toBe("PARTIALLY_PAID");
    expect(deriveStatus({ ...base, paid: "99.99", dueDate: "2026-11-18" })).toBe("OVERDUE");
  });

  it("treats a 0.00 total with no payments as Paid", () => {
    expect(deriveStatus({ ...base, total: "0.00" })).toBe("PAID");
  });

  it("treats legacy stored PAID and OVERDUE as Unpaid", () => {
    expect(deriveStatus({ ...base, status: "PAID" })).toBe("UNPAID");
    expect(deriveStatus({ ...base, status: "PAID", dueDate: "2026-11-18" })).toBe("OVERDUE");
    expect(deriveStatus({ ...base, status: "OVERDUE", paid: "100.00" })).toBe("PAID");
  });
});

describe("isSettableStatus", () => {
  it("accepts only Draft, Unpaid and Cancelled", () => {
    for (const value of ["DRAFT", "UNPAID", "CANCELLED"]) expect(isSettableStatus(value)).toBe(true);
    for (const value of ["PAID", "OVERDUE", "PARTIALLY_PAID", "draft", "", null, undefined, 1]) {
      expect(isSettableStatus(value)).toBe(false);
    }
  });
});

describe("settableStatus", () => {
  it("maps legacy values to Unpaid", () => {
    expect(settableStatus("PAID")).toBe("UNPAID");
    expect(settableStatus("OVERDUE")).toBe("UNPAID");
    expect(settableStatus("CANCELLED")).toBe("CANCELLED");
  });
});
