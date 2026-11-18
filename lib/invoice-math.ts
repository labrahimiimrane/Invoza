// The browser entry exposes the same Decimal without any database code, so this
// module runs unchanged on the server (stored totals) and in the invoice form (live totals).
import { Prisma } from "@/app/generated/prisma/browser";
import { isValidQuantity, type InvoiceLineInput } from "@/lib/invoice-fields";
import { DECIMAL_2DP, RATE_2DP, isRateInRange } from "@/lib/money";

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

// The browser namespace exports Decimal as a value only, so derive its instance type.
type Decimal = InstanceType<typeof Prisma.Decimal>;

const round2 = (value: Decimal) => value.toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);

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

export type InvoicePreview = {
  // Same order as the input; null amounts mean the line is incomplete.
  lines: { lineTotal: string | null; lineTax: string | null; tooLarge: boolean }[];
  subtotal: string;
  taxTotal: string;
  total: string;
  incompleteCount: number;
  totalTooLarge: boolean;
};

// Live totals for the form: lines whose amounts pass the server's rules are
// calculated with calculateInvoice; the rest are reported as incomplete.
export function previewInvoice(lines: InvoiceLineInput[]): InvoicePreview {
  const complete: { index: number; input: LineAmountsInput }[] = [];
  lines.forEach((line, index) => {
    const input = { quantity: line.quantity.trim(), unitPrice: line.unitPrice.trim(), taxRate: line.taxRate.trim() };
    const valid =
      isValidQuantity(input.quantity) &&
      DECIMAL_2DP.test(input.unitPrice) &&
      RATE_2DP.test(input.taxRate) &&
      isRateInRange(input.taxRate);
    if (valid) complete.push({ index, input });
  });

  const amounts = calculateInvoice(complete.map((entry) => entry.input));
  const result: InvoicePreview["lines"] = lines.map(() => ({ lineTotal: null, lineTax: null, tooLarge: false }));
  complete.forEach((entry, position) => {
    result[entry.index] = { ...amounts.lines[position], tooLarge: amounts.oversizedLines.includes(position) };
  });

  return {
    lines: result,
    subtotal: amounts.subtotal,
    taxTotal: amounts.taxTotal,
    total: amounts.total,
    incompleteCount: lines.length - complete.length,
    totalTooLarge: amounts.oversizedTotal,
  };
}
