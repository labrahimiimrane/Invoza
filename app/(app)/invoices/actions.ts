"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { Prisma } from "@/app/generated/prisma/client";
import { isValidId } from "@/lib/form";
import { formatInvoiceNumber, type CreateInvoiceResult, type InvoiceFailure } from "@/lib/invoice-fields";
import { isSettableStatus, type UpdateStatusResult } from "@/lib/invoice-status";
import { INVALID_ERROR, parseInvoiceForm, type ParsedInvoice } from "@/lib/invoices";
import { CANCEL_LOCKED_ERROR, checkInvoiceEdit, DRAFT_LOCKED_ERROR, paymentBalance } from "@/lib/payments";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth-session";

type Tx = Parameters<Parameters<typeof prisma.$transaction>[0]>[0];

const NO_PROFILE_ERROR = "Add your business profile in Settings before creating invoices.";
const SAVE_ERROR = "Couldn't save the invoice. Try again.";
const GONE_ERROR = "This invoice no longer exists.";

// Thrown inside the transaction to roll it back and report an expected problem.
class InvoiceInputError extends Error {
  constructor(readonly result: InvoiceFailure) {
    super(result.error);
  }
}

// Copies the client's details onto the invoice so later client edits don't change it.
// Another user's client is treated exactly like a deleted one.
async function snapshotClient(tx: Tx, userId: string, clientId: string) {
  const client = await tx.client.findUnique({
    where: { id: clientId, userId },
    select: { name: true, companyName: true, email: true, billingAddress: true },
  });
  if (!client) {
    throw new InvoiceInputError({
      success: false,
      error: INVALID_ERROR,
      fieldErrors: { clientId: "This client no longer exists. Choose another." },
    });
  }
  return {
    clientName: client.name,
    clientCompanyName: client.companyName,
    clientEmail: client.email,
    clientBillingAddress: client.billingAddress,
  };
}

// serviceId is provenance only: a service deleted meanwhile, or one the user
// doesn't own, just becomes null.
async function itemRows(tx: Tx, userId: string, { items, amounts }: ParsedInvoice) {
  const requested = [...new Set(items.flatMap((item) => (item.serviceId ? [item.serviceId] : [])))];
  const existing = new Set(
    requested.length === 0
      ? []
      : (await tx.service.findMany({ where: { id: { in: requested }, userId }, select: { id: true } })).map((s) => s.id),
  );
  return items.map((item, position) => ({
    serviceId: item.serviceId && existing.has(item.serviceId) ? item.serviceId : null,
    description: item.description,
    quantity: item.quantity,
    unitType: item.unitType,
    unitPrice: item.unitPrice,
    taxRate: item.taxRate,
    lineTotal: amounts.lines[position].lineTotal,
    discountAllocation: amounts.lines[position].discountAllocation,
    position,
  }));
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
  const { id: userId } = await requireUser();
  const parsed = parseInvoiceForm(formData);
  if (!parsed.ok) return parsed.result;

  try {
    const invoice = await prisma.$transaction(async (tx) => {
      // The currency comes from the form; a profile is still required for the "From" details.
      const profile = await tx.businessProfile.findUnique({ where: { userId }, select: { id: true } });
      if (!profile) throw new InvoiceInputError({ success: false, error: NO_PROFILE_ERROR });

      const client = await snapshotClient(tx, userId, parsed.data.clientId);
      const items = await itemRows(tx, userId, parsed.data);

      // Taking the number last means an invalid save never consumes one; the row
      // lock taken by this upsert serialises concurrent saves. A user's first
      // invoice creates their settings row with the defaults and takes number 1.
      const settings = await tx.invoiceSettings.upsert({
        where: { userId },
        create: { userId, nextNumber: 2 },
        update: { nextNumber: { increment: 1 } },
        select: { numberPrefix: true, nextNumber: true },
      });

      const number = formatInvoiceNumber(settings.numberPrefix, settings.nextNumber - 1);
      try {
        return await tx.invoice.create({
          data: { ...headerData(parsed.data), ...client, userId, number, items: { create: items } },
          select: { id: true, number: true, clientName: true, total: true, currency: true },
        });
      } catch (error) {
        // Settings guards against reused numbers, but a clash can still happen (for
        // example a race); throwing rolls back the counter increment too.
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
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
  const { id: userId } = await requireUser();
  const parsed = parseInvoiceForm(formData);
  if (!parsed.ok) return parsed.result;
  if (!isValidId(id)) return { success: false, error: GONE_ERROR };

  try {
    await prisma.$transaction(async (tx) => {
      const current = await tx.invoice.findUnique({ where: { id, userId }, select: { clientId: true, currency: true } });
      if (!current) throw new InvoiceInputError({ success: false, error: GONE_ERROR });

      // Keep the stored client details unless a different client was picked.
      const client =
        current.clientId === parsed.data.clientId ? {} : await snapshotClient(tx, userId, parsed.data.clientId);
      const items = await itemRows(tx, userId, parsed.data);

      // Number and status never change here; the last save wins.
      await tx.invoice.update({
        where: { id, userId },
        data: { ...headerData(parsed.data), ...client, items: { deleteMany: {}, create: items } },
        select: { id: true },
      });

      // The update holds the invoice row lock that recordPayment also takes, so the
      // payments read here can't change before commit. A refusal rolls the edit back.
      const payments = await tx.payment.findMany({ where: { invoiceId: id, userId }, select: { amount: true } });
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
  const { id: userId } = await requireUser();
  // Deleting is idempotent: a missing or already-deleted invoice counts as success.
  // Line items cascade; numbers are never reused because nextNumber only increments.
  if (isValidId(id)) {
    try {
      await prisma.invoice.deleteMany({ where: { id, userId } });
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
  const { id: userId } = await requireUser();
  // Paid, Partially Paid and Overdue are derived from payments and the due date,
  // so they are never accepted here.
  const status = formData.get("status");
  if (!isSettableStatus(status)) return { success: false, error: "Choose Draft, Unpaid or Cancelled." };
  if (!isValidId(id)) return { success: false, error: GONE_ERROR };

  try {
    const problem = await prisma.$transaction(async (tx) => {
      // Same row lock as recordPayment, so a payment can't land between the check and the update.
      const locked = await tx.$queryRaw<{ id: string }[]>`
        SELECT id FROM "Invoice" WHERE id = ${id} AND "userId" = ${userId} FOR UPDATE`;
      if (locked.length === 0) return GONE_ERROR;
      // Draft and Cancelled invoices never have payments.
      if (status !== "UNPAID" && (await tx.payment.count({ where: { invoiceId: id, userId } })) > 0) {
        return status === "DRAFT" ? DRAFT_LOCKED_ERROR : CANCEL_LOCKED_ERROR;
      }
      await tx.invoice.update({ where: { id, userId }, data: { status }, select: { id: true } });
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
