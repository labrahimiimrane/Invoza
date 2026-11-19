import { describe, expect, it } from "vitest";
import { formatPercent, isRateInRange } from "@/lib/money";

describe("isRateInRange", () => {
  it("accepts rates from 0 to 100", () => {
    expect(isRateInRange("0")).toBe(true);
    expect(isRateInRange("20.5")).toBe(true);
    expect(isRateInRange("99.99")).toBe(true);
    expect(isRateInRange("100")).toBe(true);
    expect(isRateInRange("100.00")).toBe(true);
  });

  it("rejects rates above 100", () => {
    expect(isRateInRange("100.01")).toBe(false);
    expect(isRateInRange("101")).toBe(false);
    expect(isRateInRange("999")).toBe(false);
  });
});

describe("formatPercent", () => {
  it("drops trailing zeros", () => {
    expect(formatPercent("20.00")).toBe("20%");
    expect(formatPercent("5.50")).toBe("5.5%");
    expect(formatPercent("0.00")).toBe("0%");
  });

  it("drops leading zeros (F-23)", () => {
    expect(formatPercent("010")).toBe("10%");
    expect(formatPercent("007.50")).toBe("7.5%");
    expect(formatPercent("0.5")).toBe("0.5%");
    expect(formatPercent("0")).toBe("0%");
    expect(formatPercent("000")).toBe("0%");
  });
});
