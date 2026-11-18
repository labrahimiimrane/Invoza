import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeftIcon } from "lucide-react";
import { deleteService, updateService } from "@/app/(app)/services/actions";
import { ConfirmDeleteButton } from "@/components/confirm-delete-button";
import { ServiceForm } from "@/components/services/service-form";
import { Card, CardContent } from "@/components/ui/card";
import { getBusinessProfile } from "@/lib/business-profile";
import { getService } from "@/lib/services";

export async function generateMetadata({ params }: PageProps<"/services/[id]/edit">): Promise<Metadata> {
  const service = await getService((await params).id);
  return { title: `${service ? `Edit ${service.name}` : "Service not found"} - Invoza` };
}

export default async function EditServicePage({ params }: PageProps<"/services/[id]/edit">) {
  const { id } = await params;
  const [service, profile] = await Promise.all([getService(id), getBusinessProfile()]);
  if (!service) notFound();

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-8 md:px-8">
      <Link href="/services" className="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeftIcon className="size-4" aria-hidden />
        Back to services
      </Link>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Edit service</h1>
          <p className="mt-1 break-words text-muted-foreground">{service.name}</p>
        </div>
        <ConfirmDeleteButton
          action={deleteService.bind(null, service.id)}
          title={`Delete ${service.name}?`}
          description="This permanently removes the service. Existing invoices are not affected."
          confirmLabel="Delete service"
        />
      </div>
      <Card>
        <CardContent>
          <ServiceForm
            service={service}
            currency={profile?.currency ?? null}
            action={updateService.bind(null, service.id)}
            submitLabel="Save changes"
          />
        </CardContent>
      </Card>
    </div>
  );
}
