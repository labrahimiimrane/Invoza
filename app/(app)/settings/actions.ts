"use server";

import { revalidatePath } from "next/cache";
import { Prisma } from "@/app/generated/prisma/client";
import { formatInvoiceNumber } from "@/lib/invoice-fields";
import {
  INVOICE_SETTINGS_FIELDS,
  SETTINGS_SELECT,
  highestUsedNumber,
  invoiceSettingsSchema,
  toInvoiceSettingsDTO,
  type SaveInvoiceSettingsResult,
} from "@/lib/invoice-settings";
import { parseForm } from "@/lib/form";
import { LOGO_ERRORS, LOGO_MAX_BYTES, logoUrl, validateLogo } from "@/lib/logo";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth-session";
import {
  PROFILE_FIELDS,
  PROFILE_SELECT,
  businessProfileSchema,
  toBusinessProfileDTO,
  type ProfileField,
  type SaveBusinessProfileResult,
} from "@/lib/business-profile";

export async function saveBusinessProfile(
  _prevState: SaveBusinessProfileResult | null,
  formData: FormData,
): Promise<SaveBusinessProfileResult> {
  const { id: userId } = await requireUser();
  const values = Object.fromEntries(
    PROFILE_FIELDS.map((field) => {
      const value = formData.get(field);
      return [field, typeof value === "string" ? value : ""];
    }),
  ) as Record<ProfileField, string>;

  const parsed = businessProfileSchema.safeParse(values);
  if (!parsed.success) {
    const fieldErrors: Partial<Record<ProfileField, string>> = {};
    for (const issue of parsed.error.issues) {
      const field = issue.path[0] as ProfileField;
      fieldErrors[field] ??= issue.message;
    }
    return { success: false, error: "Please fix the highlighted fields.", fieldErrors, values };
  }

  try {
    const row = await prisma.businessProfile.upsert({
      where: { userId },
      create: { userId, ...parsed.data },
      update: parsed.data,
      select: PROFILE_SELECT,
    });
    revalidatePath("/settings");
    return { success: true, data: toBusinessProfileDTO(row) };
  } catch (error) {
    console.error("Failed to save business profile", error);
    return { success: false, error: "Couldn't save the profile. Try again.", values };
  }
}

// Thrown inside the transaction to roll it back and report the numbering clash.
class NumberingError extends Error {}

export async function saveInvoiceSettings(
  _prevState: SaveInvoiceSettingsResult | null,
  formData: FormData,
): Promise<SaveInvoiceSettingsResult> {
  const { id: userId } = await requireUser();
  const parsed = parseForm(invoiceSettingsSchema, INVOICE_SETTINGS_FIELDS, formData);
  if (!parsed.ok) {
    return { success: false, error: "Please fix the highlighted fields.", fieldErrors: parsed.fieldErrors, values: parsed.values };
  }
  const { numberPrefix, nextNumber, defaultTaxRate, defaultPaymentTerms, defaultPaymentInstructions, footerText, invoiceTemplate } =
    parsed.data;
  const fields = {
    numberPrefix,
    nextNumber,
    defaultTaxRate,
    defaultPaymentTermsDays: defaultPaymentTerms,
    defaultPaymentInstructions,
    footerText,
    invoiceTemplate,
  };

  try {
    const row = await prisma.$transaction(async (tx) => {
      // The next number must not reuse one already issued with this prefix.
      const max = await highestUsedNumber(userId, numberPrefix, tx);
      if (nextNumber <= max) {
        throw new NumberingError(
          `Must be greater than ${max}: ${formatInvoiceNumber(numberPrefix, max)} already exists.`,
        );
      }
      return tx.invoiceSettings.upsert({
        where: { userId },
        create: { userId, ...fields },
        update: fields,
        select: SETTINGS_SELECT,
      });
    });
    revalidatePath("/settings");
    revalidatePath("/invoices/new");
    revalidatePath("/estimates/new");
    return { success: true, data: toInvoiceSettingsDTO(row) };
  } catch (error) {
    if (error instanceof NumberingError) {
      return {
        success: false,
        error: "Please fix the highlighted fields.",
        fieldErrors: { nextNumber: error.message },
        values: parsed.values,
      };
    }
    console.error("Failed to save invoice settings", error);
    return { success: false, error: "Couldn't save the invoice settings. Try again.", values: parsed.values };
  }
}

export type LogoResult = { success: true; data: { logoUrl: string | null } } | { success: false; error: string };

export async function uploadLogo(_prevState: LogoResult | null, formData: FormData): Promise<LogoResult> {
  const { id: userId } = await requireUser();
  const file = formData.get("logo");
  if (!(file instanceof File) || file.size === 0) return { success: false, error: LOGO_ERRORS.missing };
  // Check the declared size before reading the bytes into memory.
  if (file.size > LOGO_MAX_BYTES) return { success: false, error: LOGO_ERRORS.tooLarge };

  const bytes = new Uint8Array(await file.arrayBuffer());
  const checked = validateLogo(bytes);
  if (!checked.ok) return { success: false, error: checked.error };

  try {
    const { logoUpdatedAt } = await prisma.businessProfile.update({
      where: { userId },
      data: { logo: bytes, logoType: checked.type, logoUpdatedAt: new Date() },
      select: { logoUpdatedAt: true },
    });
    revalidatePath("/settings");
    return { success: true, data: { logoUrl: logoUrl(logoUpdatedAt) } };
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") {
      return { success: false, error: "Save your business profile before adding a logo" };
    }
    console.error("Failed to save logo", error);
    return { success: false, error: "Couldn't save the logo. Try again." };
  }
}

export async function removeLogo(): Promise<LogoResult> {
  const { id: userId } = await requireUser();
  try {
    // updateMany: a missing profile has no logo, so removing is a no-op.
    await prisma.businessProfile.updateMany({
      where: { userId },
      data: { logo: null, logoType: null, logoUpdatedAt: null },
    });
    revalidatePath("/settings");
    return { success: true, data: { logoUrl: null } };
  } catch (error) {
    console.error("Failed to remove logo", error);
    return { success: false, error: "Couldn't remove the logo. Try again." };
  }
}
