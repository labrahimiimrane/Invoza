"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { Prisma } from "@/app/generated/prisma/client";
import { isValidId } from "@/lib/form";
import { formatInvoiceNumber, type CreateInvoiceResult, type InvoiceFailure } from "@/lib/invoice-fields";
import { isSettableStatus, type UpdateStatusResult } from "@/lib/invoice-status";
import { estimateConversionBlock } from "@/lib/estimate-status";
import { INVALID_ERROR, parseInvoiceForm, type ParsedInvoice } from "@/lib/invoices";
import { CANCEL_LOCKED_ERROR, checkInvoiceEdit, DRAFT_LOCKED_ERROR, paymentBalance } from "@/lib/payments";
import { CLIENT_GONE_ERROR, itemRows, snapshotClient, type Tx } from "@/lib/document-rows";
import { prisma } from "@/lib/prisma";
import { requireBusiness, type BusinessScope } from "@/lib/business-session";

const NO_PROFILE_ERROR = "Add your business profile in Settings before creating invoices.";
const SAVE_ERROR = "Couldn't save the invoice. Try again.";
const GONE_ERROR = "This invoice no longer exists.";
const SOURCE_GONE_ERROR = "The estimate to convert no longer exists.";
const SOURCE_NOT_ACCEPTED_ERROR = "Only accepted estimates can be converted to invoices.";
const SOURCE_TAKEN_ERROR = "This estimate was already converted to an invoice.";

// Thrown inside the transaction to roll it back and report an expected problem.
class InvoiceInputError extends Error {
  constructor(readonly result: InvoiceFailure) {
    super(result.error);
  }
}

// The estimate being converted must be the user's own, Accepted, and not yet
// linked to an invoice. Another user's estimate is treated exactly like a missing one.
async function checkSourceEstimate(tx: Tx, scope: BusinessScope, id: string) {
  const estimate = isValidId(id)
    ? await tx.estimate.findUnique({
        where: { id, ...scope },
        select: { number: true, status: true, invoice: { select: { id: true, number: true } } },
      })
    : null;
  if (!estimate) throw new InvoiceInputError({ success: false, error: SOURCE_GONE_ERROR });
  const block = estimateConversionBlock(estimate);
  if (block?.reason === "NOT_ACCEPTED") throw new InvoiceInputError({ success: false, error: SOURCE_NOT_ACCEPTED_ERROR });
  if (block?.reason === "CONVERTED") {
    throw new InvoiceInputError({
      success: false,
      error: `Estimate ${estimate.number} was already converted to invoice ${block.invoice.number}.`,
    });
  }
}

// Another user's client is treated exactly like a deleted one.
async function clientSnapshot(tx: Tx, scope: BusinessScope, clientId: string) {
  const client = await snapshotClient(tx, scope, clientId);
  if (!client) {
    throw new InvoiceInputError({ success: false, error: INVALID_ERROR, fieldErrors: { clientId: CLIENT_GONE_ERROR } });
  }
  return client;
}

const headerData = ({
  clientId,
  currency,
  issueDate,
  dueDate,
  notes,
  paymentTermsDays,
  paymentInstructions,
  discount,
  amounts,
}: ParsedInvoice) => ({
  clientId,
  currency,
  issueDate,
  dueDate,
  notes,
  // Blank terms or instructions store null, clearing any stored value.
  paymentTermsDays,
  paymentInstructions,
  // Saving with no discount clears any stored one.
  discountType: discount?.type ?? null,
  discountValue: discount?.value ?? null,
  discountTotal: amounts.discountTotal,
  subtotal: amounts.subtotal,
  taxTotal: amounts.taxTotal,
  total: amounts.total,
});

export async function createInvoice(
  _prevState: CreateInvoiceResult | null,
  formData: FormData,
): Promise<CreateInvoiceResult> {
  const scope = await requireBusiness();
  const parsed = parseInvoiceForm(formData);
  if (!parsed.ok) return parsed.result;
  // Set only when converting an estimate; blank or absent creates an unlinked invoice.
  const rawSource = formData.get("sourceEstimateId");
  const sourceEstimateId = typeof rawSource === "string" && rawSource.trim() !== "" ? rawSource.trim() : null;

  try {
    const invoice = await prisma.$transaction(async (tx) => {
      // The currency comes from the form; a profile is still required for the "From" details.
      const profile = await tx.businessProfile.findFirst({ where: { id: scope.businessId, userId: scope.userId }, select: { id: true } });
      if (!profile) throw new InvoiceInputError({ success: false, error: NO_PROFILE_ERROR });

      const client = await clientSnapshot(tx, scope, parsed.data.clientId);
      const items = await itemRows(tx, scope, parsed.data.items, parsed.data.amounts);

      // Taking the number last means an invalid save never consumes one; the row
      // lock taken by this upsert serialises concurrent saves. A user's first
      // invoice creates their settings row with the defaults and takes number 1.
      const settings = await tx.invoiceSettings.upsert({
        where: { businessId: scope.businessId },
        create: { ...scope, nextNumber: 2 },
        update: { nextNumber: { increment: 1 } },
        select: { numberPrefix: true, nextNumber: true },
      });

      // Checked after the settings lock, which serialises this user's creates, so a
      // concurrent conversion of the same estimate sees the first one's link.
      if (sourceEstimateId) await checkSourceEstimate(tx, scope, sourceEstimateId);

      const number = formatInvoiceNumber(settings.numberPrefix, settings.nextNumber - 1);
      try {
        return await tx.invoice.create({
          data: { ...headerData(parsed.data), ...client, ...scope, number, sourceEstimateId, items: { create: items } },
          select: { id: true, number: true, clientName: true, total: true, currency: true },
        });
      } catch (error) {
        // Settings guards against reused numbers, but a clash can still happen (for
        // example a race); throwing rolls back the counter increment too.
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
          // The unique sourceEstimateId index backs the check above. Its name or
          // field list appears in the error meta (driver adapter or engine shape).
          if (sourceEstimateId && JSON.stringify(error.meta ?? {}).includes("sourceEstimateId")) {
            throw new InvoiceInputError({ success: false, error: SOURCE_TAKEN_ERROR });
          }
          throw new InvoiceInputError({
            success: false,
            error: `Invoice number ${number} is already taken. Change the next number in Settings.`,
          });
        }
        throw error;
      }
    });

    revalidatePath("/invoices");
    revalidatePath("/invoices/new");
    if (sourceEstimateId) {
      revalidatePath("/estimates");
      revalidatePath(`/estimates/${sourceEstimateId}`);
    }
    return { success: true, data: { ...invoice, total: invoice.total.toFixed(2) } };
  } catch (error) {
    if (error instanceof InvoiceInputError) return error.result;
    console.error("Failed to create invoice", error);
    return { success: false, error: SAVE_ERROR };
  }
}

export async function updateInvoice(
  id: string,
  _prevState: unknown,
  formData: FormData,
): Promise<InvoiceFailure> {
  const scope = await requireBusiness();
  const parsed = parseInvoiceForm(formData);
  if (!parsed.ok) return parsed.result;
  if (!isValidId(id)) return { success: false, error: GONE_ERROR };

  try {
    await prisma.$transaction(async (tx) => {
      // Same row lock as recordPayment and updateInvoiceStatus, taken before any
      // read, so the stored currency checked below can't change before commit.
      const locked = await tx.$queryRaw<{ id: string }[]>`
        SELECT id FROM "Invoice" WHERE id = ${id} AND "userId" = ${scope.userId} AND "businessId" = ${scope.businessId} FOR UPDATE`;
      if (locked.length === 0) throw new InvoiceInputError({ success: false, error: GONE_ERROR });

      const current = await tx.invoice.findUnique({ where: { id, ...scope }, select: { clientId: true, currency: true } });
      if (!current) throw new InvoiceInputError({ success: false, error: GONE_ERROR });

      // Keep the stored client details unless a different client was picked.
      const client =
        current.clientId === parsed.data.clientId ? {} : await clientSnapshot(tx, scope, parsed.data.clientId);
      const items = await itemRows(tx, scope, parsed.data.items, parsed.data.amounts);

      // Number and status never change here; the last save wins.
      await tx.invoice.update({
        where: { id, ...scope },
        data: { ...headerData(parsed.data), ...client, items: { deleteMany: {}, create: items } },
        select: { id: true },
      });

      // The row lock taken above is the one recordPayment also takes, so the payments
      // read here can't change before commit. A refusal rolls the edit back.
      const payments = await tx.payment.findMany({ where: { invoiceId: id, ...scope }, select: { amount: true } });
      const problem = checkInvoiceEdit({
        newTotal: parsed.data.amounts.total,
        newCurrency: parsed.data.currency,
        currentCurrency: current.currency,
        paid: paymentBalance("0", payments.map((payment) => payment.amount.toFixed(2))).paid,
        hasPayments: payments.length > 0,
      });
      if (problem) throw new InvoiceInputError({ success: false, ...problem });
    });
  } catch (error) {
    if (error instanceof InvoiceInputError) return error.result;
    console.error("Failed to update invoice", error);
    return { success: false, error: SAVE_ERROR };
  }

  revalidatePath("/invoices");
  revalidatePath(`/invoices/${id}`);
  redirect(`/invoices/${id}`);
}

export async function deleteInvoice(id: string): Promise<InvoiceFailure> {
  const scope = await requireBusiness();
  // Deleting is idempotent: a missing or already-deleted invoice counts as success.
  // Line items cascade; numbers are never reused because nextNumber only increments.
  if (isValidId(id)) {
    try {
      await prisma.invoice.deleteMany({ where: { id, ...scope } });
    } catch (error) {
      console.error("Failed to delete invoice", error);
      return { success: false, error: "Couldn't delete the invoice. Try again." };
    }
  }

  revalidatePath("/invoices");
  revalidatePath(`/invoices/${id}`);
  redirect("/invoices");
}

export async function updateInvoiceStatus(
  id: string,
  _prevState: unknown,
  formData: FormData,
): Promise<UpdateStatusResult> {
  const scope = await requireBusiness();
  // Paid, Partially Paid and Overdue are derived from payments and the due date,
  // so they are never accepted here.
  const status = formData.get("status");
  if (!isSettableStatus(status)) return { success: false, error: "Choose Draft, Unpaid or Cancelled." };
  if (!isValidId(id)) return { success: false, error: GONE_ERROR };

  try {
    const problem = await prisma.$transaction(async (tx) => {
      // Same row lock as recordPayment, so a payment can't land between the check and the update.
      const locked = await tx.$queryRaw<{ id: string }[]>`
        SELECT id FROM "Invoice" WHERE id = ${id} AND "userId" = ${scope.userId} AND "businessId" = ${scope.businessId} FOR UPDATE`;
      if (locked.length === 0) return GONE_ERROR;
      // Draft and Cancelled invoices never have payments.
      if (status !== "UNPAID" && (await tx.payment.count({ where: { invoiceId: id, ...scope } })) > 0) {
        return status === "DRAFT" ? DRAFT_LOCKED_ERROR : CANCEL_LOCKED_ERROR;
      }
      await tx.invoice.update({ where: { id, ...scope }, data: { status }, select: { id: true } });
      return null;
    });
    if (problem) return { success: false, error: problem };
  } catch (error) {
    console.error("Failed to update invoice status", error);
    return { success: false, error: "Couldn't update the status. Try again." };
  }

  revalidatePath("/invoices");
  revalidatePath(`/invoices/${id}`);
  return { success: true, status };
}
