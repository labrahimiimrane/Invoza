import { describe, expect, it } from "vitest";
import { UNIT_OPTIONS, formatQuantityWithUnit, isUnitType, unitLabel } from "@/lib/units";

describe("formatQuantityWithUnit", () => {
  it("uses the singular for exactly one", () => {
    expect(formatQuantityWithUnit("1.00", "HOUR")).toBe("1 hour");
    expect(formatQuantityWithUnit("1", "PROJECT")).toBe("1 project");
  });

  it("uses the plural otherwise, without trailing zeros", () => {
    expect(formatQuantityWithUnit("2.50", "HOUR")).toBe("2.5 hours");
    expect(formatQuantityWithUnit("0.50", "DAY")).toBe("0.5 days");
    expect(formatQuantityWithUnit("3", "ITEM")).toBe("3 items");
  });

  it("shows only the quantity with no unit", () => {
    expect(formatQuantityWithUnit("2.00", null)).toBe("2");
  });
});

describe("unit helpers", () => {
  it("recognises only the four units", () => {
    expect(["HOUR", "DAY", "PROJECT", "ITEM"].every(isUnitType)).toBe(true);
    expect(isUnitType("WEEK")).toBe(false);
    expect(isUnitType("hour")).toBe(false);
    expect(isUnitType("")).toBe(false);
  });

  it("labels options and per-unit prices", () => {
    expect(UNIT_OPTIONS.map((option) => option.label)).toEqual(["Hour", "Day", "Project", "Item"]);
    expect(unitLabel("DAY")).toBe("day");
  });
});
