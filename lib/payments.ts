// Pure payment rules: form parsing, balances, and the guards that keep the
// balance from going negative. Uses the browser Decimal, so it has no database code.
import { z } from "zod";
import { Prisma } from "@/app/generated/prisma/browser";
import { parseForm } from "@/lib/form";
import { isCalendarDate } from "@/lib/invoice-fields";
import { DECIMAL_2DP, formatMoney } from "@/lib/money";
import {
  PAYMENT_AMOUNT_FORMAT_ERROR,
  PAYMENT_AMOUNT_ZERO_ERROR,
  PAYMENT_CANCELLED_ERROR,
  PAYMENT_DATE_ERROR,
  PAYMENT_DRAFT_ERROR,
  PAYMENT_FIELDS,
  PAYMENT_METHOD_ERROR,
  PAYMENT_PAID_IN_FULL_ERROR,
  isPaymentMethod,
  type PaymentField,
  type PaymentMethod,
} from "@/lib/payment-fields";
import { optionalText } from "@/lib/validation";

const Decimal = Prisma.Decimal;
type DecimalValue = InstanceType<typeof Decimal>;

const paymentSchema = z.object({
  amount: z
    .string()
    .trim()
    .regex(DECIMAL_2DP, PAYMENT_AMOUNT_FORMAT_ERROR)
    // Zod still runs this check after a failed regex, so skip malformed values here.
    .refine((value) => !DECIMAL_2DP.test(value) || new Decimal(value).greaterThan(0), PAYMENT_AMOUNT_ZERO_ERROR),
  paymentDate: z.string().trim().refine(isCalendarDate, PAYMENT_DATE_ERROR),
  method: z.string().refine(isPaymentMethod, PAYMENT_METHOD_ERROR),
  reference: optionalText(100, "Reference"),
  notes: optionalText(500, "Notes"),
});

export type ParsedPayment = {
  amount: string;
  paymentDate: string;
  method: PaymentMethod;
  reference: string | null;
  notes: string | null;
};

export function parsePaymentForm(
  formData: FormData,
):
  | { ok: true; data: ParsedPayment; values: Record<PaymentField, string> }
  | { ok: false; values: Record<PaymentField, string>; fieldErrors: Partial<Record<PaymentField, string>> } {
  const parsed = parseForm(paymentSchema, PAYMENT_FIELDS, formData);
  if (!parsed.ok) return parsed;
  return { ok: true, data: { ...parsed.data, method: parsed.data.method as PaymentMethod }, values: parsed.values };
}

type Amount = string | DecimalValue;

// Paid is the sum of the payments; balance is what is still owed. Both are
// 2-decimal strings computed in Decimal, never floating point.
export function paymentBalance(total: Amount, amounts: Amount[]): { paid: string; balance: string } {
  const paid = amounts.reduce<DecimalValue>((sum, amount) => sum.plus(amount), new Decimal(0));
  return { paid: paid.toFixed(2), balance: new Decimal(total).minus(paid).toFixed(2) };
}

// A new payment must be on a non-Draft, non-Cancelled invoice and from 0.01 up to the balance due.
export function checkNewPayment(input: {
  status: string;
  amount: string;
  balance: string;
  currency: string;
}): { error: string; field?: "amount" } | null {
  if (input.status === "DRAFT") return { error: PAYMENT_DRAFT_ERROR };
  if (input.status === "CANCELLED") return { error: PAYMENT_CANCELLED_ERROR };
  const balance = new Decimal(input.balance);
  if (balance.lessThanOrEqualTo(0)) return { error: PAYMENT_PAID_IN_FULL_ERROR };
  if (new Decimal(input.amount).greaterThan(balance)) {
    return {
      field: "amount",
      error: `This is more than the balance due (${formatMoney(balance.toFixed(2), input.currency)})`,
    };
  }
  return null;
}

export const CURRENCY_LOCKED_ERROR = "This invoice has payments. Delete them before changing the currency.";
export const DRAFT_LOCKED_ERROR = "This invoice has payments. Delete them before moving it back to Draft.";
export const CANCEL_LOCKED_ERROR = "This invoice has payments. Delete them before cancelling it.";

// Once an invoice has payments, an edit may not change its currency or drop its
// total below what has already been paid.
export function checkInvoiceEdit(input: {
  newTotal: Amount;
  newCurrency: string;
  currentCurrency: string;
  paid: Amount;
  hasPayments: boolean;
}): { error: string; fieldErrors?: Record<string, string> } | null {
  if (!input.hasPayments) return null;
  if (input.newCurrency !== input.currentCurrency) {
    return { error: "Please fix the highlighted fields.", fieldErrors: { currency: CURRENCY_LOCKED_ERROR } };
  }
  const paid = new Decimal(input.paid);
  if (new Decimal(input.newTotal).lessThan(paid)) {
    return {
      error: `This invoice has ${formatMoney(paid.toFixed(2), input.currentCurrency)} in payments. The total can't be less than that.`,
    };
  }
  return null;
}
