"use server";

import { revalidatePath } from "next/cache";
import { requireBusiness } from "@/lib/business-session";
import { isValidId } from "@/lib/form";
import type { DeletePaymentResult, RecordPaymentResult } from "@/lib/payment-fields";
import { checkNewPayment, paymentBalance, parsePaymentForm } from "@/lib/payments";
import { prisma } from "@/lib/prisma";

const GONE_ERROR = "This invoice no longer exists.";

// Thrown inside the transaction to roll it back and report an expected problem.
class PaymentInputError extends Error {
  constructor(readonly result: Extract<RecordPaymentResult, { success: false }>) {
    super(result.error);
  }
}

export async function recordPayment(
  invoiceId: string,
  _prevState: unknown,
  formData: FormData,
): Promise<RecordPaymentResult> {
  const scope = await requireBusiness();
  if (!isValidId(invoiceId)) return { success: false, error: GONE_ERROR };
  const parsed = parsePaymentForm(formData);
  if (!parsed.ok) {
    return { success: false, error: "Please fix the highlighted fields.", fieldErrors: parsed.fieldErrors, values: parsed.values };
  }
  const { amount, paymentDate, method, reference, notes } = parsed.data;

  try {
    await prisma.$transaction(async (tx) => {
      // Lock the invoice row first so concurrent payments (and invoice edits, which
      // update this row) serialise and the balance check below can't be raced.
      const locked = await tx.$queryRaw<{ id: string }[]>`
        SELECT id FROM "Invoice" WHERE id = ${invoiceId} AND "userId" = ${scope.userId} AND "businessId" = ${scope.businessId} FOR UPDATE`;
      if (locked.length === 0) throw new PaymentInputError({ success: false, error: GONE_ERROR });

      const invoice = await tx.invoice.findUniqueOrThrow({
        where: { id: invoiceId, ...scope },
        select: { status: true, total: true, currency: true, payments: { select: { amount: true } } },
      });
      const { balance } = paymentBalance(
        invoice.total.toFixed(2),
        invoice.payments.map((payment) => payment.amount.toFixed(2)),
      );
      const problem = checkNewPayment({ status: invoice.status, amount, balance, currency: invoice.currency });
      if (problem) {
        throw new PaymentInputError(
          problem.field
            ? { success: false, error: "Please fix the highlighted fields.", fieldErrors: { amount: problem.error }, values: parsed.values }
            : { success: false, error: problem.error, values: parsed.values },
        );
      }

      await tx.payment.create({
        data: { ...scope, invoiceId, amount, paymentDate: new Date(`${paymentDate}T00:00:00Z`), method, reference, notes },
        select: { id: true },
      });
    });
  } catch (error) {
    if (error instanceof PaymentInputError) return error.result;
    console.error("Failed to record payment", error);
    return { success: false, error: "Couldn't record the payment. Try again.", values: parsed.values };
  }

  revalidatePath("/invoices");
  revalidatePath(`/invoices/${invoiceId}`);
  return { success: true };
}

export async function deletePayment(invoiceId: string, paymentId: string): Promise<DeletePaymentResult> {
  const scope = await requireBusiness();
  // Idempotent: a missing, already-deleted or other user's payment counts as success.
  if (isValidId(invoiceId) && isValidId(paymentId)) {
    try {
      await prisma.payment.deleteMany({ where: { id: paymentId, invoiceId, ...scope } });
    } catch (error) {
      console.error("Failed to delete payment", error);
      return { success: false, error: "Couldn't delete the payment. Try again." };
    }
  }

  revalidatePath("/invoices");
  revalidatePath(`/invoices/${invoiceId}`);
  return { success: true };
}
