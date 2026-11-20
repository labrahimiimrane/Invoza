import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getBusinessContext } from "@/lib/business-session";
import { logoUrl } from "@/lib/logo";
import { optionalEmail, optionalText } from "@/lib/validation";

export const PROFILE_FIELDS = ["name", "email", "phone", "website", "taxId", "address", "currency"] as const;
export type ProfileField = (typeof PROFILE_FIELDS)[number];

export type BusinessProfileDTO = {
  name: string;
  email: string | null;
  phone: string | null;
  address: string | null;
  website: string | null;
  taxId: string | null;
  currency: string;
  // Null without a logo; otherwise the versioned /api/logo URL.
  logoUrl: string | null;
};

export type SaveBusinessProfileResult =
  | { success: true; data: BusinessProfileDTO }
  | {
      success: false;
      error: string;
      fieldErrors?: Partial<Record<ProfileField, string>>;
      values?: Record<ProfileField, string>;
    };

const CURRENCY_CODES = new Set(Intl.supportedValuesOf("currency"));

// An exact, uppercase ISO 4217 code from the runtime's supported list.
export const isCurrencyCode = (value: string) => CURRENCY_CODES.has(value);

export function getCurrencyOptions(): { code: string; label: string }[] {
  const names = new Intl.DisplayNames(["en"], { type: "currency" });
  return [...CURRENCY_CODES].map((code) => ({
    code,
    label: `${code} - ${names.of(code) ?? code}`,
  }));
}

export const businessProfileSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Business name is required")
    .max(120, "Business name must be 120 characters or fewer"),
  email: optionalEmail("Email"),
  phone: optionalText(40, "Phone"),
  website: optionalText(200, "Website"),
  taxId: optionalText(50, "Tax ID"),
  address: optionalText(500, "Address"),
  currency: z.string().refine(isCurrencyCode, "Choose a currency"),
});

export const PROFILE_SELECT = {
  name: true,
  email: true,
  phone: true,
  address: true,
  website: true,
  taxId: true,
  currency: true,
  // Never the logo bytes: only /api/logo reads those.
  logoUpdatedAt: true,
} as const;

type ProfileRow = Omit<BusinessProfileDTO, "logoUrl"> & { logoUpdatedAt: Date | null };

export function toBusinessProfileDTO({ logoUpdatedAt, ...profile }: ProfileRow): BusinessProfileDTO {
  return { ...profile, logoUrl: logoUrl(logoUpdatedAt) };
}

export async function getBusinessProfile(): Promise<BusinessProfileDTO | null> {
  // Pages are not protected by the (app) layout alone, so every loader checks the
  // session itself.
  // The active business, or null before the user has created one (Settings then
  // offers to create it, so this never redirects).
  const { user, active } = await getBusinessContext();
  if (!active) return null;
  const row = await prisma.businessProfile.findFirst({
    where: { id: active.id, userId: user.id },
    select: PROFILE_SELECT,
  });
  return row ? toBusinessProfileDTO(row) : null;
}
