"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import {
  BUSINESS_PROFILE_ID,
  PROFILE_FIELDS,
  businessProfileSchema,
  type ProfileField,
  type SaveBusinessProfileResult,
} from "@/lib/business-profile";

export async function saveBusinessProfile(
  _prevState: SaveBusinessProfileResult | null,
  formData: FormData,
): Promise<SaveBusinessProfileResult> {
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
    const data = await prisma.businessProfile.upsert({
      where: { id: BUSINESS_PROFILE_ID },
      create: { id: BUSINESS_PROFILE_ID, ...parsed.data },
      update: parsed.data,
      select: { name: true, email: true, phone: true, address: true, currency: true },
    });
    revalidatePath("/settings");
    return { success: true, data };
  } catch (error) {
    console.error("Failed to save business profile", error);
    return { success: false, error: "Couldn't save the profile. Try again.", values };
  }
}
