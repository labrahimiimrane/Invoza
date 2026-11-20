import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeftIcon, CopyIcon, PencilIcon } from "lucide-react";
import { deleteInvoice, updateInvoiceStatus } from "@/app/(app)/invoices/actions";
import { ConfirmDeleteButton } from "@/components/confirm-delete-button";
import { InvoiceDocument, discountLabel } from "@/components/invoices/invoice-document";
import { PrintButton } from "@/components/invoices/print-button";
import { InvoiceStatusForm } from "@/components/invoices/invoice-status-form";
import { PaymentsCard } from "@/components/invoices/payments-card";
import { StatusBadge } from "@/components/invoices/status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { getBusinessProfile } from "@/lib/business-profile";
import { deriveStatus, todayUTC } from "@/lib/invoice-status";
import { paymentTermsLabel } from "@/lib/invoice-fields";
import { getInvoice } from "@/lib/invoices";
import { documentAppearance, getInvoiceSettings } from "@/lib/invoice-settings";
import { formatDate } from "@/lib/utils";

export async function generateMetadata({ params }: PageProps<"/invoices/[id]">): Promise<Metadata> {
  const invoice = await getInvoice((await params).id);
  return { title: `${invoice?.number ?? "Invoice not found"} - Invoza` };
}

export default async function InvoicePage({ params }: PageProps<"/invoices/[id]">) {
  const { id } = await params;
  const [invoice, profile, settings] = await Promise.all([getInvoice(id), getBusinessProfile(), getInvoiceSettings()]);
  if (!invoice) notFound();
  // Read the clock only after the data reads (cacheComponents prerender rule).
  const today = todayUTC();
  const status = deriveStatus({ ...invoice, today });
  const paymentCount = invoice.payments.length;

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-8 md:px-8 print:max-w-none print:p-0">
      <Link href="/invoices" className="mb-4 inline-flex print:hidden items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeftIcon className="size-4" aria-hidden />
        Back to invoices
      </Link>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4 print:hidden">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight break-words">Invoice {invoice.number}</h1>
          <div className="mt-2">
            <StatusBadge status={status} />
          </div>
          {invoice.sourceEstimate && (
            <p className="mt-2 text-sm text-muted-foreground">
              From estimate{" "}
              <Link href={`/estimates/${invoice.sourceEstimate.id}`} className="font-medium text-foreground underline underline-offset-4">
                {invoice.sourceEstimate.number}
              </Link>
            </p>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <PrintButton />
          <Button variant="outline" asChild>
            <Link href={`/invoices/${invoice.id}/edit`}>
              <PencilIcon />
              Edit
            </Link>
          </Button>
          <Button variant="outline" asChild>
            <Link href={`/invoices/new?from=${invoice.id}`}>
              <CopyIcon />
              Duplicate
            </Link>
          </Button>
          <ConfirmDeleteButton
            action={deleteInvoice.bind(null, invoice.id)}
            title={`Delete invoice ${invoice.number}?`}
            description={
              paymentCount === 0
                ? "This permanently removes the invoice and its line items. This can't be undone."
                : `This permanently removes the invoice, its line items and its ${paymentCount} ${paymentCount === 1 ? "payment" : "payments"}. This can't be undone.`
            }
            confirmLabel="Delete invoice"
          />
        </div>
      </div>

      <div className="grid gap-6">
        <Card className="print:hidden">
          <CardContent>
            <InvoiceStatusForm
              action={updateInvoiceStatus.bind(null, invoice.id)}
              // The derived status, so the picker matches the badge above.
              current={status}
              hint={
                status === "OVERDUE"
                  ? `Due ${formatDate(invoice.dueDate)}. Overdue while a balance remains.`
                  : "Paid, partially paid and overdue are set automatically from payments and the due date."
              }
            />
          </CardContent>
        </Card>

        <PaymentsCard invoice={invoice} today={today} />

        <InvoiceDocument
          data={{
            number: invoice.number,
            issueDate: invoice.issueDate,
            dueDate: invoice.dueDate,
            paymentTerms: invoice.paymentTermsDays === null ? null : paymentTermsLabel(invoice.paymentTermsDays),
            currency: invoice.currency,
            from: profile,
            billTo: {
              name: invoice.clientName,
              companyName: invoice.clientCompanyName,
              email: invoice.clientEmail,
              billingAddress: invoice.clientBillingAddress,
            },
            lines: invoice.items.map((item) => ({ key: item.id, ...item })),
            subtotal: invoice.subtotal,
            discount:
              invoice.discountType && invoice.discountValue
                ? { label: discountLabel(invoice.discountType, invoice.discountValue), amount: invoice.discountTotal }
                : null,
            taxTotal: invoice.taxTotal,
            total: invoice.total,
            notes: invoice.notes,
            paymentInstructions: invoice.paymentInstructions,
            footerText: settings.footerText,
            appearance: documentAppearance(settings),
          }}
        />
      </div>
    </div>
  );
}
