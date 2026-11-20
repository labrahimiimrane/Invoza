import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { FileTextIcon, PlusIcon } from "lucide-react";
import { StatusBadge } from "@/components/invoices/status-badge";
import { ReportRange } from "@/components/reports/report-range";
import { RevenueTable } from "@/components/revenue-table";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { parseDateRange, type SearchParams } from "@/lib/invoice-filters";
import { todayUTC } from "@/lib/invoice-status";
import { getReport, listInvoiceCurrencies } from "@/lib/invoices";
import { formatMoney } from "@/lib/money";
import type { CurrencyTotal, ReportInvoice, ReportSection } from "@/lib/reports";
import { formatDate } from "@/lib/utils";

export const metadata: Metadata = { title: "Reports - Invoza" };

const countLabel = (count: number) => `${count} invoice${count === 1 ? "" : "s"}`;

function periodLabel(from?: string, to?: string) {
  if (from && to) return `${formatDate(from)} – ${formatDate(to)}`;
  if (from) return `From ${formatDate(from)}`;
  if (to) return `Up to ${formatDate(to)}`;
  return "All time";
}

function Section({ id, title, description, children }: { id: string; title: string; description: string; children: ReactNode }) {
  return (
    <section className="grid gap-3" aria-labelledby={`${id}-heading`}>
      <div>
        <h2 id={`${id}-heading`} className="text-lg font-semibold">
          {title}
        </h2>
        <p className="text-sm text-muted-foreground">{description}</p>
      </div>
      {children}
    </section>
  );
}

function Empty({ children }: { children: ReactNode }) {
  return <div className="rounded-xl border bg-card px-6 py-8 text-center text-muted-foreground">{children}</div>;
}

// One line per currency; amounts in different currencies are never added together.
function Totals({ totals, noun = countLabel }: { totals: CurrencyTotal[]; noun?: (count: number) => string }) {
  return (
    <ul className="flex flex-wrap gap-x-8 gap-y-2">
      {totals.map(({ currency, count, amount }) => (
        <li key={currency}>
          <span className="text-xl font-semibold tabular-nums">{formatMoney(amount, currency)}</span>{" "}
          <span className="text-sm text-muted-foreground">{noun(count)}</span>
        </li>
      ))}
    </ul>
  );
}

function InvoiceLink({ invoice }: { invoice: ReportInvoice }) {
  return (
    <Link href={`/invoices/${invoice.id}`} className="font-medium hover:underline">
      {invoice.number}
    </Link>
  );
}

function PaidTable({ section }: { section: ReportSection }) {
  return (
    <div className="rounded-xl border bg-card">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="px-4">Invoice</TableHead>
            <TableHead>Client</TableHead>
            <TableHead>Issued</TableHead>
            <TableHead className="px-4 text-right">Total</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {section.invoices.map((invoice) => (
            <TableRow key={invoice.id}>
              <TableCell className="px-4">
                <InvoiceLink invoice={invoice} />
              </TableCell>
              <TableCell>{invoice.clientName}</TableCell>
              <TableCell>{formatDate(invoice.issueDate)}</TableCell>
              <TableCell className="px-4 text-right tabular-nums">{formatMoney(invoice.total, invoice.currency)}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

function BalanceTable({ section }: { section: ReportSection }) {
  return (
    <div className="rounded-xl border bg-card">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="px-4">Invoice</TableHead>
            <TableHead>Client</TableHead>
            <TableHead>Due</TableHead>
            <TableHead>Status</TableHead>
            <TableHead className="px-4 text-right">Balance due</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {section.invoices.map((invoice) => (
            <TableRow key={invoice.id}>
              <TableCell className="px-4">
                <InvoiceLink invoice={invoice} />
              </TableCell>
              <TableCell>{invoice.clientName}</TableCell>
              <TableCell>{formatDate(invoice.dueDate)}</TableCell>
              <TableCell>
                <StatusBadge status={invoice.status} />
              </TableCell>
              <TableCell className="px-4 text-right tabular-nums">{formatMoney(invoice.balance, invoice.currency)}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

export default async function ReportsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const range = parseDateRange(await searchParams);
  const currencies = await listInvoiceCurrencies();
  // Read the clock only after a data read (cacheComponents prerender rule).
  const today = todayUTC();
  const report = currencies.length === 0 ? null : await getReport(range, today);

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-8 md:px-8">
      <div className="mb-6">
        <h1 className="text-2xl font-semibold tracking-tight">Reports</h1>
        <p className="mt-1 text-muted-foreground">Revenue, balances, and client activity for a period.</p>
      </div>

      {!report ? (
        <div className="grid justify-items-center gap-2 rounded-xl border bg-card px-6 py-12 text-center">
          <FileTextIcon className="size-8 text-muted-foreground" aria-hidden />
          <h2 className="text-lg font-semibold">No invoices yet</h2>
          <p className="text-muted-foreground">Your reports will show up here once you create invoices.</p>
          <Button asChild className="mt-2">
            <Link href="/invoices/new">
              <PlusIcon />
              New invoice
            </Link>
          </Button>
        </div>
      ) : (
        <div className="grid gap-8">
          <div className="grid gap-3">
            <ReportRange range={range} />
            <p className="text-sm text-muted-foreground">
              <span className="font-medium text-foreground">{periodLabel(range.from, range.to)}</span>
              {range.rangeError && " (the range was not applied)"}. Invoices are included by issue date and revenue by
              payment date. Outstanding and overdue balances are as of {formatDate(today)}.
            </p>
          </div>

          <Section id="revenue" title="Revenue" description="Payments received in this period.">
            {report.revenue.length === 0 ? (
              <Empty>No payments received in this period.</Empty>
            ) : (
              <>
                <Totals
                  totals={report.revenue.map(({ currency, count, total }) => ({ currency, count, amount: total }))}
                  noun={(count) => `${count} payment${count === 1 ? "" : "s"}`}
                />
                <div className="grid gap-4 md:grid-cols-2">
                  {report.revenue.map((item) => (
                    <RevenueTable key={item.currency} revenue={item} />
                  ))}
                </div>
              </>
            )}
          </Section>

          <Section id="paid" title="Paid invoices" description="Invoices issued in this period that are paid in full.">
            {report.paid.invoices.length === 0 ? (
              <Empty>No paid invoices in this period.</Empty>
            ) : (
              <>
                <Totals totals={report.paid.totals} />
                <PaidTable section={report.paid} />
              </>
            )}
          </Section>

          <Section
            id="outstanding"
            title="Outstanding"
            description="Invoices issued in this period with a balance still due, overdue ones included."
          >
            {report.outstanding.invoices.length === 0 ? (
              <Empty>Nothing outstanding for this period.</Empty>
            ) : (
              <>
                <Totals totals={report.outstanding.totals} />
                <BalanceTable section={report.outstanding} />
              </>
            )}
          </Section>

          <Section id="overdue" title="Overdue" description="Outstanding invoices past their due date.">
            {report.overdue.invoices.length === 0 ? (
              <Empty>No overdue invoices for this period.</Empty>
            ) : (
              <>
                <Totals totals={report.overdue.totals} />
                <BalanceTable section={report.overdue} />
              </>
            )}
          </Section>

          <Section
            id="clients"
            title="Client activity"
            description="Invoices issued in this period per client and currency. Paid counts every payment on those invoices."
          >
            {report.clients.length === 0 ? (
              <Empty>No client activity in this period.</Empty>
            ) : (
              <div className="rounded-xl border bg-card">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="px-4">Client</TableHead>
                      <TableHead className="text-right">Invoices</TableHead>
                      <TableHead className="text-right">Invoiced</TableHead>
                      <TableHead className="text-right">Paid</TableHead>
                      <TableHead className="text-right">Outstanding</TableHead>
                      <TableHead className="px-4">Last issued</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {report.clients.map((client) => (
                      <TableRow key={`${client.clientId}-${client.currency}`}>
                        <TableCell className="px-4">
                          <Link href={`/clients/${client.clientId}`} className="font-medium hover:underline">
                            {client.name}
                          </Link>
                          {client.companyName && <span className="block text-sm text-muted-foreground">{client.companyName}</span>}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">{client.count}</TableCell>
                        <TableCell className="text-right tabular-nums">{formatMoney(client.invoiced, client.currency)}</TableCell>
                        <TableCell className="text-right tabular-nums">{formatMoney(client.paid, client.currency)}</TableCell>
                        <TableCell className="text-right tabular-nums">
                          {formatMoney(client.outstanding, client.currency)}
                        </TableCell>
                        <TableCell className="px-4">{formatDate(client.lastIssueDate)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </Section>
        </div>
      )}
    </div>
  );
}
