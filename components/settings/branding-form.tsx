"use client";

import { startTransition, useActionState, useEffect, useRef, useState } from "react";
import { saveBranding } from "@/app/(app)/settings/actions";
import {
  DEFAULT_ESTIMATE_TITLE,
  DEFAULT_INVOICE_TITLE,
  DOCUMENT_FONTS,
  LOGO_POSITIONS,
  LOGO_SIZES,
  isHexColor,
  type BrandingField,
  type DocumentBranding,
} from "@/lib/document-branding";
import type { SaveBrandingResult } from "@/lib/invoice-settings";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const FIELD_ORDER: BrandingField[] = ["accentColor", "documentFont", "logoPosition", "logoSize", "invoiceTitle", "estimateTitle"];

type RadioField = "documentFont" | "logoPosition" | "logoSize";

export function BrandingForm({ branding }: { branding: DocumentBranding }) {
  const [state, formAction, pending] = useActionState<SaveBrandingResult | null, FormData>(saveBranding, null);
  // Controlled, so the values survive React's post-action form reset.
  const [values, setValues] = useState<Record<BrandingField, string>>({
    accentColor: branding.accentColor ?? "",
    documentFont: branding.documentFont,
    logoPosition: branding.logoPosition ?? "",
    logoSize: branding.logoSize,
    invoiceTitle: branding.invoiceTitle ?? "",
    estimateTitle: branding.estimateTitle ?? "",
  });
  const formRef = useRef<HTMLFormElement>(null);

  const failed = state && !state.success ? state : null;
  const fieldErrors = failed?.fieldErrors ?? {};

  useEffect(() => {
    if (!failed?.fieldErrors) return;
    const first = FIELD_ORDER.find((field) => failed.fieldErrors?.[field]);
    if (first) formRef.current?.querySelector<HTMLElement>(`#${first}`)?.focus();
  }, [failed]);

  const update = (field: BrandingField, value: string) => setValues((current) => ({ ...current, [field]: value }));
  const set = (field: BrandingField) => (event: React.ChangeEvent<HTMLInputElement>) => update(field, event.target.value);

  // With a hint, the error id is added after it so both are announced.
  const errorProps = (field: BrandingField, hintId?: string) => {
    const describedBy = [hintId, fieldErrors[field] && `${field}-error`].filter(Boolean).join(" ") || undefined;
    return fieldErrors[field] ? { "aria-invalid": true, "aria-describedby": describedBy } : { "aria-describedby": describedBy };
  };
  const fieldError = (field: BrandingField) =>
    fieldErrors[field] ? (
      <p id={`${field}-error`} className="text-sm text-destructive">
        {fieldErrors[field]}
      </p>
    ) : null;

  const radioGroup = (field: RadioField, legend: string, options: { value: string; label: string }[]) => (
    // Focusable (tabIndex -1) so a validation error can move focus to the group.
    <fieldset
      id={field}
      tabIndex={-1}
      className="grid gap-2 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring"
      {...errorProps(field)}
    >
      <legend className="mb-2 text-sm leading-none font-medium">{legend}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((option) => (
          <Label
            key={option.value || "default"}
            htmlFor={`${field}-${option.value || "default"}`}
            className="flex cursor-pointer items-center gap-2.5 rounded-md border px-3 py-2 font-normal has-[:checked]:border-primary has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring"
          >
            <input
              type="radio"
              id={`${field}-${option.value || "default"}`}
              name={field}
              value={option.value}
              checked={values[field] === option.value}
              onChange={set(field)}
              className="accent-primary outline-none"
            />
            {option.label}
          </Label>
        ))}
      </div>
      {fieldError(field)}
    </fieldset>
  );

  const accent = values.accentColor.trim();
  const validAccent = isHexColor(accent);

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

      <div className="grid gap-2">
        <Label htmlFor="accentColor">
          Accent color <span className="font-normal text-muted-foreground">(optional)</span>
        </Label>
        <div className="flex flex-wrap items-center gap-2">
          <Input
            id="accentColor"
            name="accentColor"
            autoComplete="off"
            spellCheck={false}
            placeholder="#1f4e79"
            value={values.accentColor}
            onChange={set("accentColor")}
            className="w-36 font-mono"
            {...errorProps("accentColor", "accentColor-hint")}
          />
          {/* A picker for the same value; the text field is what is submitted. */}
          <input
            type="color"
            aria-label="Pick accent color"
            value={validAccent ? accent.toLowerCase() : "#000000"}
            onChange={(event) => update("accentColor", event.target.value)}
            className="h-9 w-12 cursor-pointer rounded-md border bg-transparent p-1"
          />
          <Button type="button" variant="outline" onClick={() => update("accentColor", "")} disabled={values.accentColor === ""}>
            Clear
          </Button>
        </div>
        <p id="accentColor-hint" className="text-sm text-muted-foreground">
          Colors the document title, the total and the dividing lines. It must be dark enough to read on white paper.
          Leave empty for no accent.
        </p>
        {fieldError("accentColor")}
      </div>

      {radioGroup("documentFont", "Font", DOCUMENT_FONTS)}
      {radioGroup("logoPosition", "Logo position", LOGO_POSITIONS)}
      {radioGroup("logoSize", "Logo size", LOGO_SIZES)}

      <div className="grid items-start gap-5 sm:grid-cols-2">
        <div className="grid gap-2">
          <Label htmlFor="invoiceTitle">
            Invoice title <span className="font-normal text-muted-foreground">(optional)</span>
          </Label>
          <Input id="invoiceTitle" name="invoiceTitle" autoComplete="off" placeholder={DEFAULT_INVOICE_TITLE} value={values.invoiceTitle} onChange={set("invoiceTitle")} {...errorProps("invoiceTitle")} />
          {fieldError("invoiceTitle")}
        </div>
        <div className="grid gap-2">
          <Label htmlFor="estimateTitle">
            Estimate title <span className="font-normal text-muted-foreground">(optional)</span>
          </Label>
          <Input id="estimateTitle" name="estimateTitle" autoComplete="off" placeholder={DEFAULT_ESTIMATE_TITLE} value={values.estimateTitle} onChange={set("estimateTitle")} {...errorProps("estimateTitle")} />
          {fieldError("estimateTitle")}
        </div>
      </div>

      <p className="text-sm text-muted-foreground">Branding applies to all invoices and estimates, including ones already issued.</p>

      <div className="flex items-center gap-3">
        <Button type="submit" disabled={pending}>
          {pending ? "Saving..." : "Save branding"}
        </Button>
        <p role="status" className="text-sm text-muted-foreground">
          {state?.success && !pending ? "Branding saved." : ""}
        </p>
      </div>
    </form>
  );
}
