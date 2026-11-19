import { z } from "zod";
import type { Prisma } from "@/app/generated/prisma/client";
import { formatQuantity } from "@/lib/invoice-fields";
import { RATE_2DP, isRateInRange } from "@/lib/money";
import { prisma } from "@/lib/prisma";

// The MVP has exactly one invoice settings row; the invoices migration inserts it.
export const INVOICE_SETTINGS_ID = "default";

export const INVOICE_SETTINGS_FIELDS = ["numberPrefix", "nextNumber", "defaultTaxRate"] as const;
export type InvoiceSettingsField = (typeof INVOICE_SETTINGS_FIELDS)[number];

export type InvoiceSettingsDTO = { numberPrefix: string; nextNumber: number; defaultTaxRate: string | null };

export type SaveInvoiceSettingsResult =
  | { success: true; data: InvoiceSettingsDTO }
  | {
      success: false;
      error: string;
      fieldErrors?: Partial<Record<InvoiceSettingsField, string>>;
      values?: Record<InvoiceSettingsField, string>;
    };

export const MAX_NEXT_NUMBER = 99_999_999;

export const invoiceSettingsSchema = z.object({
  numberPrefix: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9\-_/.#]{1,10}$/, "Use 1–10 letters, digits or - _ / . #"),
  nextNumber: z
    .string()
    .trim()
    .refine(
      (value) => /^\d{1,8}$/.test(value) && Number(value) >= 1 && Number(value) <= MAX_NEXT_NUMBER,
      "Enter a whole number from 1 to 99,999,999",
    )
    .transform(Number),
  defaultTaxRate: z
    .string()
    .trim()
    .refine(
      (value) => value === "" || (RATE_2DP.test(value) && isRateInRange(value)),
      "Enter a rate between 0 and 100, up to 2 decimals",
    )
    .transform((value) => (value === "" ? null : value)),
});

// "20.00" -> "20", null stays null: the form shows the rate the way it was typed.
const rateForForm = (rate: { toFixed(digits: number): string } | null) => (rate ? formatQuantity(rate.toFixed(2)) : null);

export const SETTINGS_SELECT = { numberPrefix: true, nextNumber: true, defaultTaxRate: true } as const;

export function toInvoiceSettingsDTO(row: {
  numberPrefix: string;
  nextNumber: number;
  defaultTaxRate: { toFixed(digits: number): string } | null;
}): InvoiceSettingsDTO {
  return { numberPrefix: row.numberPrefix, nextNumber: row.nextNumber, defaultTaxRate: rateForForm(row.defaultTaxRate) };
}

export async function getInvoiceSettings(): Promise<InvoiceSettingsDTO> {
  const row = await prisma.invoiceSettings.findUniqueOrThrow({ where: { id: INVOICE_SETTINGS_ID }, select: SETTINGS_SELECT });
  return toInvoiceSettingsDTO(row);
}

// The largest n such that some invoice number is exactly `prefix` followed by
// digits that parse to n; 0 when there is none. Other numbering schemes are ignored.
export async function highestUsedNumber(prefix: string, db: Prisma.TransactionClient = prisma): Promise<number> {
  const rows = await db.invoice.findMany({ where: { number: { startsWith: prefix } }, select: { number: true } });
  let max = 0;
  for (const { number } of rows) {
    const rest = number.slice(prefix.length);
    if (number.startsWith(prefix) && /^\d+$/.test(rest)) max = Math.max(max, Number(rest));
  }
  return max;
}
