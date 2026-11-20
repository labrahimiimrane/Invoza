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
  type SaveBrandingResult,
  type SaveInvoiceSettingsResult,
} from "@/lib/invoice-settings";
import { BRANDING_FIELDS, brandingSchema } from "@/lib/document-branding";
import { parseForm } from "@/lib/form";
import { LOGO_ERRORS, LOGO_MAX_BYTES, logoUrl, validateLogo } from "@/lib/logo";
import { prisma } from "@/lib/prisma";
import { getBusinessContext, requireBusiness, setActiveBusinessCookie } from "@/lib/business-session";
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
  // Edits the active business; before the user has one, this creates their first.
  const { user, active } = await getBusinessContext();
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
    let row;
    if (active) {
      row = await prisma.businessProfile.update({
        where: { id: active.id, userId: user.id },
        data: parsed.data,
        select: PROFILE_SELECT,
      });
    } else {
      // First save: two submits that both saw "no business" (two tabs, a retry)
      // must still yield one business. Lock the user's row so the second waits,
      // then update the business the first created instead of adding another.
      const { id, ...saved } = await prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT id FROM "user" WHERE id = ${user.id} FOR UPDATE`;
        const existing = await tx.businessProfile.findFirst({
          where: { userId: user.id },
          orderBy: [{ createdAt: "asc" }, { id: "asc" }],
          select: { id: true },
        });
        return existing
          ? tx.businessProfile.update({
              where: { id: existing.id, userId: user.id },
              data: parsed.data,
              select: { ...PROFILE_SELECT, id: true },
            })
          : tx.businessProfile.create({
              data: { userId: user.id, ...parsed.data },
              select: { ...PROFILE_SELECT, id: true },
            });
      });
      await setActiveBusinessCookie(id);
      row = saved;
    }
    // The sidebar shows the business name.
    revalidatePath("/", "layout");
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
  const scope = await requireBusiness();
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
      const max = await highestUsedNumber(scope.businessId, numberPrefix, tx);
      if (nextNumber <= max) {
        throw new NumberingError(
          `Must be greater than ${max}: ${formatInvoiceNumber(numberPrefix, max)} already exists.`,
        );
      }
      return tx.invoiceSettings.upsert({
        where: { businessId: scope.businessId },
        create: { ...scope, ...fields },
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
  const { user, active } = await getBusinessContext();
  const file = formData.get("logo");
  if (!(file instanceof File) || file.size === 0) return { success: false, error: LOGO_ERRORS.missing };
  // Check the declared size before reading the bytes into memory.
  if (file.size > LOGO_MAX_BYTES) return { success: false, error: LOGO_ERRORS.tooLarge };

  const bytes = new Uint8Array(await file.arrayBuffer());
  const checked = validateLogo(bytes);
  if (!checked.ok) return { success: false, error: checked.error };

  if (!active) return { success: false, error: "Save your business profile before adding a logo" };
  try {
    const { logoUpdatedAt } = await prisma.businessProfile.update({
      where: { id: active.id, userId: user.id },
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
  const { user, active } = await getBusinessContext();
  try {
    // updateMany: without a business there is no logo, so removing is a no-op.
    await prisma.businessProfile.updateMany({
      where: { id: active?.id ?? "", userId: user.id },
      data: { logo: null, logoType: null, logoUpdatedAt: null },
    });
    revalidatePath("/settings");
    return { success: true, data: { logoUrl: null } };
  } catch (error) {
    console.error("Failed to remove logo", error);
    return { success: false, error: "Couldn't remove the logo. Try again." };
  }
}

// Saves only the branding fields; numbering and defaults stay with saveInvoiceSettings.
export async function saveBranding(
  _prevState: SaveBrandingResult | null,
  formData: FormData,
): Promise<SaveBrandingResult> {
  const scope = await requireBusiness();
  const parsed = parseForm(brandingSchema, BRANDING_FIELDS, formData);
  if (!parsed.ok) {
    return { success: false, error: "Please fix the highlighted fields.", fieldErrors: parsed.fieldErrors, values: parsed.values };
  }

  try {
    // A business without a settings row gets one; the column defaults fill numbering.
    const row = await prisma.invoiceSettings.upsert({
      where: { businessId: scope.businessId },
      create: { ...scope, ...parsed.data },
      update: parsed.data,
      select: SETTINGS_SELECT,
    });
    revalidatePath("/settings");
    revalidatePath("/invoices/new");
    revalidatePath("/estimates/new");
    return { success: true, data: toInvoiceSettingsDTO(row) };
  } catch (error) {
    console.error("Failed to save branding", error);
    return { success: false, error: "Couldn't save the branding. Try again.", values: parsed.values };
  }
}
