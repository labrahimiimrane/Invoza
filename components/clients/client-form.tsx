"use client";

import Link from "next/link";
import { useActionState, useEffect, useRef } from "react";
import type { ClientDTO, ClientField, ClientFormResult } from "@/lib/clients";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

const FIELD_ORDER: ClientField[] = ["name", "companyName", "email", "phone", "billingAddress"];

type Props = {
  client: ClientDTO | null;
  action: (prevState: ClientFormResult | null, formData: FormData) => Promise<ClientFormResult>;
  submitLabel: string;
  cancelHref: string;
};

export function ClientForm({ client, action, submitLabel, cancelHref }: Props) {
  const [state, formAction, pending] = useActionState(action, null);
  const formRef = useRef<HTMLFormElement>(null);

  const fieldErrors = state?.fieldErrors ?? {};
  const value = (field: ClientField) => state?.values?.[field] ?? client?.[field] ?? "";

  useEffect(() => {
    if (!state?.fieldErrors) return;
    const first = FIELD_ORDER.find((field) => state.fieldErrors?.[field]);
    if (first) formRef.current?.querySelector<HTMLElement>(`#${first}`)?.focus();
  }, [state]);

  const errorProps = (field: ClientField) =>
    fieldErrors[field] ? { "aria-invalid": true, "aria-describedby": `${field}-error` } : {};

  const fieldError = (field: ClientField) =>
    fieldErrors[field] ? (
      <p id={`${field}-error`} className="text-sm text-destructive">
        {fieldErrors[field]}
      </p>
    ) : null;

  const optional = <span className="font-normal text-muted-foreground">(optional)</span>;

  return (
    <form ref={formRef} action={formAction} noValidate className="grid gap-5">
      {state && !state.fieldErrors && (
        <p role="alert" className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {state.error}
        </p>
      )}

      <div className="grid items-start gap-5 sm:grid-cols-2">
        <div className="grid gap-2">
          <Label htmlFor="name">Client name</Label>
          <Input id="name" name="name" defaultValue={value("name")} autoComplete="name" required {...errorProps("name")} />
          {fieldError("name")}
        </div>
        <div className="grid gap-2">
          <Label htmlFor="companyName">Company {optional}</Label>
          <Input id="companyName" name="companyName" defaultValue={value("companyName")} autoComplete="organization" {...errorProps("companyName")} />
          {fieldError("companyName")}
        </div>
      </div>

      <div className="grid items-start gap-5 sm:grid-cols-2">
        <div className="grid gap-2">
          <Label htmlFor="email">Email {optional}</Label>
          <Input id="email" name="email" type="email" defaultValue={value("email")} autoComplete="email" {...errorProps("email")} />
          {fieldError("email")}
        </div>
        <div className="grid gap-2">
          <Label htmlFor="phone">Phone {optional}</Label>
          <Input id="phone" name="phone" type="tel" defaultValue={value("phone")} autoComplete="tel" {...errorProps("phone")} />
          {fieldError("phone")}
        </div>
      </div>

      <div className="grid gap-2">
        <Label htmlFor="billingAddress">Billing address {optional}</Label>
        <Textarea id="billingAddress" name="billingAddress" rows={3} defaultValue={value("billingAddress")} autoComplete="street-address" {...errorProps("billingAddress")} />
        {fieldError("billingAddress")}
      </div>

      <div className="flex items-center gap-3">
        <Button type="submit" disabled={pending}>
          {pending ? "Saving..." : submitLabel}
        </Button>
        <Button variant="ghost" asChild>
          <Link href={cancelHref}>Cancel</Link>
        </Button>
      </div>
    </form>
  );
}
