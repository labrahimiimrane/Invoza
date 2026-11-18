"use client";

import { startTransition, useActionState, useEffect, useRef, useState, type FormEvent } from "react";
import { CheckCircle2Icon } from "lucide-react";
import { createInvoice } from "@/app/(app)/invoices/actions";
import type { ClientDTO } from "@/lib/clients";
import {
  INVOICE_FIELDS,
  LINE_FIELDS,
  MAX_LINES,
  type CreateInvoiceResult,
  type InvoiceField,
  type InvoiceLineInput,
} from "@/lib/invoice-fields";
import { formatMoney } from "@/lib/money";
import type { ServiceDTO } from "@/lib/services";
import { LineItems, SELECT_CLASS } from "@/components/invoices/line-items";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

type Props = {
  clients: ClientDTO[];
  services: ServiceDTO[];
  currency: string;
  today: string; // YYYY-MM-DD, passed in so the default date is a test seam
};

// Remounting the form (new key) is how "Create another invoice" resets every
// piece of state, including the action result.
export function NewInvoice(props: Props) {
  const [formKey, setFormKey] = useState(0);
  return <InvoiceForm key={formKey} {...props} onReset={() => setFormKey((key) => key + 1)} />;
}

let nextLineKey = 0;
const newLine = (): InvoiceLineInput => ({
  key: `line-${nextLineKey++}`,
  serviceId: "",
  description: "",
  quantity: "1",
  unitPrice: "",
  taxRate: "0",
});

// On-screen order, used to focus the first invalid field.
const errorTargets = (lineCount: number) => [
  ...INVOICE_FIELDS.map((field) => ({ key: field as string, id: field as string })),
  { key: "items", id: "items-error" },
  ...Array.from({ length: lineCount }, (_, index) =>
    LINE_FIELDS.map((field) => ({ key: `items.${index}.${field}`, id: `items-${index}-${field}` })),
  ).flat(),
];

function InvoiceForm({ clients, services, currency, today, onReset }: Props & { onReset: () => void }) {
  const [state, formAction, pending] = useActionState<CreateInvoiceResult | null, FormData>(createInvoice, null);
  const [header, setHeader] = useState<Record<InvoiceField, string>>({
    clientId: "",
    issueDate: today,
    dueDate: "",
    notes: "",
  });
  const [lines, setLines] = useState<InvoiceLineInput[]>(() => [newLine()]);
  const formRef = useRef<HTMLFormElement>(null);
  const focusLine = useRef<number | null>(null);

  const failed = state && !state.success ? state : null;
  const fieldErrors = failed?.fieldErrors ?? {};

  useEffect(() => {
    if (!failed?.fieldErrors) return;
    const first = errorTargets(lines.length).find((target) => failed.fieldErrors?.[target.key]);
    if (first) formRef.current?.querySelector<HTMLElement>(`#${first.id}`)?.focus();
    // Only when a new result arrives, not on every keystroke.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);

  useEffect(() => {
    if (focusLine.current === null) return;
    formRef.current?.querySelector<HTMLElement>(`#items-${focusLine.current}-serviceId`)?.focus();
    focusLine.current = null;
  }, [lines.length]);

  if (state?.success) {
    return (
      <Card role="status">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <CheckCircle2Icon className="size-5 text-primary" aria-hidden />
            Invoice {state.data.number} created
          </CardTitle>
          <CardDescription className="break-words">For {state.data.clientName}. Saved as a draft.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4">
          <p className="text-2xl font-semibold tabular-nums">{formatMoney(state.data.total, state.data.currency)}</p>
          <div>
            <Button onClick={onReset}>Create another invoice</Button>
          </div>
        </CardContent>
      </Card>
    );
  }

  const submit = (event: FormEvent<HTMLFormElement>) => {
    // Submit manually so React doesn't reset the form; all values live in state.
    event.preventDefault();
    const formData = new FormData();
    for (const field of INVOICE_FIELDS) formData.set(field, header[field]);
    formData.set("items", JSON.stringify(lines));
    startTransition(() => formAction(formData));
  };

  const setField = (field: InvoiceField, value: string) => setHeader((current) => ({ ...current, [field]: value }));

  const a11y = (field: InvoiceField) =>
    fieldErrors[field] ? { "aria-invalid": true, "aria-describedby": `${field}-error` } : {};
  const message = (field: InvoiceField) =>
    fieldErrors[field] ? (
      <p id={`${field}-error`} className="text-sm text-destructive">
        {fieldErrors[field]}
      </p>
    ) : null;

  return (
    <form ref={formRef} onSubmit={submit} noValidate className="grid gap-6">
      {failed && !failed.fieldErrors && (
        <p role="alert" className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {failed.error}
        </p>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Details</CardTitle>
          <CardDescription>Amounts in {currency}.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-5">
          <div className="grid gap-2 sm:max-w-md">
            <Label htmlFor="clientId">Client</Label>
            <select
              id="clientId"
              value={header.clientId}
              onChange={(event) => setField("clientId", event.target.value)}
              className={SELECT_CLASS}
              {...a11y("clientId")}
            >
              <option value="" disabled>
                Choose a client
              </option>
              {clients.map((client) => (
                <option key={client.id} value={client.id}>
                  {client.companyName ? `${client.name} (${client.companyName})` : client.name}
                </option>
              ))}
            </select>
            {message("clientId")}
          </div>

          <div className="grid items-start gap-5 sm:grid-cols-2 sm:max-w-md">
            <div className="grid gap-2">
              <Label htmlFor="issueDate">Issue date</Label>
              <Input id="issueDate" type="date" value={header.issueDate} onChange={(event) => setField("issueDate", event.target.value)} {...a11y("issueDate")} />
              {message("issueDate")}
            </div>
            <div className="grid gap-2">
              <Label htmlFor="dueDate">Due date</Label>
              <Input id="dueDate" type="date" value={header.dueDate} onChange={(event) => setField("dueDate", event.target.value)} {...a11y("dueDate")} />
              {message("dueDate")}
            </div>
          </div>

          <div className="grid gap-2">
            <Label htmlFor="notes">
              Notes <span className="font-normal text-muted-foreground">(optional)</span>
            </Label>
            <Textarea id="notes" rows={3} value={header.notes} onChange={(event) => setField("notes", event.target.value)} {...a11y("notes")} />
            {message("notes")}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Line items</CardTitle>
          <CardDescription>Pick a saved service or type a custom line. Totals are calculated when you save.</CardDescription>
        </CardHeader>
        <CardContent>
          <LineItems
            lines={lines}
            services={services}
            fieldErrors={fieldErrors}
            onChange={(index, patch) =>
              setLines((current) => current.map((line, i) => (i === index ? { ...line, ...patch } : line)))
            }
            onAdd={() => {
              if (lines.length >= MAX_LINES) return;
              focusLine.current = lines.length;
              setLines((current) => [...current, newLine()]);
            }}
            onRemove={(index) => setLines((current) => current.filter((_, i) => i !== index))}
          />
        </CardContent>
      </Card>

      <div>
        <Button type="submit" disabled={pending}>
          {pending ? "Saving..." : "Create invoice"}
        </Button>
      </div>
    </form>
  );
}
