import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth-session";
import { optionalEmail, optionalText } from "@/lib/validation";

// The MVP has exactly one business profile; every read and write targets this row.
export const BUSINESS_PROFILE_ID = "default";

export const PROFILE_FIELDS = ["name", "email", "phone", "address", "currency"] as const;
export type ProfileField = (typeof PROFILE_FIELDS)[number];

export type BusinessProfileDTO = {
  name: string;
  email: string | null;
  phone: string | null;
  address: string | null;
  currency: string;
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
  address: optionalText(500, "Address"),
  currency: z.string().refine((value) => CURRENCY_CODES.has(value), "Choose a currency"),
});

export async function getBusinessProfile(): Promise<BusinessProfileDTO | null> {
  // Pages are not protected by the (app) layout alone, so every loader checks the
  // session itself.
  await requireUser();
  return prisma.businessProfile.findUnique({
    where: { id: BUSINESS_PROFILE_ID },
    select: { name: true, email: true, phone: true, address: true, currency: true },
  });
}
