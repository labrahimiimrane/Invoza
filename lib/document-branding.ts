// Branding options for invoices and estimates (31). Pure, so the settings form
// and the invoice document (client and server) can both import it. The enum
// values match the Prisma `DocumentFont`, `LogoPosition` and `LogoSize` enums.
import { z } from "zod";
import { DEFAULT_INVOICE_TEMPLATE, type InvoiceTemplate } from "@/lib/invoice-templates";
import { optionalText } from "@/lib/validation";

export const DOCUMENT_FONT_VALUES = ["SANS", "SERIF", "MONO"] as const;
export type DocumentFont = (typeof DOCUMENT_FONT_VALUES)[number];

export const LOGO_POSITION_VALUES = ["LEFT", "CENTER", "RIGHT"] as const;
export type LogoPosition = (typeof LOGO_POSITION_VALUES)[number];

export const LOGO_SIZE_VALUES = ["SMALL", "MEDIUM", "LARGE"] as const;
export type LogoSize = (typeof LOGO_SIZE_VALUES)[number];

export const DOCUMENT_FONTS: { value: DocumentFont; label: string }[] = [
  { value: "SANS", label: "Sans" },
  { value: "SERIF", label: "Serif" },
  { value: "MONO", label: "Mono" },
];

// "" is the template's own placement (stored as null).
export const LOGO_POSITIONS: { value: LogoPosition | ""; label: string }[] = [
  { value: "", label: "Template default" },
  { value: "LEFT", label: "Left" },
  { value: "CENTER", label: "Center" },
  { value: "RIGHT", label: "Right" },
];

export const LOGO_SIZES: { value: LogoSize; label: string }[] = [
  { value: "SMALL", label: "Small" },
  { value: "MEDIUM", label: "Medium" },
  { value: "LARGE", label: "Large" },
];

export const DEFAULT_INVOICE_TITLE = "INVOICE";
export const DEFAULT_ESTIMATE_TITLE = "ESTIMATE";
export const MAX_TITLE_LENGTH = 30;
export const MIN_ACCENT_CONTRAST = 4.5;

export type DocumentBranding = {
  // Lowercase #rrggbb; null means no accent.
  accentColor: string | null;
  documentFont: DocumentFont;
  // null keeps the logo where the template places it.
  logoPosition: LogoPosition | null;
  logoSize: LogoSize;
  // null falls back to INVOICE / ESTIMATE.
  invoiceTitle: string | null;
  estimateTitle: string | null;
};

// Everything that styles a document, read from the business's settings at render time.
export type DocumentAppearance = DocumentBranding & { template: InvoiceTemplate };

export const DEFAULT_BRANDING: DocumentBranding = {
  accentColor: null,
  documentFont: "SANS",
  logoPosition: null,
  logoSize: "MEDIUM",
  invoiceTitle: null,
  estimateTitle: null,
};

export const DEFAULT_APPEARANCE: DocumentAppearance = { template: DEFAULT_INVOICE_TEMPLATE, ...DEFAULT_BRANDING };

const HEX = /^#[0-9a-fA-F]{6}$/;

// A #rrggbb color (either case). Shared with the settings form's color picker.
export const isHexColor = (value: string) => HEX.test(value);

// WCAG 2 contrast ratio of a #rrggbb color against white.
export function contrastAgainstWhite(hex: string): number {
  const channel = (offset: number) => {
    const c = parseInt(hex.slice(offset, offset + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  const luminance = 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
  return 1.05 / (luminance + 0.05);
}

const title = (label: string) =>
  optionalText(MAX_TITLE_LENGTH, label).refine((value) => value === null || !/[\r\n]/.test(value), "Use a single line");

export const BRANDING_FIELDS = [
  "accentColor",
  "documentFont",
  "logoPosition",
  "logoSize",
  "invoiceTitle",
  "estimateTitle",
] as const;
export type BrandingField = (typeof BRANDING_FIELDS)[number];

export const brandingSchema = z.object({
  accentColor: z
    .string()
    .trim()
    .refine((value) => value === "" || isHexColor(value), "Enter a color like #1f4e79")
    .refine(
      (value) => value === "" || !isHexColor(value) || contrastAgainstWhite(value) >= MIN_ACCENT_CONTRAST,
      "Choose a darker color so it stays readable on white paper",
    )
    .transform((value) => (value === "" ? null : value.toLowerCase())),
  documentFont: z.enum(DOCUMENT_FONT_VALUES, { error: "Choose a font" }),
  logoPosition: z
    .union([z.literal(""), z.enum(LOGO_POSITION_VALUES)], { error: "Choose a logo position" })
    .transform((value) => (value === "" ? null : value)),
  logoSize: z.enum(LOGO_SIZE_VALUES, { error: "Choose a logo size" }),
  invoiceTitle: title("Invoice title"),
  estimateTitle: title("Estimate title"),
});
