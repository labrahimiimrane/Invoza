"use client";

import { useActionState, useEffect, useRef } from "react";
import { saveBusinessProfile } from "@/app/(app)/settings/actions";
import type {
  BusinessProfileDTO,
  ProfileField,
  SaveBusinessProfileResult,
} from "@/lib/business-profile";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

const FIELD_ORDER: ProfileField[] = ["name", "email", "phone", "website", "taxId", "address", "currency"];

type Props = {
  profile: BusinessProfileDTO | null;
  currencies: { code: string; label: string }[];
  // Defaults to saving the active business; New business passes createBusiness,
  // which redirects on success.
  action?: (prevState: SaveBusinessProfileResult | null, formData: FormData) => Promise<SaveBusinessProfileResult>;
  submitLabel?: string;
};

export function BusinessProfileForm({ profile, currencies, action = saveBusinessProfile, submitLabel }: Props) {
  const [state, formAction, pending] = useActionState<SaveBusinessProfileResult | null, FormData>(action, null);
  const formRef = useRef<HTMLFormElement>(null);

  const saved = state?.success ? state.data : profile;
  const failed = state && !state.success ? state : null;
  const fieldErrors = failed?.fieldErrors ?? {};
  const value = (field: ProfileField) => failed?.values?.[field] ?? saved?.[field] ?? "";

  useEffect(() => {
    if (!failed?.fieldErrors) return;
    const first = FIELD_ORDER.find((field) => failed.fieldErrors?.[field]);
    if (first) formRef.current?.querySelector<HTMLElement>(`#${first}`)?.focus();
  }, [failed]);

  const errorProps = (field: ProfileField) =>
    fieldErrors[field]
      ? { "aria-invalid": true, "aria-describedby": `${field}-error` }
      : {};

  const fieldError = (field: ProfileField) =>
    fieldErrors[field] ? (
      <p id={`${field}-error`} className="text-sm text-destructive">
        {fieldErrors[field]}
      </p>
    ) : null;

  return (
    <form ref={formRef} action={formAction} noValidate className="grid gap-5">
      {failed && !failed.fieldErrors && (
        <p role="alert" className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {failed.error}
        </p>
      )}

      <div className="grid gap-2">
        <Label htmlFor="name">Business name</Label>
        <Input id="name" name="name" defaultValue={value("name")} autoComplete="organization" required {...errorProps("name")} />
        {fieldError("name")}
      </div>

      <div className="grid items-start gap-5 sm:grid-cols-2">
        <div className="grid gap-2">
          <Label htmlFor="email">
            Email <span className="font-normal text-muted-foreground">(optional)</span>
          </Label>
          <Input id="email" name="email" type="email" defaultValue={value("email")} autoComplete="email" {...errorProps("email")} />
          {fieldError("email")}
        </div>
        <div className="grid gap-2">
          <Label htmlFor="phone">
            Phone <span className="font-normal text-muted-foreground">(optional)</span>
          </Label>
          <Input id="phone" name="phone" type="tel" defaultValue={value("phone")} autoComplete="tel" {...errorProps("phone")} />
          {fieldError("phone")}
        </div>
      </div>

      <div className="grid items-start gap-5 sm:grid-cols-2">
        <div className="grid gap-2">
          <Label htmlFor="website">
            Website <span className="font-normal text-muted-foreground">(optional)</span>
          </Label>
          <Input id="website" name="website" defaultValue={value("website")} autoComplete="url" {...errorProps("website")} />
          {fieldError("website")}
        </div>
        <div className="grid gap-2">
          <Label htmlFor="taxId">
            Tax ID <span className="font-normal text-muted-foreground">(optional)</span>
          </Label>
          <Input id="taxId" name="taxId" defaultValue={value("taxId")} autoComplete="off" {...errorProps("taxId")} />
          {fieldError("taxId")}
        </div>
      </div>

      <div className="grid gap-2">
        <Label htmlFor="address">
          Address <span className="font-normal text-muted-foreground">(optional)</span>
        </Label>
        <Textarea id="address" name="address" rows={3} defaultValue={value("address")} autoComplete="street-address" {...errorProps("address")} />
        {fieldError("address")}
      </div>

      <div className="grid gap-2 sm:max-w-xs">
        <Label htmlFor="currency">Currency</Label>
        {/* React resets the form after every action, and a <select> only applies
            defaultValue on mount, so remount it whenever the value to show changes. */}
        <select
          key={value("currency")}
          id="currency"
          name="currency"
          defaultValue={value("currency")}
          className="h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-base outline-none transition-colors focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 md:text-sm dark:bg-input/30"
          {...errorProps("currency")}
        >
          <option value="" disabled>
            Choose a currency
          </option>
          {currencies.map(({ code, label }) => (
            <option key={code} value={code}>
              {label}
            </option>
          ))}
        </select>
        <p className="text-sm text-muted-foreground">Used as the default for new invoices.</p>
        {fieldError("currency")}
      </div>

      <div className="flex items-center gap-3">
        <Button type="submit" disabled={pending}>
          {pending ? "Saving..." : (submitLabel ?? (profile || state?.success ? "Save changes" : "Save profile"))}
        </Button>
        <p role="status" className="text-sm text-muted-foreground">
          {state?.success && !pending ? "Profile saved" : ""}
        </p>
      </div>
    </form>
  );
}
