import type { Metadata } from "next";
import Link from "next/link";
import { DownloadIcon, FileTextIcon, PlusIcon, SearchXIcon } from "lucide-react";
import { InvoiceFilterBar } from "@/components/invoices/invoice-filters";
import { StatusBadge } from "@/components/invoices/status-badge";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { invoiceExportQuery } from "@/lib/csv-export";
import { deriveStatus, todayUTC } from "@/lib/invoice-status";
import { listClients } from "@/lib/clients";
import {
  MAX_SEARCH_LENGTH,
  filterByStatus,
  hasActiveFilters,
  parseInvoiceFilters,
  type SearchParams,
} from "@/lib/invoice-filters";
import { listInvoiceCurrencies, listInvoices } from "@/lib/invoices";
import { formatMoney } from "@/lib/money";
import { formatDate } from "@/lib/utils";

export const metadata: Metadata = { title: "Invoices - Invoza" };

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

export default async function InvoicesPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const filters = parseInvoiceFilters(await searchParams);
  const active = hasActiveFilters(filters);
  const [matched, clients, currencies] = await Promise.all([
    listInvoices(filters),
    listClients(),
    listInvoiceCurrencies(),
  ]);
  // Read the clock only after the data reads (cacheComponents prerender rule).
  const today = todayUTC();
  const invoices = filterByStatus(matched, filters.status, today);
  // With no filters the list is every invoice; with none, show the first-run state.
  const noInvoicesYet = !active && invoices.length === 0;

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-8 md:px-8">
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Invoices</h1>
          <p className="mt-1 text-muted-foreground">Everything you&apos;ve billed, newest first.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {!noInvoicesYet && (
            <Button asChild variant="outline">
              {/* A plain link, not next/link: a file download is never prefetched. */}
              <a href={`/api/export/invoices${invoiceExportQuery(filters)}`} download>
                <DownloadIcon aria-hidden />
                Export CSV
              </a>
            </Button>
          )}
          <NewInvoiceButton />
        </div>
      </div>

      {!noInvoicesYet && (
        <>
          <InvoiceFilterBar
            filters={filters}
            clients={clients}
            currencies={currencies}
            active={active}
            maxSearchLength={MAX_SEARCH_LENGTH}
          />
          <p className="mb-3 text-sm text-muted-foreground" role="status">
            {invoices.length === 1 ? "1 invoice" : `${invoices.length} invoices`}
          </p>
        </>
      )}

      {noInvoicesYet ? (
        <div className="grid justify-items-center gap-2 rounded-xl border bg-card px-6 py-12 text-center">
          <FileTextIcon className="size-8 text-muted-foreground" aria-hidden />
          <h2 className="text-lg font-semibold">No invoices yet</h2>
          <p className="text-muted-foreground">Create your first invoice to bill a client.</p>
          <NewInvoiceButton className="mt-2" />
        </div>
      ) : invoices.length === 0 ? (
        <div className="grid justify-items-center gap-2 rounded-xl border bg-card px-6 py-12 text-center">
          <SearchXIcon className="size-8 text-muted-foreground" aria-hidden />
          <h2 className="text-lg font-semibold">No invoices match these filters</h2>
          <p className="text-muted-foreground">Try a different search or fewer filters.</p>
          <Button asChild variant="outline" className="mt-2">
            <Link href="/invoices">Clear filters</Link>
          </Button>
        </div>
      ) : (
        <div className="rounded-xl border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="px-4">Number</TableHead>
                <TableHead>Client</TableHead>
                <TableHead>Issue date</TableHead>
                <TableHead>Due date</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="px-4 text-right">Total</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {invoices.map((invoice) => (
                <TableRow key={invoice.id}>
                  <TableCell className="px-4 font-medium">
                    <Link href={`/invoices/${invoice.id}`} className="hover:underline">
                      {invoice.number}
                    </Link>
                  </TableCell>
                  <TableCell>
                    {invoice.clientName}
                    {invoice.clientCompanyName && (
                      <span className="block text-sm text-muted-foreground">{invoice.clientCompanyName}</span>
                    )}
                  </TableCell>
                  <TableCell>{formatDate(invoice.issueDate)}</TableCell>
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
      )}
    </div>
  );
}
