"use client";

import { startTransition, useActionState, useEffect, useRef, useState } from "react";
import { saveInvoiceSettings } from "@/app/(app)/settings/actions";
import { formatInvoiceNumber, formatQuantity } from "@/lib/invoice-fields";
import type { InvoiceSettingsDTO, InvoiceSettingsField, SaveInvoiceSettingsResult } from "@/lib/invoice-settings";
import { INVOICE_TEMPLATES } from "@/lib/invoice-templates";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

const FIELD_ORDER: InvoiceSettingsField[] = [
  "numberPrefix",
  "nextNumber",
  "defaultTaxRate",
  "defaultPaymentTerms",
  "defaultPaymentInstructions",
  "invoiceTemplate",
  "footerText",
];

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
    defaultPaymentTerms: settings.defaultPaymentTermsDays === null ? "" : String(settings.defaultPaymentTermsDays),
    defaultPaymentInstructions: settings.defaultPaymentInstructions ?? "",
    footerText: settings.footerText ?? "",
    invoiceTemplate: settings.invoiceTemplate,
  });
  const formRef = useRef<HTMLFormElement>(null);

  const failed = state && !state.success ? state : null;
  const fieldErrors = failed?.fieldErrors ?? {};

  useEffect(() => {
    if (!failed?.fieldErrors) return;
    const first = FIELD_ORDER.find((field) => failed.fieldErrors?.[field]);
    if (first) formRef.current?.querySelector<HTMLElement>(`#${first}`)?.focus();
  }, [failed]);

  const set = (field: InvoiceSettingsField) => (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setValues((current) => ({ ...current, [field]: event.target.value }));

  // With a hint, the error id is added after it so both are announced.
  const errorProps = (field: InvoiceSettingsField, hintId?: string) => {
    const describedBy = [hintId, fieldErrors[field] && `${field}-error`].filter(Boolean).join(" ") || undefined;
    return fieldErrors[field] ? { "aria-invalid": true, "aria-describedby": describedBy } : { "aria-describedby": describedBy };
  };
  const fieldError = (field: InvoiceSettingsField) =>
    fieldErrors[field] ? (
      <p id={`${field}-error`} className="text-sm text-destructive">
        {fieldErrors[field]}
      </p>
    ) : null;

  const next = values.nextNumber.trim();
  const preview = /^\d{1,8}$/.test(next) && Number(next) >= 1 ? formatInvoiceNumber(values.numberPrefix.trim(), Number(next)) : null;

  return (
    <form
      ref={formRef}
      action={formAction}
      // Dispatch by hand: React resets a form after its action, which would uncheck
      // the controlled radios back to their first-render state after a failed save.
      onSubmit={(event) => {
        event.preventDefault();
        const formData = new FormData(event.currentTarget);
        startTransition(() => formAction(formData));
      }}
      noValidate
      className="grid gap-5"
    >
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

      <div className="grid gap-2 sm:max-w-xs">
        <Label htmlFor="defaultPaymentTerms">
          Payment terms (days) <span className="font-normal text-muted-foreground">(optional)</span>
        </Label>
        <Input id="defaultPaymentTerms" name="defaultPaymentTerms" inputMode="numeric" autoComplete="off" value={values.defaultPaymentTerms} onChange={set("defaultPaymentTerms")} className="tabular-nums" {...errorProps("defaultPaymentTerms", "defaultPaymentTerms-hint")} />
        <p id="defaultPaymentTerms-hint" className="text-sm text-muted-foreground">Pre-fills new invoices. 0 means due on receipt.</p>
        {fieldError("defaultPaymentTerms")}
      </div>

      <div className="grid gap-2">
        <Label htmlFor="defaultPaymentInstructions">
          Payment instructions <span className="font-normal text-muted-foreground">(optional)</span>
        </Label>
        <Textarea id="defaultPaymentInstructions" name="defaultPaymentInstructions" rows={3} value={values.defaultPaymentInstructions} onChange={set("defaultPaymentInstructions")} {...errorProps("defaultPaymentInstructions", "defaultPaymentInstructions-hint")} />
        <p id="defaultPaymentInstructions-hint" className="text-sm text-muted-foreground">Pre-fills new invoices, for example your bank details.</p>
        {fieldError("defaultPaymentInstructions")}
      </div>

      {/* Focusable (tabIndex -1) so a validation error can move focus to the group. */}
      <fieldset
        id="invoiceTemplate"
        tabIndex={-1}
        className="grid gap-2 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring"
        {...errorProps("invoiceTemplate", "invoiceTemplate-hint")}
      >
        <legend className="mb-2 text-sm leading-none font-medium">Invoice template</legend>
        <div className="grid gap-2 sm:grid-cols-3">
          {INVOICE_TEMPLATES.map((template) => (
            <Label
              key={template.value}
              htmlFor={`invoiceTemplate-${template.value}`}
              className="flex cursor-pointer items-start gap-2.5 rounded-md border p-3 font-normal has-[:checked]:border-primary has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring"
            >
              <input
                type="radio"
                id={`invoiceTemplate-${template.value}`}
                name="invoiceTemplate"
                value={template.value}
                checked={values.invoiceTemplate === template.value}
                onChange={set("invoiceTemplate")}
                className="mt-0.5 accent-primary outline-none"
              />
              <span className="grid gap-1">
                <span className="font-medium">{template.label}</span>
                <span className="text-sm leading-snug text-muted-foreground">{template.description}</span>
              </span>
            </Label>
          ))}
        </div>
        <p id="invoiceTemplate-hint" className="text-sm text-muted-foreground">
          Applies to all invoices and estimates, including ones already issued.
        </p>
        {fieldError("invoiceTemplate")}
      </fieldset>

      <div className="grid gap-2">
        <Label htmlFor="footerText">
          Footer text <span className="font-normal text-muted-foreground">(optional)</span>
        </Label>
        <Textarea id="footerText" name="footerText" rows={2} value={values.footerText} onChange={set("footerText")} {...errorProps("footerText", "footerText-hint")} />
        <p id="footerText-hint" className="text-sm text-muted-foreground">Shown at the bottom of every invoice.</p>
        {fieldError("footerText")}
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
