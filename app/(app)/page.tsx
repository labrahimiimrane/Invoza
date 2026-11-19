import type { Metadata } from "next";
import Link from "next/link";
import { FileTextIcon, PlusIcon } from "lucide-react";
import { StatusBadge } from "@/components/invoices/status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { getBusinessProfile } from "@/lib/business-profile";
import { deriveStatus, todayUTC } from "@/lib/invoice-status";
import type { StatGroup } from "@/lib/invoice-stats";
import { getInvoiceStats, listRecentInvoices } from "@/lib/invoices";
import { formatMoney } from "@/lib/money";
import { formatDate } from "@/lib/utils";

export const metadata: Metadata = { title: "Dashboard - Invoza" };

const RECENT_LIMIT = 5;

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

function StatCard({ title, group }: { title: string; group: StatGroup }) {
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
          {group.count === 0 ? "No invoices" : `${group.count} invoice${group.count === 1 ? "" : "s"}`}
        </p>
      </CardContent>
    </Card>
  );
}

export default async function DashboardPage() {
  const [profile, recent] = await Promise.all([getBusinessProfile(), listRecentInvoices(RECENT_LIMIT)]);
  // Read the clock only after the data reads (cacheComponents prerender rule).
  const today = todayUTC();
  const stats = recent.length > 0 ? await getInvoiceStats(today) : null;

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-8 md:px-8">
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Dashboard</h1>
          <p className="mt-1 text-muted-foreground">Where your invoices stand.</p>
        </div>
        {recent.length > 0 && <NewInvoiceButton />}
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
            <section aria-label="Totals" className="grid gap-4 sm:grid-cols-3">
              <StatCard title="Outstanding" group={stats.outstanding} />
              <StatCard title="Overdue" group={stats.overdue} />
              <StatCard title="Paid" group={stats.paid} />
            </section>
            <p className="-mt-2 text-sm text-muted-foreground">
              <Link href="/invoices" className="hover:text-foreground hover:underline">
                Drafts: {stats.draftCount}
              </Link>
            </p>

            <section className="grid gap-3">
              <div className="flex items-center justify-between gap-4">
                <h2 className="text-lg font-semibold">Recent invoices</h2>
                <Link href="/invoices" className="text-sm text-muted-foreground hover:text-foreground hover:underline">
                  View all invoices
                </Link>
              </div>
              <div className="rounded-xl border bg-card">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="px-4">Number</TableHead>
                      <TableHead>Client</TableHead>
                      <TableHead>Due date</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="px-4 text-right">Total</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {recent.map((invoice) => (
                      <TableRow key={invoice.id}>
                        <TableCell className="px-4 font-medium">
                          <Link href={`/invoices/${invoice.id}`} className="hover:underline">
                            {invoice.number}
                          </Link>
                        </TableCell>
                        <TableCell>{invoice.clientName}</TableCell>
                        <TableCell>{formatDate(invoice.dueDate)}</TableCell>
                        <TableCell>
                          <StatusBadge status={deriveStatus({ ...invoice, today })} />
                        </TableCell>
                        <TableCell className="px-4 text-right tabular-nums">
                          {formatMoney(invoice.total, invoice.currency)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </section>
          </>
        )}
      </div>
    </div>
  );
}
