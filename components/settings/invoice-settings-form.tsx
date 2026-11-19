"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { saveInvoiceSettings } from "@/app/(app)/settings/actions";
import { formatInvoiceNumber, formatQuantity } from "@/lib/invoice-fields";
import type { InvoiceSettingsDTO, InvoiceSettingsField, SaveInvoiceSettingsResult } from "@/lib/invoice-settings";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const FIELD_ORDER: InvoiceSettingsField[] = ["numberPrefix", "nextNumber", "defaultTaxRate"];

export function InvoiceSettingsForm({ settings }: { settings: InvoiceSettingsDTO }) {
  const [state, formAction, pending] = useActionState<SaveInvoiceSettingsResult | null, FormData>(
    saveInvoiceSettings,
    null,
  );
  // Controlled, so the "Next invoice number" hint follows typing and the values
  // survive React's post-action form reset.
  const [values, setValues] = useState<Record<InvoiceSettingsField, string>>({
    numberPrefix: settings.numberPrefix,
    nextNumber: String(settings.nextNumber),
    // The DTO holds "20.00"; the field shows it trimmed, the way it is usually typed ("20").
    defaultTaxRate: settings.defaultTaxRate ? formatQuantity(settings.defaultTaxRate) : "",
  });
  const formRef = useRef<HTMLFormElement>(null);

  const failed = state && !state.success ? state : null;
  const fieldErrors = failed?.fieldErrors ?? {};

  useEffect(() => {
    if (!failed?.fieldErrors) return;
    const first = FIELD_ORDER.find((field) => failed.fieldErrors?.[field]);
    if (first) formRef.current?.querySelector<HTMLElement>(`#${first}`)?.focus();
  }, [failed]);

  const set = (field: InvoiceSettingsField) => (event: React.ChangeEvent<HTMLInputElement>) =>
    setValues((current) => ({ ...current, [field]: event.target.value }));

  const errorProps = (field: InvoiceSettingsField) =>
    fieldErrors[field] ? { "aria-invalid": true, "aria-describedby": `${field}-error` } : {};
  const fieldError = (field: InvoiceSettingsField) =>
    fieldErrors[field] ? (
      <p id={`${field}-error`} className="text-sm text-destructive">
        {fieldErrors[field]}
      </p>
    ) : null;

  const next = values.nextNumber.trim();
  const preview = /^\d{1,8}$/.test(next) && Number(next) >= 1 ? formatInvoiceNumber(values.numberPrefix.trim(), Number(next)) : null;

  return (
    <form ref={formRef} action={formAction} noValidate className="grid gap-5">
      {failed && !failed.fieldErrors && (
        <p role="alert" className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {failed.error}
        </p>
      )}

      <div className="grid items-start gap-5 sm:grid-cols-2">
        <div className="grid gap-2">
          <Label htmlFor="numberPrefix">Number prefix</Label>
          <Input id="numberPrefix" name="numberPrefix" autoComplete="off" value={values.numberPrefix} onChange={set("numberPrefix")} {...errorProps("numberPrefix")} />
          {fieldError("numberPrefix")}
        </div>
        <div className="grid gap-2">
          <Label htmlFor="nextNumber">Next number</Label>
          <Input id="nextNumber" name="nextNumber" inputMode="numeric" autoComplete="off" value={values.nextNumber} onChange={set("nextNumber")} className="tabular-nums" {...errorProps("nextNumber")} />
          {fieldError("nextNumber")}
        </div>
      </div>
      <p className="-mt-2 text-sm text-muted-foreground">
        Next invoice number: <span className="font-medium text-foreground tabular-nums">{preview ?? "-"}</span>
      </p>

      <div className="grid gap-2 sm:max-w-xs">
        <Label htmlFor="defaultTaxRate">
          Default tax rate for custom lines (%) <span className="font-normal text-muted-foreground">(optional)</span>
        </Label>
        <Input id="defaultTaxRate" name="defaultTaxRate" inputMode="decimal" autoComplete="off" placeholder="0" value={values.defaultTaxRate} onChange={set("defaultTaxRate")} className="tabular-nums" {...errorProps("defaultTaxRate")} />
        <p className="text-sm text-muted-foreground">Lines picked from a service use the service&apos;s rate.</p>
        {fieldError("defaultTaxRate")}
      </div>

      <p className="text-sm text-muted-foreground">New invoices default to the currency from your business profile above.</p>

      <div className="flex items-center gap-3">
        <Button type="submit" disabled={pending}>
          {pending ? "Saving..." : "Save invoice settings"}
        </Button>
        <p role="status" className="text-sm text-muted-foreground">
          {state?.success && !pending ? "Invoice settings saved." : ""}
        </p>
      </div>
    </form>
  );
}
