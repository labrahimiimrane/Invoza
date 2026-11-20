import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { updateInvoice } from "@/app/(app)/invoices/actions";
import { EditInvoice } from "@/components/invoices/invoice-form";
import { getBusinessProfile, getCurrencyOptions } from "@/lib/business-profile";
import { listClients } from "@/lib/clients";
import { getInvoice } from "@/lib/invoices";
import { documentAppearance, getInvoiceSettings } from "@/lib/invoice-settings";
import { listServices } from "@/lib/services";

export async function generateMetadata({ params }: PageProps<"/invoices/[id]/edit">): Promise<Metadata> {
  const invoice = await getInvoice((await params).id);
  return { title: `${invoice ? `Edit ${invoice.number}` : "Invoice not found"} - Invoza` };
}

export default async function EditInvoicePage({ params }: PageProps<"/invoices/[id]/edit">) {
  const { id } = await params;
  const [invoice, clients, services, profile, settings] = await Promise.all([
    getInvoice(id),
    listClients(),
    listServices(),
    getBusinessProfile(),
    getInvoiceSettings(),
  ]);
  if (!invoice) notFound();

  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-8 md:px-8">
      <div className="mb-6">
        <h1 className="text-2xl font-semibold tracking-tight">Edit invoice {invoice.number}</h1>
        <p className="mt-1 text-muted-foreground break-words">For {invoice.clientName}</p>
      </div>
      {/* Stored snapshot values pre-fill the form, never the current service prices. */}
      <EditInvoice
        clients={clients}
        services={services}
        currencies={getCurrencyOptions()}
        profile={profile}
        defaultTaxRate={settings.defaultTaxRate}
        footerText={settings.footerText}
        appearance={documentAppearance(settings)}
        number={invoice.number}
        savedClient={{
          clientId: invoice.clientId,
          billTo: {
            name: invoice.clientName,
            companyName: invoice.clientCompanyName,
            email: invoice.clientEmail,
            billingAddress: invoice.clientBillingAddress,
          },
        }}
        action={updateInvoice.bind(null, invoice.id)}
        header={{
          clientId: invoice.clientId,
          currency: invoice.currency,
          issueDate: invoice.issueDate,
          paymentTerms: invoice.paymentTermsDays === null ? "" : String(invoice.paymentTermsDays),
          dueDate: invoice.dueDate,
          notes: invoice.notes ?? "",
          paymentInstructions: invoice.paymentInstructions ?? "",
        }}
        discount={{ discountType: invoice.discountType ?? "", discountValue: invoice.discountValue ?? "" }}
        lines={invoice.items.map((item) => ({
          serviceId: item.serviceId ?? "",
          description: item.description,
          quantity: item.quantity,
          unitType: item.unitType ?? "",
          unitPrice: item.unitPrice,
          taxRate: item.taxRate,
        }))}
        cancelHref={`/invoices/${invoice.id}`}
      />
    </div>
  );
}
