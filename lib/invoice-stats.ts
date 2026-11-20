// Pure dashboard totals from derived invoice statuses. Uses the browser Decimal,
// so it has no database code.
import { Prisma } from "@/app/generated/prisma/browser";
import { deriveStatus, settableStatus } from "@/lib/invoice-status";
import { paymentBalance } from "@/lib/payments";

type DecimalValue = InstanceType<typeof Prisma.Decimal>;

// One total per currency, never converted. Amounts are fixed 2-decimal strings.
export type StatGroup = { count: number; totals: { currency: string; amount: string }[] };
export type InvoiceStats = { outstanding: StatGroup; overdue: StatGroup; paid: StatGroup; draftCount: number };

// Money fields are 2-decimal strings; dates are YYYY-MM-DD.
export type StatsRow = {
  status: Parameters<typeof deriveStatus>[0]["status"];
  currency: string;
  dueDate: string;
  total: string;
  payments: string[];
};

class Group {
  count = 0;
  private byCurrency = new Map<string, DecimalValue>();

  add(currency: string, amount: string) {
    this.count += 1;
    this.byCurrency.set(currency, (this.byCurrency.get(currency) ?? new Prisma.Decimal(0)).plus(amount));
  }

  toStatGroup(): StatGroup {
    const totals = [...this.byCurrency]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([currency, amount]) => ({ currency, amount: amount.toFixed(2) }));
    return { count: this.count, totals };
  }
}

// Outstanding and Overdue sum the balance still due, so partial payments aren't
// counted twice; Outstanding includes Overdue. Paid sums the totals of fully paid
// invoices. Cancelled invoices are left out of everything.
export function summarizeInvoiceStats(rows: StatsRow[], today: string): InvoiceStats {
  const outstanding = new Group();
  const overdue = new Group();
  const paid = new Group();
  let draftCount = 0;

  for (const row of rows) {
    const balance = paymentBalance(row.total, row.payments);
    const status = deriveStatus({ status: row.status, total: row.total, paid: balance.paid, dueDate: row.dueDate, today });
    if (status === "DRAFT") draftCount += 1;
    else if (status === "PAID") paid.add(row.currency, row.total);
    else if (status !== "CANCELLED") {
      outstanding.add(row.currency, balance.balance);
      if (status === "OVERDUE") overdue.add(row.currency, balance.balance);
    }
  }

  return {
    outstanding: outstanding.toStatGroup(),
    overdue: overdue.toStatGroup(),
    paid: paid.toStatGroup(),
    draftCount,
  };
}

export type InvoicedRow = Pick<StatsRow, "status" | "currency" | "total">;

// Total invoiced per currency: the totals of every invoice except Draft and
// Cancelled, whatever has been paid. Legacy stored PAID/OVERDUE count as issued.
export function summarizeInvoiced(rows: InvoicedRow[]): StatGroup {
  const invoiced = new Group();
  for (const row of rows) {
    const status = settableStatus(row.status);
    if (status !== "DRAFT" && status !== "CANCELLED") invoiced.add(row.currency, row.total);
  }
  return invoiced.toStatGroup();
}
