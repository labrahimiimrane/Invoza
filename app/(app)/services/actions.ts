"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { isValidId, parseForm } from "@/lib/form";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth-session";
import {
  SERVICE_FIELDS,
  serviceSchema,
  type DeleteServiceResult,
  type ServiceFormResult,
} from "@/lib/services";

const GONE_ERROR = "This service no longer exists.";
const SAVE_ERROR = "Couldn't save the service. Try again.";
const INVALID_ERROR = "Please fix the highlighted fields.";

export async function createService(
  _prevState: ServiceFormResult | null,
  formData: FormData,
): Promise<ServiceFormResult> {
  const { id: userId } = await requireUser();
  const parsed = parseForm(serviceSchema, SERVICE_FIELDS, formData);
  if (!parsed.ok) return { success: false, error: INVALID_ERROR, fieldErrors: parsed.fieldErrors, values: parsed.values };

  try {
    // Validated decimal strings go straight into the Decimal columns.
    await prisma.service.create({ data: { ...parsed.data, userId }, select: { id: true } });
  } catch (error) {
    console.error("Failed to create service", error);
    return { success: false, error: SAVE_ERROR, values: parsed.values };
  }

  revalidatePath("/services");
  redirect("/services");
}

export async function updateService(
  id: string,
  _prevState: ServiceFormResult | null,
  formData: FormData,
): Promise<ServiceFormResult> {
  const { id: userId } = await requireUser();
  const parsed = parseForm(serviceSchema, SERVICE_FIELDS, formData);
  if (!parsed.ok) return { success: false, error: INVALID_ERROR, fieldErrors: parsed.fieldErrors, values: parsed.values };
  if (!isValidId(id)) return { success: false, error: GONE_ERROR, values: parsed.values };

  try {
    const { count } = await prisma.service.updateMany({ where: { id, userId }, data: parsed.data });
    if (count === 0) return { success: false, error: GONE_ERROR, values: parsed.values };
  } catch (error) {
    console.error("Failed to update service", error);
    return { success: false, error: SAVE_ERROR, values: parsed.values };
  }

  revalidatePath("/services");
  revalidatePath(`/services/${id}/edit`);
  redirect("/services");
}

export async function deleteService(id: string): Promise<DeleteServiceResult> {
  const { id: userId } = await requireUser();
  // Deleting is idempotent: a missing or already-deleted service counts as success.
  if (isValidId(id)) {
    try {
      await prisma.service.deleteMany({ where: { id, userId } });
    } catch (error) {
      console.error("Failed to delete service", error);
      return { success: false, error: "Couldn't delete the service. Try again." };
    }
  }

  revalidatePath("/services");
  redirect("/services");
}
