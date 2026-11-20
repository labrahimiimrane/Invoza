import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { updateEstimate } from "@/app/(app)/estimates/actions";
import { EditEstimate } from "@/components/estimates/estimate-form";
import { getBusinessProfile, getCurrencyOptions } from "@/lib/business-profile";
import { listClients } from "@/lib/clients";
import { estimateFormValues, getEstimate } from "@/lib/estimates";
import { documentAppearance, getInvoiceSettings } from "@/lib/invoice-settings";
import { listServices } from "@/lib/services";

export async function generateMetadata({ params }: PageProps<"/estimates/[id]/edit">): Promise<Metadata> {
  const estimate = await getEstimate((await params).id);
  return { title: `${estimate ? `Edit ${estimate.number}` : "Estimate not found"} - Invoza` };
}

export default async function EditEstimatePage({ params }: PageProps<"/estimates/[id]/edit">) {
  const { id } = await params;
  // getEstimate is scoped to the session user, so another user's estimate is a miss.
  const [estimate, clients, services, profile, settings] = await Promise.all([
    getEstimate(id),
    listClients(),
    listServices(),
    getBusinessProfile(),
    getInvoiceSettings(),
  ]);
  if (!estimate) notFound();

  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-8 md:px-8">
      <div className="mb-6">
        <h1 className="text-2xl font-semibold tracking-tight">Edit estimate {estimate.number}</h1>
        <p className="mt-1 text-muted-foreground break-words">For {estimate.clientName}</p>
      </div>
      {/* Stored snapshot values pre-fill the form, never the current service prices. */}
      <EditEstimate
        clients={clients}
        services={services}
        currencies={getCurrencyOptions()}
        profile={profile}
        defaultTaxRate={settings.defaultTaxRate}
        footerText={settings.footerText}
        appearance={documentAppearance(settings)}
        number={estimate.number}
        savedClient={{
          clientId: estimate.clientId,
          billTo: {
            name: estimate.clientName,
            companyName: estimate.clientCompanyName,
            email: estimate.clientEmail,
            billingAddress: estimate.clientBillingAddress,
          },
        }}
        action={updateEstimate.bind(null, estimate.id)}
        initial={estimateFormValues(estimate)}
        cancelHref={`/estimates/${estimate.id}`}
      />
    </div>
  );
}
