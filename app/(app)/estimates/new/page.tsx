import type { Metadata } from "next";
import Link from "next/link";
import { NewEstimate } from "@/components/estimates/estimate-form";
import { Button } from "@/components/ui/button";
import { getCurrencyOptions } from "@/lib/business-profile";
import { getInvoiceFormData } from "@/lib/invoices";

export const metadata: Metadata = { title: "New estimate - Invoza" };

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

export default async function NewEstimatePage() {
  const { profile, clients, services, defaultTaxRate, footerText, appearance } = await getInvoiceFormData();
  // Read the clock only after the data reads (cacheComponents prerender rule).
  const today = new Date().toISOString().slice(0, 10);

  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-8 md:px-8">
      <div className="mb-6">
        <h1 className="text-2xl font-semibold tracking-tight">New estimate</h1>
        <p className="mt-1 text-muted-foreground">Quote a client for one or more items.</p>
      </div>
      {!profile ? (
        <Prerequisite
          title="Set up your business profile first"
          body="Estimates show your business details in the “From” section and use your currency."
          href="/settings"
          cta="Go to Settings"
        />
      ) : clients.length === 0 ? (
        <Prerequisite title="Add a client first" body="Every estimate is for a client." href="/clients/new" cta="New client" />
      ) : (
        <NewEstimate
          clients={clients}
          services={services}
          currencies={getCurrencyOptions()}
          defaultCurrency={profile.currency}
          profile={profile}
          defaultTaxRate={defaultTaxRate}
          footerText={footerText}
          appearance={appearance}
          today={today}
        />
      )}
    </div>
  );
}
