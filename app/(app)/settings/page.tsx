import type { Metadata } from "next";
import { BusinessProfileForm } from "@/components/settings/business-profile-form";
import { LogoForm } from "@/components/settings/logo-form";
import { InvoiceSettingsForm } from "@/components/settings/invoice-settings-form";
import { BrandingForm } from "@/components/settings/branding-form";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getBusinessProfile, getCurrencyOptions } from "@/lib/business-profile";
import { documentAppearance, getInvoiceSettings } from "@/lib/invoice-settings";

export const metadata: Metadata = { title: "Settings - Invoza" };

export default async function SettingsPage() {
  const profile = await getBusinessProfile();
  // Invoice settings belong to a business, so they appear once the first one exists.
  const invoiceSettings = profile ? await getInvoiceSettings() : null;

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
        <CardContent className="grid gap-6">
          {profile && <LogoForm logoUrl={profile.logoUrl} hasProfile />}
          <BusinessProfileForm profile={profile} currencies={getCurrencyOptions()} />
        </CardContent>
      </Card>
      {invoiceSettings && (
        <Card className="mt-6">
          <CardHeader>
            <CardTitle>Invoice settings</CardTitle>
            <CardDescription>Numbering, defaults for new invoices, the document template, and the footer printed on every invoice.</CardDescription>
          </CardHeader>
          <CardContent>
            <InvoiceSettingsForm settings={invoiceSettings} />
          </CardContent>
        </Card>
      )}
      {invoiceSettings && (
        <Card className="mt-6">
          <CardHeader>
            <CardTitle>Branding</CardTitle>
            <CardDescription>The accent color, font, logo placement and titles of your invoices and estimates.</CardDescription>
          </CardHeader>
          <CardContent>
            <BrandingForm branding={documentAppearance(invoiceSettings)} />
          </CardContent>
        </Card>
      )}
    </div>
  );
}
