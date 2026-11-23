"use client";

import { startTransition, useActionState, useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { createEstimate } from "@/app/(app)/estimates/actions";
import type { ClientDTO } from "@/lib/clients";
import { ESTIMATE_FIELDS, type EstimateFailure, type EstimateField } from "@/lib/estimate-fields";
import type { EstimateFormValues } from "@/lib/estimates";
import { DISCOUNT_FIELDS, LINE_FIELDS, MAX_LINES, type InvoiceLineInput } from "@/lib/invoice-fields";
import { previewInvoice } from "@/lib/invoice-math";
import type { ServiceDTO } from "@/lib/services";
import { InvoiceDocument, type InvoiceDocumentData } from "@/components/invoices/invoice-document";
import type { DocumentAppearance } from "@/lib/document-branding";
import {
  DiscountFields,
  InvoiceSummary,
  NO_DISCOUNT,
  blankLine,
  newLine,
  previewDiscount,
  previewLines,
} from "@/components/invoices/line-item-form-parts";
import { LineItems, SELECT_CLASS } from "@/components/invoices/line-items";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

// Create and update redirect to the estimate on success, so the form only ever
// sees failures.
type EstimateAction = (prevState: EstimateFailure | null, formData: FormData) => Promise<EstimateFailure>;

type BillTo = NonNullable<InvoiceDocumentData["billTo"]>;

type SharedProps = {
  clients: ClientDTO[];
  services: ServiceDTO[];
  // ISO 4217 options, computed on the server.
  currencies: { code: string; label: string }[];
  // Current business details for the preview's "From" section.
  profile: InvoiceDocumentData["from"];
  // Starting tax rate for new custom lines (Settings); null means 0.
  defaultTaxRate: string | null;
  footerText: string | null;
  // Document template and branding from Settings, for the preview.
  appearance: DocumentAppearance;
};

type Props = SharedProps & {
  action: EstimateAction;
  initial: EstimateFormValues;
  submitLabel: string;
  cancelHref: string;
  number?: string;
  // On edit, the preview keeps the stored client details while the client is unchanged.
  savedClient?: { clientId: string; billTo: BillTo };
};

// A new estimate starts on `today` (a prop, so it is a test seam) in the profile
// currency, with one blank line. Expiry starts empty: it is required.
export function NewEstimate({ today, defaultCurrency, ...props }: SharedProps & { today: string; defaultCurrency: string }) {
  return (
    <EstimateForm
      {...props}
      action={createEstimate}
      initial={{
        header: { clientId: "", currency: defaultCurrency, issueDate: today, expiryDate: "", notes: "" },
        lines: [blankLine(props.defaultTaxRate)],
        discount: NO_DISCOUNT,
      }}
      submitLabel="Create estimate"
      cancelHref="/estimates"
    />
  );
}

export function EditEstimate(
  props: SharedProps & {
    action: EstimateAction;
    initial: EstimateFormValues;
    cancelHref: string;
    number: string;
    savedClient: { clientId: string; billTo: BillTo };
  },
) {
  return <EstimateForm {...props} submitLabel="Save changes" />;
}

// On-screen order, used to focus the first invalid field.
const errorTargets = (lineCount: number) => [
  ...ESTIMATE_FIELDS.map((field) => ({ key: field as string, id: field as string })),
  { key: "items", id: "items-error" },
  ...Array.from({ length: lineCount }, (_, index) =>
    LINE_FIELDS.map((field) => ({ key: `items.${index}.${field}`, id: `items-${index}-${field}` })),
  ).flat(),
  { key: "discountValue", id: "discountValue" },
];

const isLineError = (key: string) => /^items\.\d+\./.test(key);

function EstimateForm({
  action,
  clients,
  services,
  currencies,
  profile,
  defaultTaxRate,
  footerText,
  appearance,
  initial,
  submitLabel,
  cancelHref,
  number,
  savedClient,
}: Props) {
  const [state, formAction, pending] = useActionState<EstimateFailure | null, FormData>(action, null);
  const [header, setHeader] = useState<Record<EstimateField, string>>(initial.header);
  const [lines, setLines] = useState<InvoiceLineInput[]>(() => initial.lines.map((line) => newLine(line)));
  const [discount, setDiscount] = useState(initial.discount);
  // F-04: line errors are keyed by row index, so once a row is removed the last
  // result's line errors may point at the wrong rows. Remember which result was
  // dismissed: its line errors stay hidden until a new result arrives.
  const [dismissedResult, setDismissedResult] = useState<EstimateFailure | null>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const focusLine = useRef<number | null>(null);

  const fieldErrors = state?.fieldErrors ?? {};
  const lineFieldErrors =
    dismissedResult !== null && dismissedResult === state
      ? Object.fromEntries(Object.entries(fieldErrors).filter(([key]) => !isLineError(key)))
      : fieldErrors;
  // Same function the server uses to store totals, so these always match on save.
  const preview = previewInvoice(lines, discount);

  useEffect(() => {
    if (!state) return;
    // A form-level error takes focus itself; field errors focus the first invalid field.
    if (!state.fieldErrors) {
      formRef.current?.querySelector<HTMLElement>("#form-error")?.focus();
      return;
    }
    const first = errorTargets(lines.length).find((target) => state.fieldErrors?.[target.key]);
    if (first) formRef.current?.querySelector<HTMLElement>(`#${first.id}`)?.focus();
    // Only when a new result arrives, not on every keystroke.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);

  useEffect(() => {
    if (focusLine.current === null) return;
    formRef.current?.querySelector<HTMLElement>(`#items-${focusLine.current}-serviceId`)?.focus();
    focusLine.current = null;
  }, [lines.length]);

  const currency = header.currency;
  const selectedClient = clients.find((client) => client.id === header.clientId);
  const previewData: InvoiceDocumentData = {
    kind: "estimate",
    number: number ?? null,
    issueDate: header.issueDate || null,
    dueDate: header.expiryDate || null,
    paymentTerms: null,
    currency,
    from: profile,
    billTo:
      savedClient && header.clientId === savedClient.clientId
        ? savedClient.billTo
        : selectedClient
          ? {
              name: selectedClient.name,
              companyName: selectedClient.companyName,
              email: selectedClient.email,
              billingAddress: selectedClient.billingAddress,
            }
          : null,
    lines: previewLines(lines, preview),
    subtotal: preview.subtotal,
    discount: previewDiscount(discount, preview),
    taxTotal: preview.taxTotal,
    total: preview.total,
    totalTooLarge: preview.totalTooLarge,
    notes: header.notes.trim() || null,
    paymentInstructions: null,
    footerText,
    appearance,
  };

  const submit = (event: FormEvent<HTMLFormElement>) => {
    // Submit manually so React doesn't reset the form; all values live in state.
    event.preventDefault();
    const formData = new FormData();
    for (const field of ESTIMATE_FIELDS) formData.set(field, header[field]);
    for (const field of DISCOUNT_FIELDS) formData.set(field, discount[field]);
    formData.set("items", JSON.stringify(lines));
    startTransition(() => formAction(formData));
  };

  const setField = (field: EstimateField, value: string) => setHeader((current) => ({ ...current, [field]: value }));

  const a11y = (field: EstimateField) =>
    fieldErrors[field] ? { "aria-invalid": true, "aria-describedby": `${field}-error` } : {};
  const message = (field: EstimateField) =>
    fieldErrors[field] ? (
      <p id={`${field}-error`} className="text-sm text-destructive">
        {fieldErrors[field]}
      </p>
    ) : null;

  return (
    <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <form ref={formRef} onSubmit={submit} noValidate className="grid min-w-0 gap-6">
        {state && !state.fieldErrors && (
          <p id="form-error" tabIndex={-1} role="alert" className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {state.error}
          </p>
        )}

        {/* While a save is pending the native fieldset disables every field and the
            add/remove line buttons, so nothing can drift from the submitted lines. */}
        <fieldset disabled={pending} className="m-0 grid min-w-0 gap-6 border-0 p-0">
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

              <div className="grid gap-2 sm:max-w-md">
                <Label htmlFor="currency">Currency</Label>
                <select
                  id="currency"
                  value={header.currency}
                  onChange={(event) => setField("currency", event.target.value)}
                  className={SELECT_CLASS}
                  {...a11y("currency")}
                  aria-describedby={["currency-hint", fieldErrors.currency && "currency-error"].filter(Boolean).join(" ")}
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
                <p id="currency-hint" className="text-sm text-muted-foreground">
                  Amounts aren&apos;t converted.
                </p>
                {message("currency")}
              </div>

              <div className="grid items-start gap-5 sm:max-w-md sm:grid-cols-2">
                <div className="grid gap-2">
                  <Label htmlFor="issueDate">Issue date</Label>
                  <Input id="issueDate" type="date" value={header.issueDate} onChange={(event) => setField("issueDate", event.target.value)} {...a11y("issueDate")} />
                  {message("issueDate")}
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="expiryDate">Expiry date</Label>
                  <Input id="expiryDate" type="date" value={header.expiryDate} onChange={(event) => setField("expiryDate", event.target.value)} {...a11y("expiryDate")} />
                  {message("expiryDate")}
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
              <CardDescription>Pick a saved service or type a custom line. Totals update as you type.</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-6">
              <LineItems
                lines={lines}
                services={services}
                amounts={preview.lines}
                currency={currency}
                fieldErrors={lineFieldErrors}
                onChange={(index, patch) =>
                  setLines((current) => current.map((line, i) => (i === index ? { ...line, ...patch } : line)))
                }
                onAdd={() => {
                  if (lines.length >= MAX_LINES) return;
                  focusLine.current = lines.length;
                  setLines((current) => [...current, newLine(blankLine(defaultTaxRate))]);
                }}
                onRemove={(index) => {
                  if (Object.keys(fieldErrors).some(isLineError)) setDismissedResult(state);
                  setLines((current) => current.filter((_, i) => i !== index));
                }}
              />
              <DiscountFields
                discount={discount}
                currency={currency}
                error={fieldErrors.discountValue}
                onChange={(patch) => setDiscount((current) => ({ ...current, ...patch }))}
              />
              <InvoiceSummary preview={preview} discount={discount} currency={currency} />
            </CardContent>
          </Card>
        </fieldset>

        <div className="flex flex-wrap gap-2">
          <Button type="submit" disabled={pending}>
            {pending ? "Saving..." : submitLabel}
          </Button>
          <Button variant="outline" asChild>
            <Link href={cancelHref}>Cancel</Link>
          </Button>
        </div>
      </form>
      <section aria-label="Estimate preview" className="grid min-w-0 gap-2 xl:sticky xl:top-6">
        <h2 className="text-sm font-medium text-muted-foreground">Preview</h2>
        <InvoiceDocument data={previewData} />
      </section>
    </div>
  );
}
