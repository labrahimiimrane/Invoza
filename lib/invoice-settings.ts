import { z } from "zod";
import type { Prisma } from "@/app/generated/prisma/client";
import { parsePaymentTerms } from "@/lib/invoice-fields";
import { DEFAULT_INVOICE_TEMPLATE, INVOICE_TEMPLATE_VALUES, type InvoiceTemplate } from "@/lib/invoice-templates";
import { DEFAULT_BRANDING, type BrandingField, type DocumentAppearance, type DocumentBranding } from "@/lib/document-branding";
import { RATE_2DP, isRateInRange } from "@/lib/money";
import { prisma } from "@/lib/prisma";
import { requireBusiness } from "@/lib/business-session";
import { optionalText } from "@/lib/validation";

// Shown until a user first saves settings or an invoice, which creates their row.
export const DEFAULT_INVOICE_SETTINGS: InvoiceSettingsDTO = {
  numberPrefix: "INV-",
  nextNumber: 1,
  defaultTaxRate: null,
  defaultPaymentTermsDays: null,
  defaultPaymentInstructions: null,
  footerText: null,
  invoiceTemplate: DEFAULT_INVOICE_TEMPLATE,
  ...DEFAULT_BRANDING,
};

// `defaultPaymentTerms` is the form field; it is stored as `defaultPaymentTermsDays`.
export const INVOICE_SETTINGS_FIELDS = [
  "numberPrefix",
  "nextNumber",
  "defaultTaxRate",
  "defaultPaymentTerms",
  "defaultPaymentInstructions",
  "footerText",
  "invoiceTemplate",
] as const;
export type InvoiceSettingsField = (typeof INVOICE_SETTINGS_FIELDS)[number];

export type InvoiceSettingsDTO = {
  numberPrefix: string;
  nextNumber: number;
  defaultTaxRate: string | null;
  // Pre-fill new blank invoices; null means no default.
  defaultPaymentTermsDays: number | null;
  defaultPaymentInstructions: string | null;
  footerText: string | null;
  // The layout of every invoice and estimate.
  invoiceTemplate: InvoiceTemplate;
} & DocumentBranding;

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
  // Same rule as an invoice's own payment terms.
  defaultPaymentTerms: z.string().transform((value, ctx) => {
    const terms = parsePaymentTerms(value);
    if (terms.ok) return terms.days;
    ctx.addIssue({ code: "custom", message: terms.error });
    return z.NEVER;
  }),
  // Same limit as an invoice's own payment instructions.
  defaultPaymentInstructions: optionalText(2000, "Payment instructions"),
  footerText: optionalText(500, "Footer text"),
  invoiceTemplate: z.enum(INVOICE_TEMPLATE_VALUES, { error: "Choose a template" }),
});

export const SETTINGS_SELECT = {
  numberPrefix: true,
  nextNumber: true,
  defaultTaxRate: true,
  defaultPaymentTermsDays: true,
  defaultPaymentInstructions: true,
  footerText: true,
  invoiceTemplate: true,
  accentColor: true,
  documentFont: true,
  logoPosition: true,
  logoSize: true,
  invoiceTitle: true,
  estimateTitle: true,
} as const;

export function toInvoiceSettingsDTO(row: {
  numberPrefix: string;
  nextNumber: number;
  defaultTaxRate: { toFixed(digits: number): string } | null;
  defaultPaymentTermsDays: number | null;
  defaultPaymentInstructions: string | null;
  footerText: string | null;
  invoiceTemplate: InvoiceTemplate;
} & DocumentBranding): InvoiceSettingsDTO {
  return {
    numberPrefix: row.numberPrefix,
    nextNumber: row.nextNumber,
    defaultTaxRate: row.defaultTaxRate?.toFixed(2) ?? null,
    defaultPaymentTermsDays: row.defaultPaymentTermsDays,
    defaultPaymentInstructions: row.defaultPaymentInstructions,
    footerText: row.footerText,
    invoiceTemplate: row.invoiceTemplate,
    accentColor: row.accentColor,
    documentFont: row.documentFont,
    logoPosition: row.logoPosition,
    logoSize: row.logoSize,
    invoiceTitle: row.invoiceTitle,
    estimateTitle: row.estimateTitle,
  };
}

// The template and branding that style every invoice and estimate of the business.
export function documentAppearance(settings: InvoiceSettingsDTO): DocumentAppearance {
  return {
    template: settings.invoiceTemplate,
    accentColor: settings.accentColor,
    documentFont: settings.documentFont,
    logoPosition: settings.logoPosition,
    logoSize: settings.logoSize,
    invoiceTitle: settings.invoiceTitle,
    estimateTitle: settings.estimateTitle,
  };
}

export type SaveBrandingResult =
  | { success: true; data: InvoiceSettingsDTO }
  | {
      success: false;
      error: string;
      fieldErrors?: Partial<Record<BrandingField, string>>;
      values?: Record<BrandingField, string>;
    };

export async function getInvoiceSettings(): Promise<InvoiceSettingsDTO> {
  // Pages are not protected by the (app) layout alone, so every loader checks the
  // session itself.
  const scope = await requireBusiness();
  // Rendering never writes: a business without a row sees the defaults.
  const row = await prisma.invoiceSettings.findUnique({ where: scope, select: SETTINGS_SELECT });
  return row ? toInvoiceSettingsDTO(row) : DEFAULT_INVOICE_SETTINGS;
}

// The largest n such that one of the business's invoice numbers is exactly `prefix`
// followed by digits that parse to n; 0 when there is none. Other numbering schemes are ignored.
export async function highestUsedNumber(
  businessId: string,
  prefix: string,
  db: Prisma.TransactionClient = prisma,
): Promise<number> {
  const rows = await db.invoice.findMany({ where: { businessId, number: { startsWith: prefix } }, select: { number: true } });
  let max = 0;
  for (const { number } of rows) {
    const rest = number.slice(prefix.length);
    if (number.startsWith(prefix) && /^\d+$/.test(rest)) max = Math.max(max, Number(rest));
  }
  return max;
}
