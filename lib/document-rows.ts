// Row builders shared by the invoice and estimate Server Actions (a "use server"
// file can only export actions). Both run inside the caller's transaction and
// scope every read by the session user's id.
import type { InvoiceAmounts } from "@/lib/invoice-math";
import type { ParsedLine } from "@/lib/line-items-form";
import { prisma } from "@/lib/prisma";
import type { BusinessScope } from "@/lib/business-session";

export type Tx = Parameters<Parameters<typeof prisma.$transaction>[0]>[0];

// Locks the invoice row for the rest of the transaction, scoped to the session
// user's business. Raw SQL can't spread `scope`, so both ownership columns live
// here once. False when no such invoice exists (deleted, or not theirs).
export async function lockInvoice(tx: Tx, scope: BusinessScope, id: string): Promise<boolean> {
  const rows = await tx.$queryRaw<{ id: string }[]>`
    SELECT id FROM "Invoice" WHERE id = ${id} AND "userId" = ${scope.userId} AND "businessId" = ${scope.businessId} FOR UPDATE`;
  return rows.length > 0;
}

export const CLIENT_GONE_ERROR = "This client no longer exists. Choose another.";

// Copies the client's details so later client edits don't change the document.
// Another business's client is treated exactly like a deleted one: null.
export async function snapshotClient(tx: Tx, scope: BusinessScope, clientId: string) {
  const client = await tx.client.findUnique({
    where: { id: clientId, ...scope },
    select: { name: true, companyName: true, email: true, billingAddress: true },
  });
  if (!client) return null;
  return {
    clientName: client.name,
    clientCompanyName: client.companyName,
    clientEmail: client.email,
    clientBillingAddress: client.billingAddress,
  };
}

// serviceId is provenance only: a service deleted meanwhile, or one the user
// doesn't own in this business, just becomes null.
export async function itemRows(tx: Tx, scope: BusinessScope, items: ParsedLine[], amounts: InvoiceAmounts) {
  const requested = [...new Set(items.flatMap((item) => (item.serviceId ? [item.serviceId] : [])))];
  const existing = new Set(
    requested.length === 0
      ? []
      : (await tx.service.findMany({ where: { id: { in: requested }, ...scope }, select: { id: true } })).map((s) => s.id),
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
