// Pure dashboard rules: monthly revenue and the recent-activity feed. Uses the
// browser Decimal, so it has no database code.
import { Prisma } from "@/app/generated/prisma/browser";

const Decimal = Prisma.Decimal;
type DecimalValue = InstanceType<typeof Decimal>;

export const REVENUE_MONTHS = 6;

// `count` UTC months as YYYY-MM, oldest first, ending with the month of `today`
// (YYYY-MM-DD).
export function revenueMonths(today: string, count = REVENUE_MONTHS): string[] {
  const year = Number(today.slice(0, 4));
  const month = Number(today.slice(5, 7)) - 1;
  return Array.from({ length: count }, (_, index) => {
    const date = new Date(Date.UTC(year, month - (count - 1 - index), 1));
    return date.toISOString().slice(0, 7);
  });
}

const MONTH_FORMAT = new Intl.DateTimeFormat("en", { month: "short", year: "numeric", timeZone: "UTC" });

// "2026-11" -> "Nov 2026".
export const formatMonth = (month: string) => MONTH_FORMAT.format(new Date(`${month}-01T00:00:00Z`));

// Amounts are 2-decimal strings; paymentDate is YYYY-MM-DD.
export type RevenueRow = { currency: string; paymentDate: string; amount: string };

// percent is the month's share of the currency's largest month, 0-100, as a
// 2-decimal string for the bar width. Currencies never share a scale.
export type CurrencyRevenue = {
  currency: string;
  max: string;
  months: { month: string; amount: string; percent: string }[];
};

// Payments received per currency per month of `months`, every month listed.
// Rows outside the window are ignored. Currencies with no payment in the window
// are left out.
export function summarizeMonthlyRevenue(rows: RevenueRow[], months: string[]): CurrencyRevenue[] {
  const window = new Set(months);
  const byCurrency = new Map<string, Map<string, DecimalValue>>();

  for (const row of rows) {
    const month = row.paymentDate.slice(0, 7);
    if (!window.has(month)) continue;
    const totals = byCurrency.get(row.currency) ?? new Map<string, DecimalValue>();
    totals.set(month, (totals.get(month) ?? new Decimal(0)).plus(row.amount));
    byCurrency.set(row.currency, totals);
  }

  return [...byCurrency]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([currency, totals]) => {
      const amounts = months.map((month) => totals.get(month) ?? new Decimal(0));
      const max = Decimal.max(...amounts);
      return {
        currency,
        max: max.toFixed(2),
        months: months.map((month, index) => ({
          month,
          amount: amounts[index].toFixed(2),
          percent: max.isZero() ? "0.00" : amounts[index].dividedBy(max).times(100).toFixed(2),
        })),
      };
    });
}

// `at` is an ISO timestamp; money fields are 2-decimal strings.
export type InvoiceActivity = {
  kind: "invoice";
  id: string;
  invoiceId: string;
  at: string;
  number: string;
  clientName: string;
  total: string;
  currency: string;
};
export type PaymentActivity = {
  kind: "payment";
  id: string;
  invoiceId: string;
  at: string;
  number: string;
  amount: string;
  currency: string;
};
export type Activity = InvoiceActivity | PaymentActivity;

// Newest first; equal timestamps fall back to id, descending, so the order is stable.
export function mergeActivity(invoices: InvoiceActivity[], payments: PaymentActivity[], limit: number): Activity[] {
  return [...invoices, ...payments]
    .sort((a, b) => (a.at === b.at ? (a.id < b.id ? 1 : a.id > b.id ? -1 : 0) : a.at < b.at ? 1 : -1))
    .slice(0, limit);
}
