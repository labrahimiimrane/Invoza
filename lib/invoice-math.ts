// The browser entry exposes the same Decimal without any database code, so this
// module runs unchanged on the server (stored totals) and in the invoice form (live totals).
import { Prisma } from "@/app/generated/prisma/browser";
import { isValidQuantity, type InvoiceLineInput } from "@/lib/invoice-fields";
import { DECIMAL_2DP, RATE_2DP, isRateInRange } from "@/lib/money";

// Decimal(12, 2) ceiling for stored line totals and invoice totals.
export const MAX_AMOUNT = new Prisma.Decimal("9999999999.99");

export type DiscountType = "FIXED" | "PERCENT";
// value: an amount in the invoice currency (FIXED) or a percentage (PERCENT),
// already validated by parseDiscount.
export type DiscountInput = { type: DiscountType; value: string };

export const DISCOUNT_AMOUNT_ERROR = "Enter an amount like 10 or 10.50";
export const DISCOUNT_PERCENT_ERROR = "Enter a percentage between 0.01 and 100, up to 2 decimals";
export const DISCOUNT_TYPE_ERROR = "Choose None, Fixed amount or Percentage";
export const DISCOUNT_TOO_LARGE_ERROR = "Discount can't be more than the subtotal";

export type LineAmountsInput = { quantity: string; unitPrice: string; taxRate: string };
export type LineAmounts = { lineTotal: string; discountAllocation: string; lineTax: string };
export type InvoiceAmounts = {
  lines: LineAmounts[];
  subtotal: string;
  discountTotal: string;
  taxTotal: string;
  total: string;
  // Index of every line whose total exceeds MAX_AMOUNT, and whether the invoice
  // subtotal or total does (a discount can leave the total small while the
  // stored subtotal still overflows its column).
  oversizedLines: number[];
  oversizedTotal: boolean;
  // A FIXED discount above the subtotal; it is then not applied (discountTotal is 0).
  discountTooLarge: boolean;
};

// The browser namespace exports Decimal as a value only, so derive its instance type.
type Decimal = InstanceType<typeof Prisma.Decimal>;

const ZERO = new Prisma.Decimal(0);
const CENT = new Prisma.Decimal("0.01");
const round2 = (value: Decimal) => value.toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);

// Checks the discount fields' format only; whether a FIXED amount fits the
// subtotal is decided by calculateInvoice (discountTooLarge).
export function parseDiscount(
  type: string,
  value: string,
): { ok: true; discount: DiscountInput | null } | { ok: false; error: string } {
  const trimmed = value.trim();
  const positive = /[1-9]/.test(trimmed);
  if (type === "") return { ok: true, discount: null };
  if (type === "FIXED") {
    return DECIMAL_2DP.test(trimmed) && positive
      ? { ok: true, discount: { type, value: trimmed } }
      : { ok: false, error: DISCOUNT_AMOUNT_ERROR };
  }
  if (type === "PERCENT") {
    return RATE_2DP.test(trimmed) && isRateInRange(trimmed) && positive
      ? { ok: true, discount: { type, value: trimmed } }
      : { ok: false, error: DISCOUNT_PERCENT_ERROR };
  }
  return { ok: false, error: DISCOUNT_TYPE_ERROR };
}

// Splits `discount` across lines in proportion to their totals. Each share is
// first rounded down to the cent; the leftover cents then go one at a time to
// the largest lines (ties in line order), skipping any line whose share already
// equals its total. Shares are never above their line total and sum to `discount`.
function allocateDiscount(discount: Decimal, lineTotals: Decimal[], subtotal: Decimal): Decimal[] {
  if (discount.isZero() || subtotal.isZero()) return lineTotals.map(() => ZERO);

  // F-19: Decimal divides to 20 significant digits, which can round a share up
  // past a cent boundary before it is floored. Whole cents as BigInt make the
  // floor exact: floor(D x line / subtotal) in cents, then back to Decimal.
  const cents = (value: Decimal) => BigInt(value.times(100).toFixed(0));
  const discountCents = cents(discount);
  const subtotalCents = cents(subtotal);
  const shares = lineTotals.map(
    (lineTotal) =>
      new Prisma.Decimal(((discountCents * cents(lineTotal)) / subtotalCents).toString()).dividedBy(100),
  );
  let leftover = discount.minus(shares.reduce((sum, share) => sum.plus(share), ZERO));
  const order = lineTotals
    .map((lineTotal, index) => ({ lineTotal, index }))
    .sort((a, b) => b.lineTotal.comparedTo(a.lineTotal) || a.index - b.index)
    .map((entry) => entry.index);

  while (leftover.greaterThan(0)) {
    let given = false;
    for (const index of order) {
      if (leftover.isZero()) break;
      if (shares[index].lessThan(lineTotals[index])) {
        shares[index] = shares[index].plus(CENT);
        leftover = leftover.minus(CENT);
        given = true;
      }
    }
    // Unreachable while discount <= subtotal; guards against an endless loop.
    if (!given) break;
  }
  return shares;
}

// Tax is per line on the line total minus its discount share, rounded per line;
// totals are sums. Inputs are validated decimal strings; nothing here touches a JS number.
export function calculateInvoice(lines: LineAmountsInput[], discount: DiscountInput | null = null): InvoiceAmounts {
  const lineTotals = lines.map((line) => round2(new Prisma.Decimal(line.quantity).times(line.unitPrice)));
  const subtotal = lineTotals.reduce((sum, lineTotal) => sum.plus(lineTotal), ZERO);

  let discountTotal = ZERO;
  let discountTooLarge = false;
  if (discount?.type === "FIXED") {
    const amount = new Prisma.Decimal(discount.value);
    if (amount.greaterThan(subtotal)) discountTooLarge = true;
    else discountTotal = amount;
  } else if (discount?.type === "PERCENT") {
    discountTotal = round2(subtotal.times(discount.value).dividedBy(100));
  }

  const shares = allocateDiscount(discountTotal, lineTotals, subtotal);
  let taxTotal = ZERO;
  const oversizedLines: number[] = [];

  const amounts = lines.map((line, index) => {
    const lineTotal = lineTotals[index];
    const lineTax = round2(lineTotal.minus(shares[index]).times(line.taxRate).dividedBy(100));
    if (lineTotal.greaterThan(MAX_AMOUNT)) oversizedLines.push(index);
    taxTotal = taxTotal.plus(lineTax);
    return { lineTotal: lineTotal.toFixed(2), discountAllocation: shares[index].toFixed(2), lineTax: lineTax.toFixed(2) };
  });

  const total = subtotal.minus(discountTotal).plus(taxTotal);
  return {
    lines: amounts,
    subtotal: subtotal.toFixed(2),
    discountTotal: discountTotal.toFixed(2),
    taxTotal: taxTotal.toFixed(2),
    total: total.toFixed(2),
    oversizedLines,
    oversizedTotal: total.greaterThan(MAX_AMOUNT) || subtotal.greaterThan(MAX_AMOUNT),
    discountTooLarge,
  };
}

export type InvoicePreview = {
  // Same order as the input; null amounts mean the line is incomplete.
  lines: { lineTotal: string | null; lineTax: string | null; tooLarge: boolean }[];
  subtotal: string;
  discountTotal: string;
  taxTotal: string;
  total: string;
  incompleteCount: number;
  totalTooLarge: boolean;
  // Why the chosen discount isn't in these totals; null when it is (or there is none).
  discountNotApplied: string | null;
};

// Live totals for the form: lines whose amounts pass the server's rules are
// calculated with calculateInvoice; the rest are reported as incomplete. A
// discount the server would reject is left out and its reason reported.
export function previewInvoice(
  lines: InvoiceLineInput[],
  discountFields: { discountType: string; discountValue: string } = { discountType: "", discountValue: "" },
): InvoicePreview {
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

  const parsed = parseDiscount(discountFields.discountType, discountFields.discountValue);
  const amounts = calculateInvoice(
    complete.map((entry) => entry.input),
    parsed.ok ? parsed.discount : null,
  );
  const discountNotApplied = !parsed.ok
    ? parsed.error
    : amounts.discountTooLarge
      ? DISCOUNT_TOO_LARGE_ERROR
      : null;

  const result: InvoicePreview["lines"] = lines.map(() => ({ lineTotal: null, lineTax: null, tooLarge: false }));
  complete.forEach((entry, position) => {
    const { lineTotal, lineTax } = amounts.lines[position];
    result[entry.index] = { lineTotal, lineTax, tooLarge: amounts.oversizedLines.includes(position) };
  });

  return {
    lines: result,
    subtotal: amounts.subtotal,
    discountTotal: amounts.discountTotal,
    taxTotal: amounts.taxTotal,
    total: amounts.total,
    incompleteCount: lines.length - complete.length,
    totalTooLarge: amounts.oversizedTotal,
    discountNotApplied,
  };
}
