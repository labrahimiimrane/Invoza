import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeftIcon, FileTextIcon, PencilIcon, PlusIcon } from "lucide-react";
import { deleteClient } from "@/app/(app)/clients/actions";
import { ConfirmDeleteButton } from "@/components/confirm-delete-button";
import { StatusBadge } from "@/components/invoices/status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { getClient, type ClientDTO } from "@/lib/clients";
import { summarizeInvoiced } from "@/lib/invoice-stats";
import { deriveStatus, todayUTC } from "@/lib/invoice-status";
import { listInvoices } from "@/lib/invoices";
import { formatMoney } from "@/lib/money";
import { formatDate } from "@/lib/utils";

export async function generateMetadata({ params }: PageProps<"/clients/[id]">): Promise<Metadata> {
  const client = await getClient((await params).id);
  return { title: `${client?.name ?? "Client not found"} - Invoza` };
}

const DETAILS: { field: Exclude<keyof ClientDTO, "id">; label: string }[] = [
  { field: "companyName", label: "Company" },
  { field: "email", label: "Email" },
  { field: "phone", label: "Phone" },
  { field: "billingAddress", label: "Billing address" },
];

export default async function ClientPage({ params }: PageProps<"/clients/[id]">) {
  const client = await getClient((await params).id);
  if (!client) notFound();
  const invoices = await listInvoices({ clientId: client.id });
  // Read the clock only after the data reads (cacheComponents prerender rule).
  const today = todayUTC();
  const invoiced = summarizeInvoiced(invoices);

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-8 md:px-8">
      <Link href="/clients" className="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeftIcon className="size-4" aria-hidden />
        Back to clients
      </Link>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <h1 className="text-2xl font-semibold tracking-tight break-words">{client.name}</h1>
        <div className="flex gap-2">
          <Button variant="outline" asChild>
            <Link href={`/clients/${client.id}/edit`}>
              <PencilIcon />
              Edit
            </Link>
          </Button>
          <ConfirmDeleteButton
            action={deleteClient.bind(null, client.id)}
            title={`Delete ${client.name}?`}
            description={"This permanently removes the client. This can't be undone."}
            confirmLabel="Delete client"
          />
        </div>
      </div>
      <Card>
        <CardContent>
          <dl className="grid gap-5 sm:grid-cols-2">
            {DETAILS.map(({ field, label }) => (
              <div key={field} className={field === "billingAddress" ? "sm:col-span-2" : undefined}>
                <dt className="text-sm text-muted-foreground">{label}</dt>
                <dd className="mt-1 break-words whitespace-pre-line">
                  {client[field] ?? <span className="text-muted-foreground">Not provided</span>}
                </dd>
              </div>
            ))}
          </dl>
        </CardContent>
      </Card>

      <Card className="mt-6">
        <CardHeader>
          <h2 className="text-sm font-medium text-muted-foreground">Total invoiced</h2>
        </CardHeader>
        <CardContent className="grid gap-1">
          {invoiced.totals.length === 0 ? (
            <p className="text-muted-foreground">Nothing invoiced yet</p>
          ) : (
            // One line per currency; amounts in different currencies are never added together.
            invoiced.totals.map(({ currency, amount }) => (
              <p key={currency} className="text-2xl font-semibold tabular-nums">
                {formatMoney(amount, currency)}
              </p>
            ))
          )}
          {invoiced.count > 0 && (
            <p className="text-sm text-muted-foreground">
              {invoiced.count} invoice{invoiced.count === 1 ? "" : "s"}, excluding drafts and cancelled
            </p>
          )}
        </CardContent>
      </Card>

      <section className="mt-6 grid gap-3">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h2 className="text-lg font-semibold">Invoice history</h2>
          {invoices.length > 0 && (
            <Link
              href={`/invoices?client=${encodeURIComponent(client.id)}`}
              className="text-sm text-muted-foreground hover:text-foreground hover:underline"
            >
              View in invoices
            </Link>
          )}
        </div>
        {invoices.length === 0 ? (
          <div className="grid justify-items-center gap-2 rounded-xl border bg-card px-6 py-12 text-center">
            <FileTextIcon className="size-8 text-muted-foreground" aria-hidden />
            <p className="font-semibold">No invoices for this client yet</p>
            <Button asChild className="mt-2">
              <Link href="/invoices/new">
                <PlusIcon />
                New invoice
              </Link>
            </Button>
          </div>
        ) : (
          <div className="rounded-xl border bg-card">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="px-4">Number</TableHead>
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
      </section>
    </div>
  );
}
