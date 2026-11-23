"use client";

import Link from "next/link";
import { useActionState, useEffect, useRef } from "react";
import type { ServiceDTO, ServiceField, ServiceFormResult } from "@/lib/services";
import { UNIT_OPTIONS } from "@/lib/units";
import { SELECT_CLASS } from "@/components/invoices/line-items";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

const FIELD_ORDER: ServiceField[] = ["name", "description", "unitPrice", "unitType", "defaultTaxRate"];

type Props = {
  service: ServiceDTO | null;
  currency: string | null;
  action: (prevState: ServiceFormResult | null, formData: FormData) => Promise<ServiceFormResult>;
  submitLabel: string;
};

export function ServiceForm({ service, currency, action, submitLabel }: Props) {
  const [state, formAction, pending] = useActionState(action, null);
  const formRef = useRef<HTMLFormElement>(null);

  const fieldErrors = state?.fieldErrors ?? {};
  // A new service starts at a 0% tax rate; Settings (feature 11) will own a default.
  const initial: Record<ServiceField, string> = {
    name: service?.name ?? "",
    description: service?.description ?? "",
    unitPrice: service?.unitPrice ?? "",
    unitType: service?.unitType ?? "ITEM",
    defaultTaxRate: service?.defaultTaxRate ?? "0",
  };
  const value = (field: ServiceField) => state?.values?.[field] ?? initial[field];

  useEffect(() => {
    if (!state?.fieldErrors) return;
    const first = FIELD_ORDER.find((field) => state.fieldErrors?.[field]);
    if (first) formRef.current?.querySelector<HTMLElement>(`#${first}`)?.focus();
  }, [state]);

  const describedBy = (field: ServiceField, hintId?: string) => {
    const ids = [hintId, fieldErrors[field] ? `${field}-error` : undefined].filter(Boolean).join(" ");
    return ids || undefined;
  };
  const errorProps = (field: ServiceField, hintId?: string) => ({
    "aria-invalid": fieldErrors[field] ? true : undefined,
    "aria-describedby": describedBy(field, hintId),
  });

  const fieldError = (field: ServiceField) =>
    fieldErrors[field] ? (
      <p id={`${field}-error`} className="text-sm text-destructive">
        {fieldErrors[field]}
      </p>
    ) : null;

  return (
    <form ref={formRef} action={formAction} noValidate className="grid gap-5">
      {state && !state.fieldErrors && (
        <p role="alert" className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {state.error}
        </p>
      )}

      <div className="grid gap-2">
        <Label htmlFor="name">Service name</Label>
        <Input id="name" name="name" defaultValue={value("name")} required {...errorProps("name")} />
        {fieldError("name")}
      </div>

      <div className="grid gap-2">
        <Label htmlFor="description">
          Description <span className="font-normal text-muted-foreground">(optional)</span>
        </Label>
        <Textarea id="description" name="description" rows={3} defaultValue={value("description")} {...errorProps("description")} />
        {fieldError("description")}
      </div>

      <div className="grid items-start gap-5 sm:grid-cols-3">
        <div className="grid gap-2">
          <Label htmlFor="unitPrice">Unit price</Label>
          {/* type="text" keeps the exact typed value; the server validates it as a decimal. */}
          <Input
            id="unitPrice"
            name="unitPrice"
            type="text"
            inputMode="decimal"
            autoComplete="off"
            placeholder="0.00"
            defaultValue={value("unitPrice")}
            required
            {...errorProps("unitPrice", currency ? "unitPrice-hint" : undefined)}
          />
          {currency && (
            <p id="unitPrice-hint" className="text-sm text-muted-foreground">
              In {currency} per unit, before tax.
            </p>
          )}
          {fieldError("unitPrice")}
        </div>
        <div className="grid gap-2">
          <Label htmlFor="unitType">Unit</Label>
          {/* React resets the form after every action, and a <select> only applies
              defaultValue on mount, so remount it whenever the value to show changes. */}
          <select
            key={value("unitType")}
            id="unitType"
            name="unitType"
            defaultValue={value("unitType")}
            required
            className={SELECT_CLASS}
            {...errorProps("unitType", "unitType-hint")}
          >
            {UNIT_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          <p id="unitType-hint" className="text-sm text-muted-foreground">
            What the quantity counts on invoice lines.
          </p>
          {fieldError("unitType")}
        </div>
        <div className="grid gap-2">
          <Label htmlFor="defaultTaxRate">Default tax rate (%)</Label>
          <Input
            id="defaultTaxRate"
            name="defaultTaxRate"
            type="text"
            inputMode="decimal"
            autoComplete="off"
            defaultValue={value("defaultTaxRate")}
            required
            {...errorProps("defaultTaxRate", "defaultTaxRate-hint")}
          />
          <p id="defaultTaxRate-hint" className="text-sm text-muted-foreground">
            Applied to new invoice lines; you can change it per line.
          </p>
          {fieldError("defaultTaxRate")}
        </div>
      </div>

      <div className="flex items-center gap-3">
        <Button type="submit" disabled={pending}>
          {pending ? "Saving..." : submitLabel}
        </Button>
        <Button variant="ghost" asChild>
          <Link href="/services">Cancel</Link>
        </Button>
      </div>
    </form>
  );
}
