import type { Metadata } from "next";
import { createService } from "@/app/(app)/services/actions";
import { ServiceForm } from "@/components/services/service-form";
import { Card, CardContent } from "@/components/ui/card";
import { getBusinessProfile } from "@/lib/business-profile";
import { requireBusiness } from "@/lib/business-session";

export const metadata: Metadata = { title: "New service - Invoza" };

export default async function NewServicePage() {
  // A service belongs to a business; without one, the user is sent to Settings.
  await requireBusiness();
  const profile = await getBusinessProfile();

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-8 md:px-8">
      <div className="mb-6">
        <h1 className="text-2xl font-semibold tracking-tight">New service</h1>
        <p className="mt-1 text-muted-foreground">Its name, price, and tax rate fill invoice lines when you pick it.</p>
      </div>
      <Card>
        <CardContent>
          <ServiceForm service={null} currency={profile?.currency ?? null} action={createService} submitLabel="Create service" />
        </CardContent>
      </Card>
    </div>
  );
}
