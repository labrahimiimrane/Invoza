import type { Metadata } from "next";
import { createBusiness } from "@/app/(app)/businesses/actions";
import { BusinessProfileForm } from "@/components/settings/business-profile-form";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getCurrencyOptions } from "@/lib/business-profile";
import { requireUser } from "@/lib/auth-session";

export const metadata: Metadata = { title: "New business - Invoza" };

export default async function NewBusinessPage() {
  // Works with or without an existing business: this is also a way to add the first.
  await requireUser();

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-8 md:px-8">
      <div className="mb-6">
        <h1 className="text-2xl font-semibold tracking-tight">New business</h1>
        <p className="mt-1 text-muted-foreground">
          Each business has its own clients, services, invoices, estimates, and settings.
        </p>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>Business profile</CardTitle>
          <CardDescription>These details appear in the &quot;From&quot; section of this business&apos;s invoices.</CardDescription>
        </CardHeader>
        <CardContent>
          <BusinessProfileForm profile={null} currencies={getCurrencyOptions()} action={createBusiness} submitLabel="Create business" />
        </CardContent>
      </Card>
    </div>
  );
}
