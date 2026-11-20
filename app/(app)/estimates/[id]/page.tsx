import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeftIcon, FileOutputIcon, PencilIcon } from "lucide-react";
import { deleteEstimate, updateEstimateStatus } from "@/app/(app)/estimates/actions";
import { ConfirmDeleteButton } from "@/components/confirm-delete-button";
import { EstimateStatusForm } from "@/components/estimates/estimate-status-form";
import { EstimateStatusBadge } from "@/components/estimates/status-badge";
import { InvoiceDocument, discountLabel } from "@/components/invoices/invoice-document";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { getBusinessProfile } from "@/lib/business-profile";
import { deriveEstimateStatus, estimateConversionBlock } from "@/lib/estimate-status";
import { getEstimate } from "@/lib/estimates";
import { documentAppearance, getInvoiceSettings } from "@/lib/invoice-settings";
import { todayUTC } from "@/lib/invoice-status";
import { formatDate } from "@/lib/utils";

export async function generateMetadata({ params }: PageProps<"/estimates/[id]">): Promise<Metadata> {
  const estimate = await getEstimate((await params).id);
  return { title: `${estimate ? `Estimate ${estimate.number}` : "Estimate not found"} - Invoza` };
}

export default async function EstimatePage({ params }: PageProps<"/estimates/[id]">) {
  const { id } = await params;
  // getEstimate is scoped to the session user, so another user's estimate is a miss.
  const [estimate, profile, settings] = await Promise.all([getEstimate(id), getBusinessProfile(), getInvoiceSettings()]);
  if (!estimate) notFound();
  // Read the clock only after the data reads (cacheComponents prerender rule).
  const status = deriveEstimateStatus({ ...estimate, today: todayUTC() });
  const conversion = estimateConversionBlock(estimate);

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-8 md:px-8">
      <Link href="/estimates" className="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeftIcon className="size-4" aria-hidden />
        Back to estimates
      </Link>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight break-words">Estimate {estimate.number}</h1>
          <div className="mt-2">
            <EstimateStatusBadge status={status} />
          </div>
          {estimate.invoice && (
            <p className="mt-2 text-sm text-muted-foreground">
              Converted to invoice{" "}
              <Link href={`/invoices/${estimate.invoice.id}`} className="font-medium text-foreground underline underline-offset-4">
                {estimate.invoice.number}
              </Link>
            </p>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          {conversion === null && (
            <Button asChild>
              <Link href={`/invoices/new?estimate=${estimate.id}`}>
                <FileOutputIcon />
                Convert to invoice
              </Link>
            </Button>
          )}
          <Button variant="outline" asChild>
            <Link href={`/estimates/${estimate.id}/edit`}>
              <PencilIcon />
              Edit
            </Link>
          </Button>
          <ConfirmDeleteButton
            action={deleteEstimate.bind(null, estimate.id)}
            title={`Delete estimate ${estimate.number}?`}
            description={`This permanently removes the estimate and its line items. This can't be undone.${
              estimate.invoice ? ` The linked invoice ${estimate.invoice.number} is kept.` : ""
            }`}
            confirmLabel="Delete estimate"
          />
        </div>
      </div>

      <div className="grid gap-6">
        <Card>
          <CardContent>
            <EstimateStatusForm
              action={updateEstimateStatus.bind(null, estimate.id)}
              current={estimate.status}
              hint={
                status === "EXPIRED"
                  ? `Expired ${formatDate(estimate.expiryDate)}. Mark it Accepted or Declined, or edit the expiry date.`
                  : "Draft and Sent estimates show as Expired once their expiry date has passed."
              }
            />
          </CardContent>
        </Card>

        <InvoiceDocument
          data={{
            kind: "estimate",
            number: estimate.number,
            issueDate: estimate.issueDate,
            dueDate: estimate.expiryDate,
            paymentTerms: null,
            currency: estimate.currency,
            from: profile,
            billTo: {
              name: estimate.clientName,
              companyName: estimate.clientCompanyName,
              email: estimate.clientEmail,
              billingAddress: estimate.clientBillingAddress,
            },
            lines: estimate.items.map((item) => ({ key: item.id, ...item })),
            subtotal: estimate.subtotal,
            discount:
              estimate.discountType && estimate.discountValue
                ? { label: discountLabel(estimate.discountType, estimate.discountValue), amount: estimate.discountTotal }
                : null,
            taxTotal: estimate.taxTotal,
            total: estimate.total,
            notes: estimate.notes,
            paymentInstructions: null,
            footerText: settings.footerText,
            appearance: documentAppearance(settings),
          }}
        />
      </div>
    </div>
  );
}
