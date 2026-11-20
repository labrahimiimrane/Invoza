// Pure financial report rules. Uses the browser Decimal, so it has no database
// code. Invoice sections cover invoices issued in the range; revenue covers
// payments dated in the range. Currencies are never converted or combined.
import { Prisma } from "@/app/generated/prisma/browser";
import { summarizeMonthlyRevenue, type CurrencyRevenue, type RevenueRow } from "@/lib/dashboard";
import { deriveStatus, type DisplayStatus } from "@/lib/invoice-status";
import { paymentBalance } from "@/lib/payments";

const Decimal = Prisma.Decimal;
type DecimalValue = InstanceType<typeof Decimal>;

// Every YYYY-MM from start to end inclusive; empty when start is after end.
export function monthsBetween(startMonth: string, endMonth: string): string[] {
  const months: string[] = [];
  let year = Number(startMonth.slice(0, 4));
  let month = Number(startMonth.slice(5, 7));
  for (;;) {
    const current = `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}`;
    if (current > endMonth) return months;
    months.push(current);
    month += 1;
    if (month > 12) {
      month = 1;
      year += 1;
    }
  }
}

// Amounts are fixed 2-decimal strings.
export type CurrencyTotal = { currency: string; count: number; amount: string };
export type ReportRevenue = CurrencyRevenue & { total: string; count: number };

class Totals {
  private byCurrency = new Map<string, { count: number; amount: DecimalValue }>();

  add(currency: string, amount: string) {
    const entry = this.byCurrency.get(currency) ?? { count: 0, amount: new Decimal(0) };
    entry.count += 1;
    entry.amount = entry.amount.plus(amount);
    this.byCurrency.set(currency, entry);
  }

  list(): CurrencyTotal[] {
    return [...this.byCurrency]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([currency, { count, amount }]) => ({ currency, count, amount: amount.toFixed(2) }));
  }
}

// Payments per currency: a total, a count, and every month from the first to
// the last payment month across all currencies, zero months included.
export function summarizeRevenue(rows: RevenueRow[]): ReportRevenue[] {
  if (rows.length === 0) return [];
  const paymentMonths = rows.map((row) => row.paymentDate.slice(0, 7)).sort();
  const months = monthsBetween(paymentMonths[0], paymentMonths[paymentMonths.length - 1]);
  const totals = new Totals();
  for (const row of rows) totals.add(row.currency, row.amount);
  const byCurrency = new Map(totals.list().map((entry) => [entry.currency, entry]));
  return summarizeMonthlyRevenue(rows, months).map((revenue) => {
    const entry = byCurrency.get(revenue.currency)!;
    return { ...revenue, total: entry.amount, count: entry.count };
  });
}

// Money fields are 2-decimal strings; dates are YYYY-MM-DD.
export type ReportInvoiceRow = {
  id: string;
  number: string;
  clientId: string;
  clientName: string;
  clientCompanyName: string | null;
  issueDate: string;
  dueDate: string;
  status: Parameters<typeof deriveStatus>[0]["status"];
  currency: string;
  total: string;
  payments: string[];
};

export type ReportInvoice = {
  id: string;
  number: string;
  clientId: string;
  clientName: string;
  issueDate: string;
  dueDate: string;
  currency: string;
  total: string;
  balance: string;
  status: DisplayStatus;
};

export type ReportSection = { invoices: ReportInvoice[]; totals: CurrencyTotal[] };

export type ClientActivity = {
  clientId: string;
  name: string;
  companyName: string | null;
  currency: string;
  count: number;
  invoiced: string;
  paid: string;
  outstanding: string;
  lastIssueDate: string;
};

export type InvoiceReport = {
  paid: ReportSection;
  outstanding: ReportSection;
  overdue: ReportSection;
  clients: ClientActivity[];
};

// Issue date newest first, then number descending.
const newestFirst = (a: ReportInvoice, b: ReportInvoice) =>
  a.issueDate === b.issueDate ? b.number.localeCompare(a.number) : a.issueDate < b.issueDate ? 1 : -1;

type ClientEntry = {
  clientId: string;
  name: string;
  companyName: string | null;
  currency: string;
  count: number;
  invoiced: DecimalValue;
  paid: DecimalValue;
  outstanding: DecimalValue;
  lastIssueDate: string;
};

// Same rules as summarizeInvoiceStats: Draft and Cancelled are left out of
// everything, Outstanding includes Overdue, and in each client and currency
// invoiced = paid + outstanding. `today` is YYYY-MM-DD, UTC.
export function summarizeReport(rows: ReportInvoiceRow[], today: string): InvoiceReport {
  const paid = { invoices: [] as ReportInvoice[], totals: new Totals() };
  const outstanding = { invoices: [] as ReportInvoice[], totals: new Totals() };
  const overdue = { invoices: [] as ReportInvoice[], totals: new Totals() };
  const clients = new Map<string, ClientEntry>();

  for (const row of rows) {
    const balance = paymentBalance(row.total, row.payments);
    const status = deriveStatus({ status: row.status, total: row.total, paid: balance.paid, dueDate: row.dueDate, today });
    if (status === "DRAFT" || status === "CANCELLED") continue;

    const invoice: ReportInvoice = {
      id: row.id,
      number: row.number,
      clientId: row.clientId,
      clientName: row.clientName,
      issueDate: row.issueDate,
      dueDate: row.dueDate,
      currency: row.currency,
      total: row.total,
      balance: status === "PAID" ? "0.00" : balance.balance,
      status,
    };
    if (status === "PAID") {
      paid.invoices.push(invoice);
      paid.totals.add(row.currency, row.total);
    } else {
      outstanding.invoices.push(invoice);
      outstanding.totals.add(row.currency, invoice.balance);
      if (status === "OVERDUE") {
        overdue.invoices.push(invoice);
        overdue.totals.add(row.currency, invoice.balance);
      }
    }

    const key = `${row.clientId}\u0000${row.currency}`;
    const entry = clients.get(key) ?? {
      clientId: row.clientId,
      name: row.clientName,
      companyName: row.clientCompanyName,
      currency: row.currency,
      count: 0,
      invoiced: new Decimal(0),
      paid: new Decimal(0),
      outstanding: new Decimal(0),
      lastIssueDate: row.issueDate,
    };
    entry.count += 1;
    entry.invoiced = entry.invoiced.plus(row.total);
    entry.paid = entry.paid.plus(balance.paid);
    entry.outstanding = entry.outstanding.plus(invoice.balance);
    if (row.issueDate > entry.lastIssueDate) entry.lastIssueDate = row.issueDate;
    clients.set(key, entry);
  }

  const section = (s: typeof paid): ReportSection => ({ invoices: s.invoices.sort(newestFirst), totals: s.totals.list() });

  return {
    paid: section(paid),
    outstanding: section(outstanding),
    overdue: section(overdue),
    clients: [...clients.values()]
      .sort((a, b) => a.name.localeCompare(b.name) || a.clientId.localeCompare(b.clientId) || a.currency.localeCompare(b.currency))
      .map((entry) => ({
        ...entry,
        invoiced: entry.invoiced.toFixed(2),
        paid: entry.paid.toFixed(2),
        outstanding: entry.outstanding.toFixed(2),
      })),
  };
}
