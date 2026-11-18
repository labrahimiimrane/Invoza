import type { Metadata } from "next";
import Link from "next/link";
import { FileTextIcon, PlusIcon } from "lucide-react";
import { StatusBadge } from "@/components/invoices/status-badge";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { displayStatus, todayUTC } from "@/lib/invoice-status";
import { listInvoices } from "@/lib/invoices";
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

export default async function InvoicesPage() {
  const invoices = await listInvoices();
  // Read the clock only after the data reads (cacheComponents prerender rule).
  const today = todayUTC();

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-8 md:px-8">
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Invoices</h1>
          <p className="mt-1 text-muted-foreground">Everything you&apos;ve billed, newest first.</p>
        </div>
        <NewInvoiceButton />
      </div>

      {invoices.length === 0 ? (
        <div className="grid justify-items-center gap-2 rounded-xl border bg-card px-6 py-12 text-center">
          <FileTextIcon className="size-8 text-muted-foreground" aria-hidden />
          <h2 className="text-lg font-semibold">No invoices yet</h2>
          <p className="text-muted-foreground">Create your first invoice to bill a client.</p>
          <NewInvoiceButton className="mt-2" />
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
                    <StatusBadge status={displayStatus(invoice.status, invoice.dueDate, today)} />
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
