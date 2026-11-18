import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeftIcon, PencilIcon } from "lucide-react";
import { deleteInvoice, updateInvoiceStatus } from "@/app/(app)/invoices/actions";
import { ConfirmDeleteButton } from "@/components/confirm-delete-button";
import { InvoiceStatusForm } from "@/components/invoices/invoice-status-form";
import { StatusBadge } from "@/components/invoices/status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { displayStatus, todayUTC } from "@/lib/invoice-status";
import { getInvoice } from "@/lib/invoices";
import { formatMoney, formatPercent } from "@/lib/money";
import { formatDate } from "@/lib/utils";

export async function generateMetadata({ params }: PageProps<"/invoices/[id]">): Promise<Metadata> {
  const invoice = await getInvoice((await params).id);
  return { title: `${invoice?.number ?? "Invoice not found"} - Invoza` };
}

const missing = <span className="text-muted-foreground">Not provided</span>;

export default async function InvoicePage({ params }: PageProps<"/invoices/[id]">) {
  const invoice = await getInvoice((await params).id);
  if (!invoice) notFound();
  // Read the clock only after the data reads (cacheComponents prerender rule).
  const status = displayStatus(invoice.status, invoice.dueDate, todayUTC());
  const money = (amount: string) => formatMoney(amount, invoice.currency);

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-8 md:px-8">
      <Link href="/invoices" className="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeftIcon className="size-4" aria-hidden />
        Back to invoices
      </Link>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight break-words">Invoice {invoice.number}</h1>
          <div className="mt-2">
            <StatusBadge status={status} />
          </div>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" asChild>
            <Link href={`/invoices/${invoice.id}/edit`}>
              <PencilIcon />
              Edit
            </Link>
          </Button>
          <ConfirmDeleteButton
            action={deleteInvoice.bind(null, invoice.id)}
            title={`Delete invoice ${invoice.number}?`}
            description={"This permanently removes the invoice and its line items. This can't be undone."}
            confirmLabel="Delete invoice"
          />
        </div>
      </div>

      <div className="grid gap-6">
        <Card>
          <CardContent>
            <InvoiceStatusForm
              action={updateInvoiceStatus.bind(null, invoice.id)}
              // A legacy stored OVERDUE row starts the picker at Unpaid.
              status={invoice.status === "OVERDUE" ? "UNPAID" : invoice.status}
              hint={status === "OVERDUE" ? `Due ${formatDate(invoice.dueDate)}. Overdue while unpaid.` : undefined}
            />
          </CardContent>
        </Card>

        <Card>
          <CardContent>
            <dl className="grid gap-5 sm:grid-cols-2">
              <div>
                <dt className="text-sm text-muted-foreground">Issue date</dt>
                <dd className="mt-1">{formatDate(invoice.issueDate)}</dd>
              </div>
              <div>
                <dt className="text-sm text-muted-foreground">Due date</dt>
                <dd className="mt-1">{formatDate(invoice.dueDate)}</dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-sm text-muted-foreground">Bill to</dt>
                <dd className="mt-1 grid gap-0.5 break-words">
                  <span className="font-medium">{invoice.clientName}</span>
                  {invoice.clientCompanyName && <span>{invoice.clientCompanyName}</span>}
                  {invoice.clientEmail && <span>{invoice.clientEmail}</span>}
                  {invoice.clientBillingAddress && (
                    <span className="whitespace-pre-line">{invoice.clientBillingAddress}</span>
                  )}
                </dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-sm text-muted-foreground">Notes</dt>
                <dd className="mt-1 break-words whitespace-pre-line">{invoice.notes ?? missing}</dd>
              </div>
            </dl>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Line items</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-6">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Description</TableHead>
                  <TableHead className="text-right">Qty</TableHead>
                  <TableHead className="text-right">Unit price</TableHead>
                  <TableHead className="text-right">Tax</TableHead>
                  <TableHead className="text-right">Amount</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {invoice.items.map((item) => (
                  <TableRow key={item.id}>
                    <TableCell className="min-w-48 break-words whitespace-normal">{item.description}</TableCell>
                    <TableCell className="text-right tabular-nums">{item.quantity}</TableCell>
                    <TableCell className="text-right tabular-nums">{money(item.unitPrice)}</TableCell>
                    <TableCell className="text-right tabular-nums">{formatPercent(item.taxRate)}</TableCell>
                    <TableCell className="text-right tabular-nums">{money(item.lineTotal)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            <dl className="grid grid-cols-[1fr_auto] gap-x-6 gap-y-1.5 border-t pt-4 text-sm sm:ml-auto sm:w-72">
              <dt className="text-muted-foreground">Subtotal</dt>
              <dd className="text-right tabular-nums">{money(invoice.subtotal)}</dd>
              <dt className="text-muted-foreground">Tax</dt>
              <dd className="text-right tabular-nums">{money(invoice.taxTotal)}</dd>
              <dt className="text-base font-semibold">Total</dt>
              <dd className="text-right text-base font-semibold tabular-nums">{money(invoice.total)}</dd>
            </dl>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
