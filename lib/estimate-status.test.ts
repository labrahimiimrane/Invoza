import { describe, expect, it } from "vitest";
import {
  SETTABLE_ESTIMATE_STATUSES,
  deriveEstimateStatus,
  estimateConversionBlock,
  isSettableEstimateStatus,
} from "@/lib/estimate-status";

const TODAY = "2026-11-19";

describe("deriveEstimateStatus", () => {
  it("is Expired for Draft or Sent the day after expiry", () => {
    expect(deriveEstimateStatus({ status: "DRAFT", expiryDate: "2026-11-18", today: TODAY })).toBe("EXPIRED");
    expect(deriveEstimateStatus({ status: "SENT", expiryDate: "2026-11-18", today: TODAY })).toBe("EXPIRED");
  });

  it("is not Expired on the expiry date itself or before", () => {
    expect(deriveEstimateStatus({ status: "SENT", expiryDate: TODAY, today: TODAY })).toBe("SENT");
    expect(deriveEstimateStatus({ status: "DRAFT", expiryDate: "2026-12-01", today: TODAY })).toBe("DRAFT");
  });

  it("never marks Accepted or Declined as Expired", () => {
    expect(deriveEstimateStatus({ status: "ACCEPTED", expiryDate: "2026-01-01", today: TODAY })).toBe("ACCEPTED");
    expect(deriveEstimateStatus({ status: "DECLINED", expiryDate: "2026-01-01", today: TODAY })).toBe("DECLINED");
  });
});

describe("isSettableEstimateStatus", () => {
  it("accepts only the four stored statuses", () => {
    for (const status of SETTABLE_ESTIMATE_STATUSES) expect(isSettableEstimateStatus(status)).toBe(true);
    for (const value of ["EXPIRED", "PAID", "draft", "", null, 1]) expect(isSettableEstimateStatus(value)).toBe(false);
  });
});

describe("estimateConversionBlock", () => {
  const invoice = { id: "inv_1", number: "INV-0007" };

  it("allows an Accepted estimate with no linked invoice", () => {
    expect(estimateConversionBlock({ status: "ACCEPTED", invoice: null })).toBeNull();
  });

  it("blocks Draft, Sent and Declined estimates", () => {
    for (const status of ["DRAFT", "SENT", "DECLINED"] as const) {
      expect(estimateConversionBlock({ status, invoice: null })).toEqual({ reason: "NOT_ACCEPTED" });
    }
  });

  it("blocks an estimate that already has a linked invoice, whatever its status", () => {
    for (const status of SETTABLE_ESTIMATE_STATUSES) {
      expect(estimateConversionBlock({ status, invoice })).toEqual({ reason: "CONVERTED", invoice });
    }
  });
});
