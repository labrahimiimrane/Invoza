"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { Prisma } from "@/app/generated/prisma/client";
import { requireBusiness, type BusinessScope } from "@/lib/business-session";
import { CLIENT_GONE_ERROR, itemRows, snapshotClient, type Tx } from "@/lib/document-rows";
import { formatEstimateNumber, type EstimateFailure } from "@/lib/estimate-fields";
import { isSettableEstimateStatus, type UpdateEstimateStatusResult } from "@/lib/estimate-status";
import { parseEstimateForm, type ParsedEstimate } from "@/lib/estimates";
import { isValidId } from "@/lib/form";
import { INVALID_ERROR } from "@/lib/line-items-form";
import { prisma } from "@/lib/prisma";

const NO_PROFILE_ERROR = "Add your business profile in Settings before creating estimates.";
const SAVE_ERROR = "Couldn't save the estimate. Try again.";
const GONE_ERROR = "This estimate no longer exists.";

// Thrown inside the transaction to roll it back and report an expected problem.
class EstimateInputError extends Error {
  constructor(readonly result: EstimateFailure) {
    super(result.error);
  }
}

// Another user's client is treated exactly like a deleted one.
async function clientSnapshot(tx: Tx, scope: BusinessScope, clientId: string) {
  const client = await snapshotClient(tx, scope, clientId);
  if (!client) {
    throw new EstimateInputError({ success: false, error: INVALID_ERROR, fieldErrors: { clientId: CLIENT_GONE_ERROR } });
  }
  return client;
}

const headerData = ({ clientId, currency, issueDate, expiryDate, notes, discount, amounts }: ParsedEstimate) => ({
  clientId,
  currency,
  issueDate,
  expiryDate,
  notes,
  // Saving with no discount clears any stored one.
  discountType: discount?.type ?? null,
  discountValue: discount?.value ?? null,
  discountTotal: amounts.discountTotal,
  subtotal: amounts.subtotal,
  taxTotal: amounts.taxTotal,
  total: amounts.total,
});

export async function createEstimate(_prevState: EstimateFailure | null, formData: FormData): Promise<EstimateFailure> {
  const scope = await requireBusiness();
  const parsed = parseEstimateForm(formData);
  if (!parsed.ok) return parsed.result;

  let id: string;
  try {
    id = await prisma.$transaction(async (tx) => {
      // A profile is required for the "From" details.
      const profile = await tx.businessProfile.findFirst({ where: { id: scope.businessId, userId: scope.userId }, select: { id: true } });
      if (!profile) throw new EstimateInputError({ success: false, error: NO_PROFILE_ERROR });

      const client = await clientSnapshot(tx, scope, parsed.data.clientId);
      const items = await itemRows(tx, scope, parsed.data.items, parsed.data.amounts);

      // Taking the number last means an invalid save never consumes one; the row
      // lock taken by this upsert serialises concurrent saves. The counter only
      // increments, so numbers are never reused, even after a delete.
      const settings = await tx.invoiceSettings.upsert({
        where: { businessId: scope.businessId },
        create: { ...scope, nextEstimateNumber: 2 },
        update: { nextEstimateNumber: { increment: 1 } },
        select: { nextEstimateNumber: true },
      });

      const number = formatEstimateNumber(settings.nextEstimateNumber - 1);
      try {
        const estimate = await tx.estimate.create({
          data: { ...headerData(parsed.data), ...client, ...scope, number, items: { create: items } },
          select: { id: true },
        });
        return estimate.id;
      } catch (error) {
        // Throwing rolls back the counter increment too.
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
          throw new EstimateInputError({ success: false, error: `Estimate number ${number} is already taken. Try again.` });
        }
        throw error;
      }
    });
  } catch (error) {
    if (error instanceof EstimateInputError) return error.result;
    console.error("Failed to create estimate", error);
    return { success: false, error: SAVE_ERROR };
  }

  revalidatePath("/estimates");
  redirect(`/estimates/${id}`);
}

export async function updateEstimate(id: string, _prevState: unknown, formData: FormData): Promise<EstimateFailure> {
  const scope = await requireBusiness();
  const parsed = parseEstimateForm(formData);
  if (!parsed.ok) return parsed.result;
  if (!isValidId(id)) return { success: false, error: GONE_ERROR };

  try {
    await prisma.$transaction(async (tx) => {
      const current = await tx.estimate.findUnique({ where: { id, ...scope }, select: { clientId: true } });
      if (!current) throw new EstimateInputError({ success: false, error: GONE_ERROR });

      // Keep the stored client details unless a different client was picked.
      const client =
        current.clientId === parsed.data.clientId ? {} : await clientSnapshot(tx, scope, parsed.data.clientId);
      const items = await itemRows(tx, scope, parsed.data.items, parsed.data.amounts);

      // Number and status never change here; the last save wins.
      await tx.estimate.update({
        where: { id, ...scope },
        data: { ...headerData(parsed.data), ...client, items: { deleteMany: {}, create: items } },
        select: { id: true },
      });
    });
  } catch (error) {
    if (error instanceof EstimateInputError) return error.result;
    // The estimate was deleted between the read and the update.
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") {
      return { success: false, error: GONE_ERROR };
    }
    console.error("Failed to update estimate", error);
    return { success: false, error: SAVE_ERROR };
  }

  revalidatePath("/estimates");
  revalidatePath(`/estimates/${id}`);
  redirect(`/estimates/${id}`);
}

export async function deleteEstimate(id: string): Promise<EstimateFailure> {
  const scope = await requireBusiness();
  // Deleting is idempotent: a missing or already-deleted estimate counts as success.
  // Line items cascade; numbers are never reused because the counter only increments.
  if (isValidId(id)) {
    try {
      await prisma.estimate.deleteMany({ where: { id, ...scope } });
    } catch (error) {
      console.error("Failed to delete estimate", error);
      return { success: false, error: "Couldn't delete the estimate. Try again." };
    }
  }

  revalidatePath("/estimates");
  revalidatePath(`/estimates/${id}`);
  redirect("/estimates");
}

export async function updateEstimateStatus(
  id: string,
  _prevState: unknown,
  formData: FormData,
): Promise<UpdateEstimateStatusResult> {
  const scope = await requireBusiness();
  // Expired is derived from the expiry date, so it is never accepted here.
  const status = formData.get("status");
  if (!isSettableEstimateStatus(status)) return { success: false, error: "Choose Draft, Sent, Accepted or Declined." };
  if (!isValidId(id)) return { success: false, error: GONE_ERROR };

  try {
    const { count } = await prisma.estimate.updateMany({ where: { id, ...scope }, data: { status } });
    if (count === 0) return { success: false, error: GONE_ERROR };
  } catch (error) {
    console.error("Failed to update estimate status", error);
    return { success: false, error: "Couldn't update the status. Try again." };
  }

  revalidatePath("/estimates");
  revalidatePath(`/estimates/${id}`);
  return { success: true, status };
}
