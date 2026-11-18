import type { Metadata } from "next";
import { BusinessProfileForm } from "@/components/settings/business-profile-form";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getBusinessProfile, getCurrencyOptions } from "@/lib/business-profile";

export const metadata: Metadata = { title: "Settings - Invoza" };

export default async function SettingsPage() {
  const profile = await getBusinessProfile();

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-8 md:px-8">
      <div className="mb-6">
        <h1 className="text-2xl font-semibold tracking-tight">Settings</h1>
        <p className="mt-1 text-muted-foreground">Manage the details that appear on your invoices.</p>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>{profile ? "Business profile" : "Set up your business profile"}</CardTitle>
          <CardDescription>
            These details appear in the &quot;From&quot; section of every invoice.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <BusinessProfileForm profile={profile} currencies={getCurrencyOptions()} />
        </CardContent>
      </Card>
    </div>
  );
}
