import { describe, expect, it } from "vitest";
import { snapshotFormDiscount, snapshotFormLines } from "@/lib/line-items-form";

describe("snapshotFormLines", () => {
  it("maps stored items to form strings, blanking missing service and unit", () => {
    expect(
      snapshotFormLines([
        { serviceId: "svc_1", description: "Design", quantity: "2", unitType: "HOUR", unitPrice: "95.00", taxRate: "10.00" },
        { serviceId: null, description: "Custom", quantity: "1.5", unitType: null, unitPrice: "40.00", taxRate: "0.00" },
      ]),
    ).toEqual([
      { serviceId: "svc_1", description: "Design", quantity: "2", unitType: "HOUR", unitPrice: "95.00", taxRate: "10.00" },
      { serviceId: "", description: "Custom", quantity: "1.5", unitType: "", unitPrice: "40.00", taxRate: "0.00" },
    ]);
  });

  it("keeps order and copies only the six form fields", () => {
    const lines = snapshotFormLines([
      { serviceId: null, description: "B", quantity: "1", unitType: null, unitPrice: "1.00", taxRate: "0.00", lineTotal: "1.00" } as never,
      { serviceId: null, description: "A", quantity: "1", unitType: null, unitPrice: "1.00", taxRate: "0.00" },
    ]);
    expect(lines.map((line) => line.description)).toEqual(["B", "A"]);
    expect(Object.keys(lines[0])).toEqual(["serviceId", "description", "quantity", "unitType", "unitPrice", "taxRate"]);
  });

  it("returns no lines for no items", () => {
    expect(snapshotFormLines([])).toEqual([]);
  });
});

describe("snapshotFormDiscount", () => {
  it("copies a stored discount", () => {
    expect(snapshotFormDiscount({ discountType: "PERCENT", discountValue: "10" })).toEqual({
      discountType: "PERCENT",
      discountValue: "10",
    });
  });

  it("blanks a missing discount", () => {
    expect(snapshotFormDiscount({ discountType: null, discountValue: null })).toEqual({ discountType: "", discountValue: "" });
  });
});
