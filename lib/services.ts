import { cache } from "react";
import { z } from "zod";
import { DECIMAL_2DP, RATE_2DP, isRateInRange } from "@/lib/money";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth-session";
import { UNIT_TYPES, type UnitType } from "@/lib/units";
import { optionalText } from "@/lib/validation";

export const SERVICE_FIELDS = ["name", "description", "unitPrice", "unitType", "defaultTaxRate"] as const;
export type ServiceField = (typeof SERVICE_FIELDS)[number];

// Decimals cross the server/client boundary as fixed 2-decimal strings.
export type ServiceDTO = {
  id: string;
  name: string;
  description: string | null;
  unitPrice: string;
  unitType: UnitType;
  defaultTaxRate: string;
};

// Create and update redirect on success, so the action state only holds failures.
export type ServiceFormResult = {
  success: false;
  error: string;
  fieldErrors?: Partial<Record<ServiceField, string>>;
  values?: Record<ServiceField, string>;
};

export type DeleteServiceResult = { success: false; error: string };

export const serviceSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Service name is required")
    .max(120, "Service name must be 120 characters or fewer"),
  description: optionalText(500, "Description"),
  unitPrice: z
    .string()
    .trim()
    .min(1, "Unit price is required")
    .regex(DECIMAL_2DP, "Enter an amount like 150 or 150.50"),
  unitType: z.enum(UNIT_TYPES, "Choose a unit"),
  defaultTaxRate: z
    .string()
    .trim()
    .min(1, "Tax rate is required")
    .refine(
      (value) => RATE_2DP.test(value) && isRateInRange(value),
      "Enter a rate between 0 and 100, up to 2 decimals",
    ),
});

const SERVICE_SELECT = {
  id: true,
  name: true,
  description: true,
  unitPrice: true,
  unitType: true,
  defaultTaxRate: true,
} as const;

type ServiceRow = {
  id: string;
  name: string;
  description: string | null;
  unitPrice: { toFixed(digits: number): string };
  unitType: UnitType;
  defaultTaxRate: { toFixed(digits: number): string };
};

const toDTO = (row: ServiceRow): ServiceDTO => ({
  id: row.id,
  name: row.name,
  description: row.description,
  unitPrice: row.unitPrice.toFixed(2),
  unitType: row.unitType,
  defaultTaxRate: row.defaultTaxRate.toFixed(2),
});

export async function listServices(): Promise<ServiceDTO[]> {
  // Pages are not protected by the (app) layout alone, so every loader checks the
  // session itself.
  const { id: userId } = await requireUser();
  const rows = await prisma.service.findMany({ where: { userId }, orderBy: { name: "asc" }, select: SERVICE_SELECT });
  return rows.map(toDTO);
}

// cache() shares one lookup between generateMetadata and the page in a single render.
export const getService = cache(async (id: string): Promise<ServiceDTO | null> => {
  const { id: userId } = await requireUser();
  const row = await prisma.service.findUnique({ where: { id, userId }, select: SERVICE_SELECT });
  return row && toDTO(row);
});
