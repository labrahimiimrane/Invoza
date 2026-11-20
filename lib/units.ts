// Client-safe service and invoice-line units. Only a type import from the
// generated client, so client components can import this module.
import type { UnitType } from "@/app/generated/prisma/client";
import { formatQuantity } from "@/lib/invoice-fields";

export type { UnitType };

export const UNIT_TYPES = ["HOUR", "DAY", "PROJECT", "ITEM"] as const satisfies readonly UnitType[];

const LABELS: Record<UnitType, { option: string; one: string; many: string }> = {
  HOUR: { option: "Hour", one: "hour", many: "hours" },
  DAY: { option: "Day", one: "day", many: "days" },
  PROJECT: { option: "Project", one: "project", many: "projects" },
  ITEM: { option: "Item", one: "item", many: "items" },
};

// Select options in UNIT_TYPES order.
export const UNIT_OPTIONS = UNIT_TYPES.map((value) => ({ value, label: LABELS[value].option }));

export const isUnitType = (value: string): value is UnitType => (UNIT_TYPES as readonly string[]).includes(value);

// "hour", for prices shown "per unit" ("$150.00 / hour").
export const unitLabel = (unit: UnitType) => LABELS[unit].one;

// "1 hour", "2.5 hours"; with no unit, just the quantity ("2").
export function formatQuantityWithUnit(quantity: string, unit: UnitType | null): string {
  const formatted = formatQuantity(quantity);
  if (!unit) return formatted;
  return `${formatted} ${formatted === "1" ? LABELS[unit].one : LABELS[unit].many}`;
}
