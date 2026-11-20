import type { Metadata } from "next";
import type { ReactNode } from "react";
import Link from "next/link";
import { NewInvoice } from "@/components/invoices/invoice-form";
import { Button } from "@/components/ui/button";
import { getCurrencyOptions } from "@/lib/business-profile";
import { estimateConversionBlock } from "@/lib/estimate-status";
import { getEstimate } from "@/lib/estimates";
import { isValidId } from "@/lib/form";
import { duplicateFormValues, estimateInvoiceFormValues, getInvoice, getInvoiceFormData } from "@/lib/invoices";

type Props = PageProps<"/invoices/new">;

// `?estimate=<id>` converts that estimate; otherwise `?from=<id>` opens the form
// pre-filled with a copy of that invoice. `estimate` takes precedence.
async function sources(searchParams: Props["searchParams"]) {
  const { estimate, from } = await searchParams;
  if (typeof estimate === "string") return { estimateId: estimate, from: null };
  return { estimateId: null, from: typeof from === "string" ? from : null };
}

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const { estimateId, from } = await sources(searchParams);
  const title = estimateId !== null ? "Convert estimate" : from !== null ? "Duplicate invoice" : "New invoice";
  return { title: `${title} - Invoza` };
}

function Notice({ children }: { children: ReactNode }) {
  return (
    <p role="status" className="mb-6 rounded-xl border bg-muted px-4 py-3 text-sm text-muted-foreground">
      {children}
    </p>
  );
}

function Prerequisite({ title, body, href, cta }: { title: string; body: string; href: string; cta: string }) {
  return (
    <div className="rounded-xl border bg-card p-6">
      <h2 className="text-lg font-semibold">{title}</h2>
      <p className="mt-1 text-muted-foreground">{body}</p>
      <Button className="mt-4" asChild>
        <Link href={href}>{cta}</Link>
      </Button>
    </div>
  );
}

export default async function NewInvoicePage({ searchParams }: Props) {
  const { estimateId, from } = await sources(searchParams);
  const [{ profile, clients, services, defaultTaxRate, headerDefaults, footerText, appearance }, source, estimate] =
    await Promise.all([
      getInvoiceFormData(),
      // Both loaders are scoped to the session user, so another user's record is a miss.
      from !== null && isValidId(from) ? getInvoice(from) : null,
      estimateId !== null ? getEstimate(estimateId) : null,
    ]);
  // Read the clock only after the data reads (cacheComponents prerender rule).
  const today = new Date().toISOString().slice(0, 10);
  const block = estimate ? estimateConversionBlock(estimate) : null;
  // Only a convertible estimate pre-fills the form; any other case starts blank.
  const converting = estimate && !block ? estimate : null;
  const initial = converting
    ? estimateInvoiceFormValues(converting, today, headerDefaults)
    : source
      ? duplicateFormValues(source, today)
      : undefined;

  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-8 md:px-8">
      <div className="mb-6">
        <h1 className="text-2xl font-semibold tracking-tight break-words">
          {converting
            ? `Convert estimate ${converting.number}`
            : source
              ? `Duplicate invoice ${source.number}`
              : "New invoice"}
        </h1>
        <p className="mt-1 text-muted-foreground">
          {converting
            ? "Review the details, then save it as an invoice."
            : source
              ? "Edit the copy, then save it as a new invoice."
              : "Bill a client for one or more items."}
        </p>
      </div>
      {from !== null && !source && <Notice>The invoice to duplicate wasn&apos;t found. Start a new invoice below.</Notice>}
      {estimateId !== null && !estimate && (
        <Notice>The estimate to convert wasn&apos;t found. Start a new invoice below.</Notice>
      )}
      {estimate && block?.reason === "NOT_ACCEPTED" && (
        <Notice>
          Only accepted estimates can be converted. Mark{" "}
          <Link href={`/estimates/${estimate.id}`} className="font-medium text-foreground underline underline-offset-4">
            estimate {estimate.number}
          </Link>{" "}
          as Accepted first.
        </Notice>
      )}
      {estimate && block?.reason === "CONVERTED" && (
        <Notice>
          Estimate {estimate.number} was already converted to invoice{" "}
          <Link href={`/invoices/${block.invoice.id}`} className="font-medium text-foreground underline underline-offset-4">
            {block.invoice.number}
          </Link>
          .
        </Notice>
      )}
      {!profile ? (
        <Prerequisite
          title="Set up your business profile first"
          body="Invoices show your business details in the “From” section and use your currency."
          href="/settings"
          cta="Go to Settings"
        />
      ) : clients.length === 0 ? (
        <Prerequisite
          title="Add a client first"
          body="Every invoice is billed to a client."
          href="/clients/new"
          cta="New client"
        />
      ) : (
        <NewInvoice
          clients={clients}
          services={services}
          currencies={getCurrencyOptions()}
          defaultCurrency={profile.currency}
          profile={profile}
          defaultTaxRate={defaultTaxRate}
          footerText={footerText}
          appearance={appearance}
          today={today}
          headerDefaults={headerDefaults}
          initial={initial}
          sourceEstimateId={converting?.id}
        />
      )}
    </div>
  );
}
