import type { Metadata } from "next";
import Link from "next/link";
import { NewInvoice } from "@/components/invoices/invoice-form";
import { Button } from "@/components/ui/button";
import { getCurrencyOptions } from "@/lib/business-profile";
import { isValidId } from "@/lib/form";
import { duplicateFormValues, getInvoice, getInvoiceFormData } from "@/lib/invoices";

type Props = PageProps<"/invoices/new">;

// `?from=<id>` opens the form pre-filled with a copy of that invoice.
async function fromId(searchParams: Props["searchParams"]): Promise<string | null> {
  const from = (await searchParams).from;
  return typeof from === "string" ? from : null;
}

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  return { title: `${(await fromId(searchParams)) === null ? "New invoice" : "Duplicate invoice"} - Invoza` };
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
  const from = await fromId(searchParams);
  const [{ profile, clients, services, defaultTaxRate, headerDefaults, footerText }, source] = await Promise.all([
    getInvoiceFormData(),
    // getInvoice is scoped to the session user, so another user's invoice is a miss.
    from !== null && isValidId(from) ? getInvoice(from) : null,
  ]);
  // Read the clock only after the data reads (cacheComponents prerender rule).
  const today = new Date().toISOString().slice(0, 10);

  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-8 md:px-8">
      <div className="mb-6">
        <h1 className="text-2xl font-semibold tracking-tight break-words">
          {source ? `Duplicate invoice ${source.number}` : "New invoice"}
        </h1>
        <p className="mt-1 text-muted-foreground">
          {source ? "Edit the copy, then save it as a new invoice." : "Bill a client for one or more items."}
        </p>
      </div>
      {from !== null && !source && (
        <p role="status" className="mb-6 rounded-xl border bg-muted px-4 py-3 text-sm text-muted-foreground">
          The invoice to duplicate wasn&apos;t found. Start a new invoice below.
        </p>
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
          today={today}
          headerDefaults={headerDefaults}
          initial={source ? duplicateFormValues(source, today) : undefined}
        />
      )}
    </div>
  );
}
