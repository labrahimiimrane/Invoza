import { Prisma } from "@/app/generated/prisma/client";

// Decimal(12, 2) ceiling for stored line totals and invoice totals.
export const MAX_AMOUNT = new Prisma.Decimal("9999999999.99");

export type LineAmountsInput = { quantity: string; unitPrice: string; taxRate: string };
export type LineAmounts = { lineTotal: string; lineTax: string };
export type InvoiceAmounts = {
  lines: LineAmounts[];
  subtotal: string;
  taxTotal: string;
  total: string;
  // Index of every line whose total exceeds MAX_AMOUNT, and whether the invoice total does.
  oversizedLines: number[];
  oversizedTotal: boolean;
};

const round2 = (value: Prisma.Decimal) => value.toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);

// Tax is per line on the pre-tax line total, rounded per line; totals are sums.
// Inputs are validated decimal strings; nothing here touches a JS number.
export function calculateInvoice(lines: LineAmountsInput[]): InvoiceAmounts {
  let subtotal = new Prisma.Decimal(0);
  let taxTotal = new Prisma.Decimal(0);
  const oversizedLines: number[] = [];

  const amounts = lines.map((line, index) => {
    const lineTotal = round2(new Prisma.Decimal(line.quantity).times(line.unitPrice));
    const lineTax = round2(lineTotal.times(line.taxRate).dividedBy(100));
    if (lineTotal.greaterThan(MAX_AMOUNT)) oversizedLines.push(index);
    subtotal = subtotal.plus(lineTotal);
    taxTotal = taxTotal.plus(lineTax);
    return { lineTotal: lineTotal.toFixed(2), lineTax: lineTax.toFixed(2) };
  });

  const total = subtotal.plus(taxTotal);
  return {
    lines: amounts,
    subtotal: subtotal.toFixed(2),
    taxTotal: taxTotal.toFixed(2),
    total: total.toFixed(2),
    oversizedLines,
    oversizedTotal: total.greaterThan(MAX_AMOUNT),
  };
}
