import type { Metadata } from "next";
import Link from "next/link";
import { BanknoteIcon, FileTextIcon, PlusIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { getBusinessProfile } from "@/lib/business-profile";
import { REVENUE_MONTHS, formatMonth, type Activity, type CurrencyRevenue } from "@/lib/dashboard";
import { todayUTC } from "@/lib/invoice-status";
import type { StatGroup } from "@/lib/invoice-stats";
import { getInvoiceStats, getMonthlyRevenue, listRecentActivity } from "@/lib/invoices";
import { formatMoney } from "@/lib/money";
import { formatDate } from "@/lib/utils";

export const metadata: Metadata = { title: "Dashboard - Invoza" };

const ACTIVITY_LIMIT = 10;

function NewInvoiceButton({ className }: { className?: string }) {
  return (
    <Button asChild className={className}>
      <Link href="/invoices/new">
        <PlusIcon />
        New invoice
      </Link>
    </Button>
  );
}

const countLabel = (count: number, noun: string) => `${count} ${noun}${count === 1 ? "" : "s"}`;

function StatCard({ title, group, countText }: { title: string; group: StatGroup; countText?: (count: number) => string }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-sm font-medium text-muted-foreground">{title}</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-1">
        {group.totals.length === 0 ? (
          <p className="text-2xl font-semibold tabular-nums">0</p>
        ) : (
          // One line per currency; amounts in different currencies are never added together.
          group.totals.map(({ currency, amount }) => (
            <p key={currency} className="text-2xl font-semibold tabular-nums">
              {formatMoney(amount, currency)}
            </p>
          ))
        )}
        <p className="text-sm text-muted-foreground">
          {group.count === 0 ? "No invoices" : (countText ?? ((count) => countLabel(count, "invoice")))(group.count)}
        </p>
      </CardContent>
    </Card>
  );
}

function MonthlyRevenue({ revenue }: { revenue: CurrencyRevenue[] }) {
  return (
    <section className="grid gap-3" aria-labelledby="revenue-heading">
      <h2 id="revenue-heading" className="text-lg font-semibold">
        Monthly revenue
      </h2>
      {revenue.length === 0 ? (
        <div className="rounded-xl border bg-card px-6 py-8 text-center text-muted-foreground">
          No payments received in the last {REVENUE_MONTHS} months.
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {revenue.map(({ currency, months }) => (
            // One table and one bar scale per currency; currencies are never combined.
            <div key={currency} className="rounded-xl border bg-card">
              <Table>
                <TableCaption className="mt-0 mb-2 px-4 pt-3 text-left font-medium text-foreground caption-top">
                  {currency}
                </TableCaption>
                <TableHeader>
                  <TableRow>
                    <TableHead className="px-4">Month</TableHead>
                    <TableHead className="w-full">
                      <span className="sr-only">Share of the largest month</span>
                    </TableHead>
                    <TableHead className="px-4 text-right">Received</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {months.map(({ month, amount, percent }) => (
                    <TableRow key={month}>
                      <TableCell className="px-4">{formatMonth(month)}</TableCell>
                      <TableCell>
                        <div aria-hidden className="h-2 min-w-12 rounded-full bg-muted">
                          <div className="h-2 rounded-full bg-primary" style={{ width: `${percent}%` }} />
                        </div>
                      </TableCell>
                      <TableCell className="px-4 text-right tabular-nums">{formatMoney(amount, currency)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

function ActivityRow({ item }: { item: Activity }) {
  const Icon = item.kind === "invoice" ? FileTextIcon : BanknoteIcon;
  return (
    <li className="flex items-start gap-3 px-4 py-3">
      <Icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
      <p className="min-w-0 flex-1 break-words">
        {item.kind === "invoice" ? (
          <>
            Invoice{" "}
            <Link href={`/invoices/${item.invoiceId}`} className="font-medium hover:underline">
              {item.number}
            </Link>{" "}
            created for {item.clientName},{" "}
            <span className="tabular-nums">{formatMoney(item.total, item.currency)}</span>
          </>
        ) : (
          <>
            Payment of <span className="tabular-nums">{formatMoney(item.amount, item.currency)}</span> recorded on{" "}
            <Link href={`/invoices/${item.invoiceId}`} className="font-medium hover:underline">
              {item.number}
            </Link>
          </>
        )}
      </p>
      <time dateTime={item.at} className="shrink-0 text-sm text-muted-foreground">
        {formatDate(item.at.slice(0, 10))}
      </time>
    </li>
  );
}

export default async function DashboardPage() {
  const [profile, activity] = await Promise.all([getBusinessProfile(), listRecentActivity(ACTIVITY_LIMIT)]);
  // Read the clock only after the data reads (cacheComponents prerender rule).
  const today = todayUTC();
  // Every payment belongs to an invoice, so any activity means there are invoices.
  const hasInvoices = activity.length > 0;
  const [stats, revenue] = hasInvoices
    ? await Promise.all([getInvoiceStats(today), getMonthlyRevenue(today)])
    : [null, []];

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-8 md:px-8">
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Dashboard</h1>
          <p className="mt-1 text-muted-foreground">Where your invoices stand.</p>
        </div>
        {hasInvoices && <NewInvoiceButton />}
      </div>

      <div className="grid gap-6">
        {!profile && (
          <div className="rounded-xl border bg-card p-6">
            <h2 className="text-lg font-semibold">Set up your business profile</h2>
            <p className="mt-1 text-muted-foreground">Add your business details and currency before creating invoices.</p>
            <Button className="mt-4" asChild>
              <Link href="/settings">Go to Settings</Link>
            </Button>
          </div>
        )}

        {!stats ? (
          <div className="grid justify-items-center gap-2 rounded-xl border bg-card px-6 py-12 text-center">
            <FileTextIcon className="size-8 text-muted-foreground" aria-hidden />
            <h2 className="text-lg font-semibold">No invoices yet</h2>
            <p className="text-muted-foreground">Your totals and latest invoices will show up here.</p>
            <NewInvoiceButton className="mt-2" />
          </div>
        ) : (
          <>
            <section aria-label="Totals" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <StatCard title="Invoiced" group={stats.invoiced} />
              <StatCard
                title="Paid"
                group={stats.paid}
                countText={(count) => `${countLabel(count, "invoice")} with payments`}
              />
              <StatCard title="Outstanding" group={stats.outstanding} />
              <StatCard title="Overdue" group={stats.overdue} />
            </section>
            <p className="-mt-2 text-sm text-muted-foreground">
              <Link href="/invoices" className="hover:text-foreground hover:underline">
                Drafts: {stats.draftCount}
              </Link>
            </p>

            <MonthlyRevenue revenue={revenue} />

            <section className="grid gap-3" aria-labelledby="activity-heading">
              <div className="flex items-center justify-between gap-4">
                <h2 id="activity-heading" className="text-lg font-semibold">
                  Recent activity
                </h2>
                <Link href="/invoices" className="text-sm text-muted-foreground hover:text-foreground hover:underline">
                  View all invoices
                </Link>
              </div>
              <ul className="divide-y rounded-xl border bg-card">
                {activity.map((item) => (
                  <ActivityRow key={`${item.kind}-${item.id}`} item={item} />
                ))}
              </ul>
            </section>
          </>
        )}
      </div>
    </div>
  );
}
