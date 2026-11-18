"use server";

import { revalidatePath } from "next/cache";
import { BUSINESS_PROFILE_ID } from "@/lib/business-profile";
import type { CreateInvoiceResult } from "@/lib/invoice-fields";
import { INVALID_ERROR, parseInvoiceForm } from "@/lib/invoices";
import { prisma } from "@/lib/prisma";

const INVOICE_SETTINGS_ID = "default";
const NO_PROFILE_ERROR = "Add your business profile in Settings before creating invoices.";

// Thrown inside the transaction to roll it back and report an expected problem.
class InvoiceInputError extends Error {
  constructor(readonly result: CreateInvoiceResult & { success: false }) {
    super(result.error);
  }
}

const formatNumber = (prefix: string, value: number) => `${prefix}${String(value).padStart(4, "0")}`;

export async function createInvoice(
  _prevState: CreateInvoiceResult | null,
  formData: FormData,
): Promise<CreateInvoiceResult> {
  const parsed = parseInvoiceForm(formData);
  if (!parsed.ok) return parsed.result;
  const { clientId, issueDate, dueDate, notes, items, amounts } = parsed.data;

  try {
    const invoice = await prisma.$transaction(async (tx) => {
      const profile = await tx.businessProfile.findUnique({
        where: { id: BUSINESS_PROFILE_ID },
        select: { currency: true },
      });
      if (!profile) throw new InvoiceInputError({ success: false, error: NO_PROFILE_ERROR });

      const client = await tx.client.findUnique({
        where: { id: clientId },
        select: { name: true, companyName: true, email: true, billingAddress: true },
      });
      if (!client) {
        throw new InvoiceInputError({
          success: false,
          error: INVALID_ERROR,
          fieldErrors: { clientId: "This client no longer exists. Choose another." },
        });
      }

      // serviceId is provenance only: a service deleted meanwhile just becomes null.
      const requested = [...new Set(items.flatMap((item) => (item.serviceId ? [item.serviceId] : [])))];
      const existing = new Set(
        requested.length === 0
          ? []
          : (await tx.service.findMany({ where: { id: { in: requested } }, select: { id: true } })).map((s) => s.id),
      );

      // Taking the number last means an invalid save never consumes one; the row
      // lock taken by this UPDATE serialises concurrent saves.
      const settings = await tx.invoiceSettings.update({
        where: { id: INVOICE_SETTINGS_ID },
        data: { nextNumber: { increment: 1 } },
        select: { numberPrefix: true, nextNumber: true },
      });

      return tx.invoice.create({
        data: {
          number: formatNumber(settings.numberPrefix, settings.nextNumber - 1),
          clientId,
          clientName: client.name,
          clientCompanyName: client.companyName,
          clientEmail: client.email,
          clientBillingAddress: client.billingAddress,
          issueDate,
          dueDate,
          currency: profile.currency,
          notes,
          subtotal: amounts.subtotal,
          taxTotal: amounts.taxTotal,
          total: amounts.total,
          items: {
            create: items.map((item, position) => ({
              serviceId: item.serviceId && existing.has(item.serviceId) ? item.serviceId : null,
              description: item.description,
              quantity: item.quantity,
              unitPrice: item.unitPrice,
              taxRate: item.taxRate,
              lineTotal: amounts.lines[position].lineTotal,
              position,
            })),
          },
        },
        select: { id: true, number: true, clientName: true, total: true, currency: true },
      });
    });

    revalidatePath("/invoices/new");
    return { success: true, data: { ...invoice, total: invoice.total.toFixed(2) } };
  } catch (error) {
    if (error instanceof InvoiceInputError) return error.result;
    console.error("Failed to create invoice", error);
    return { success: false, error: "Couldn't save the invoice. Try again." };
  }
}
