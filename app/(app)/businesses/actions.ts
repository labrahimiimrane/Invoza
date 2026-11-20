"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth-session";
import { PROFILE_FIELDS, businessProfileSchema, type SaveBusinessProfileResult } from "@/lib/business-profile";
import { setActiveBusinessCookie } from "@/lib/business-session";
import { isValidId, parseForm } from "@/lib/form";
import { prisma } from "@/lib/prisma";

// Creates another business for the signed-in user and makes it active. It starts
// empty, with default invoice settings created on first use, so its numbering is
// independent of the user's other businesses.
export async function createBusiness(
  _prevState: SaveBusinessProfileResult | null,
  formData: FormData,
): Promise<SaveBusinessProfileResult> {
  const { id: userId } = await requireUser();
  const parsed = parseForm(businessProfileSchema, PROFILE_FIELDS, formData);
  if (!parsed.ok) {
    return { success: false, error: "Please fix the highlighted fields.", fieldErrors: parsed.fieldErrors, values: parsed.values };
  }

  let id: string;
  try {
    ({ id } = await prisma.businessProfile.create({ data: { userId, ...parsed.data }, select: { id: true } }));
  } catch (error) {
    console.error("Failed to create business", error);
    return { success: false, error: "Couldn't create the business. Try again.", values: parsed.values };
  }
  await setActiveBusinessCookie(id);
  revalidatePath("/", "layout");
  redirect("/settings");
}

// Makes one of the user's own businesses active. The id is a bound argument, so
// it is checked like any browser input: an unknown or foreign id changes nothing.
// Always lands on the dashboard, never on a record of the previous business.
export async function switchBusiness(businessId: string): Promise<void> {
  const { id: userId } = await requireUser();
  const owned =
    isValidId(businessId) &&
    (await prisma.businessProfile.findFirst({ where: { id: businessId, userId }, select: { id: true } })) !== null;
  if (owned) {
    await setActiveBusinessCookie(businessId);
    revalidatePath("/", "layout");
  }
  redirect("/");
}
