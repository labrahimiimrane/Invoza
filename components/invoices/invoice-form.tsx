"use client";

import { startTransition, useActionState, useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { CheckCircle2Icon } from "lucide-react";
import { createInvoice } from "@/app/(app)/invoices/actions";
import type { ClientDTO } from "@/lib/clients";
import {
  DISCOUNT_FIELDS,
  INVOICE_FIELDS,
  LINE_FIELDS,
  MAX_LINES,
  addDays,
  blankInvoiceHeader,
  isCalendarDate,
  parsePaymentTerms,
  paymentTermsLabel,
  type CreateInvoiceResult,
  type DiscountField,
  type InvoiceField,
  type InvoiceLineInput,
  type LineField,
} from "@/lib/invoice-fields";
import { previewInvoice, type InvoicePreview } from "@/lib/invoice-math";
import { formatMoney } from "@/lib/money";
import type { InvoiceFormValues } from "@/lib/invoices";
import type { ServiceDTO } from "@/lib/services";
import { isUnitType } from "@/lib/units";
import { InvoiceDocument, discountLabel, type InvoiceDocumentData } from "@/components/invoices/invoice-document";
import { LineItems, SELECT_CLASS } from "@/components/invoices/line-items";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

type InvoiceAction = (prevState: CreateInvoiceResult | null, formData: FormData) => Promise<CreateInvoiceResult>;

type SharedProps = {
  clients: ClientDTO[];
  services: ServiceDTO[];
  // ISO 4217 options, computed on the server.
  currencies: { code: string; label: string }[];
  // Current business details for the preview's "From" section.
  profile: InvoiceDocumentData["from"];
  // Starting tax rate for new custom lines (Settings); null means 0.
  defaultTaxRate: string | null;
  // Footer text from Settings, for the preview.
  footerText: string | null;
};

// On edit, saving keeps the stored client details while the client is unchanged.
type SavedClient = { clientId: string; billTo: NonNullable<InvoiceDocumentData["billTo"]> };

type FormProps = SharedProps & {
  action: InvoiceAction;
  initialHeader: Record<InvoiceField, string>;
  initialLines: Record<LineField, string>[];
  initialDiscount: Record<DiscountField, string>;
  submitLabel: string;
  cancelHref?: string;
  onReset?: () => void;
  // Where "Create another invoice" links when the form isn't reset in place.
  anotherHref?: string;
  number?: string;
  savedClient?: SavedClient;
};

// Remounting the form (new key) is how "Create another invoice" resets every
// piece of state, including the action result. A duplicate (`initial`) instead
// links to a blank /invoices/new, so "another" never re-opens the copy.
export function NewInvoice({
  today,
  defaultCurrency,
  initial,
  headerDefaults,
  ...props
}: SharedProps & {
  today: string;
  defaultCurrency: string;
  // Settings defaults for a blank invoice; a duplicate (`initial`) keeps its copied values.
  headerDefaults: Parameters<typeof blankInvoiceHeader>[2];
  initial?: InvoiceFormValues;
}) {
  // `today` (YYYY-MM-DD) is passed in so the default date is a test seam.
  const [formKey, setFormKey] = useState(0);
  return (
    <InvoiceForm
      key={formKey}
      {...props}
      action={createInvoice}
      initialHeader={initial?.header ?? blankInvoiceHeader(today, defaultCurrency, headerDefaults)}
      initialLines={initial?.lines ?? [blankLine(props.defaultTaxRate)]}
      initialDiscount={initial?.discount ?? NO_DISCOUNT}
      submitLabel="Create invoice"
      onReset={initial ? undefined : () => setFormKey((key) => key + 1)}
      anotherHref={initial ? "/invoices/new" : undefined}
    />
  );
}

// Edit redirects to the invoice on success, so it never shows the success card.
export function EditInvoice(
  props: SharedProps & {
    action: InvoiceAction;
    header: Record<InvoiceField, string>;
    lines: Record<LineField, string>[];
    discount: Record<DiscountField, string>;
    cancelHref: string;
    number: string;
    savedClient: SavedClient;
  },
) {
  const { header, lines, discount, ...rest } = props;
  return (
    <InvoiceForm {...rest} initialHeader={header} initialLines={lines} initialDiscount={discount} submitLabel="Save changes" />
  );
}

// Valid payment terms lock the due date to issue date + days ("" until the issue
// date is valid); otherwise it is null and the due date is typed by hand.
function termsDays(header: Record<InvoiceField, string>): number | null {
  const terms = parsePaymentTerms(header.paymentTerms);
  return terms.ok ? terms.days : null;
}

function derivedDueDate(header: Record<InvoiceField, string>): string | null {
  const days = termsDays(header);
  if (days === null) return null;
  return isCalendarDate(header.issueDate) ? addDays(header.issueDate, days) : "";
}

const NO_DISCOUNT: Record<DiscountField, string> = { discountType: "", discountValue: "" };

const EMPTY_LINE: Record<LineField, string> = {
  serviceId: "",
  description: "",
  quantity: "1",
  unitType: "",
  unitPrice: "",
  taxRate: "0",
};

const blankLine = (defaultTaxRate: string | null): Record<LineField, string> => ({
  ...EMPTY_LINE,
  taxRate: defaultTaxRate ?? EMPTY_LINE.taxRate,
});

let nextLineKey = 0;
const newLine = (values: Record<LineField, string> = EMPTY_LINE): InvoiceLineInput => ({
  key: `line-${nextLineKey++}`,
  ...values,
});

// On-screen order, used to focus the first invalid field.
const errorTargets = (lineCount: number) => [
  ...INVOICE_FIELDS.map((field) => ({ key: field as string, id: field as string })),
  { key: "items", id: "items-error" },
  ...Array.from({ length: lineCount }, (_, index) =>
    LINE_FIELDS.map((field) => ({ key: `items.${index}.${field}`, id: `items-${index}-${field}` })),
  ).flat(),
  { key: "discountValue", id: "discountValue" },
];

function InvoiceForm({
  clients,
  services,
  currencies,
  action,
  initialHeader,
  initialLines,
  initialDiscount,
  submitLabel,
  cancelHref,
  onReset,
  anotherHref,
  number,
  savedClient,
  profile,
  defaultTaxRate,
  footerText,
}: FormProps) {
  const [state, formAction, pending] = useActionState<CreateInvoiceResult | null, FormData>(action, null);
  const [header, setHeader] = useState<Record<InvoiceField, string>>(initialHeader);
  const [lines, setLines] = useState<InvoiceLineInput[]>(() => initialLines.map((line) => newLine(line)));
  const [discount, setDiscount] = useState<Record<DiscountField, string>>(initialDiscount);
  // F-04: line errors are keyed by row index, so once a row is removed the last
  // result's line errors may point at the wrong rows. Remember which result was
  // dismissed: its line errors stay hidden, including while the next save is
  // pending, and a new result (a different object) shows its own errors.
  const [dismissedResult, setDismissedResult] = useState<CreateInvoiceResult | null>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const focusLine = useRef<number | null>(null);

  const failed = state && !state.success ? state : null;
  const fieldErrors = failed?.fieldErrors ?? {};
  const lineErrorsStale = dismissedResult !== null && dismissedResult === state;
  const isLineError = (key: string) => /^items\.\d+\./.test(key);
  const lineFieldErrors = lineErrorsStale
    ? Object.fromEntries(Object.entries(fieldErrors).filter(([key]) => !isLineError(key)))
    : fieldErrors;
  // Same function the server uses to store totals, so these always match on save.
  const preview = previewInvoice(lines, discount);

  useEffect(() => {
    if (!failed) return;
    // F-07: the pending fieldset may have taken focus away (Enter in a field), so a
    // form-level error takes focus itself; field errors focus the first invalid field.
    if (!failed.fieldErrors) {
      formRef.current?.querySelector<HTMLElement>("#form-error")?.focus();
      return;
    }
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
          <div className="flex flex-wrap gap-2">
            <Button asChild>
              <Link href={`/invoices/${state.data.id}`}>View invoice</Link>
            </Button>
            {onReset && (
              <Button variant="outline" onClick={onReset}>
                Create another invoice
              </Button>
            )}
            {anotherHref && (
              <Button variant="outline" asChild>
                <Link href={anotherHref}>Create another invoice</Link>
              </Button>
            )}
          </div>
        </CardContent>
      </Card>
    );
  }

  const currency = header.currency;
  const lockedDueDate = derivedDueDate(header);
  const dueDate = lockedDueDate ?? header.dueDate;
  const days = termsDays(header);
  const selectedClient = clients.find((client) => client.id === header.clientId);
  const previewData: InvoiceDocumentData = {
    number: number ?? null,
    issueDate: header.issueDate || null,
    dueDate: dueDate || null,
    paymentTerms: days === null ? null : paymentTermsLabel(days),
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
    // Valid lines show formatted amounts; incomplete ones show what was typed and "-".
    lines: lines.map((line, index) => {
      const amounts = preview.lines[index];
      const valid = amounts?.lineTotal != null && !amounts.tooLarge;
      return {
        key: line.key,
        description: line.description.trim(),
        quantity: valid ? line.quantity.trim() : line.quantity,
        unitType: isUnitType(line.unitType) ? line.unitType : null,
        unitPrice: valid ? line.unitPrice.trim() : line.unitPrice,
        taxRate: valid ? line.taxRate.trim() : line.taxRate,
        lineTotal: valid ? amounts.lineTotal : null,
      };
    }),
    subtotal: preview.subtotal,
    discount:
      discount.discountType === "FIXED" || discount.discountType === "PERCENT"
        ? { label: discountLabel(discount.discountType, discount.discountValue.trim()), amount: preview.discountTotal }
        : null,
    taxTotal: preview.taxTotal,
    total: preview.total,
    totalTooLarge: preview.totalTooLarge,
    notes: header.notes.trim() || null,
    paymentInstructions: header.paymentInstructions.trim() || null,
    footerText,
  };

  const submit = (event: FormEvent<HTMLFormElement>) => {
    // Submit manually so React doesn't reset the form; all values live in state.
    event.preventDefault();
    const formData = new FormData();
    for (const field of INVOICE_FIELDS) formData.set(field, header[field]);
    // The server derives the same date from the terms; send what the form shows.
    formData.set("dueDate", dueDate);
    for (const field of DISCOUNT_FIELDS) formData.set(field, discount[field]);
    formData.set("items", JSON.stringify(lines));
    startTransition(() => formAction(formData));
  };

  const setField = (field: InvoiceField, value: string) => setHeader((current) => ({ ...current, [field]: value }));
  // Clearing or breaking the terms unlocks the due date at the value it last showed.
  const setTerms = (value: string) =>
    setHeader((current) => ({ ...current, paymentTerms: value, dueDate: derivedDueDate(current) ?? current.dueDate }));

  const a11y = (field: InvoiceField) =>
    fieldErrors[field] ? { "aria-invalid": true, "aria-describedby": `${field}-error` } : {};
  const message = (field: InvoiceField) =>
    fieldErrors[field] ? (
      <p id={`${field}-error`} className="text-sm text-destructive">
        {fieldErrors[field]}
      </p>
    ) : null;

  return (
    <div className="grid items-start gap-6 xl:grid-cols-2">
      <form ref={formRef} onSubmit={submit} noValidate className="grid min-w-0 gap-6">
        {failed && !failed.fieldErrors && (
          <p id="form-error" tabIndex={-1} role="alert" className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {failed.error}
          </p>
        )}

        {/* F-05: while a save is pending the native fieldset disables every field and
            the add/remove line buttons, so nothing can drift from the submitted lines. */}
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

              <div className="grid items-start gap-5 sm:max-w-2xl sm:grid-cols-3">
                <div className="grid gap-2">
                  <Label htmlFor="issueDate">Issue date</Label>
                  <Input id="issueDate" type="date" value={header.issueDate} onChange={(event) => setField("issueDate", event.target.value)} {...a11y("issueDate")} />
                  {message("issueDate")}
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="paymentTerms">
                    Payment terms (days) <span className="font-normal text-muted-foreground">(optional)</span>
                  </Label>
                  <Input id="paymentTerms" inputMode="numeric" value={header.paymentTerms} onChange={(event) => setTerms(event.target.value)} {...a11y("paymentTerms")} />
                  {message("paymentTerms")}
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="dueDate">Due date</Label>
                  <Input
                    id="dueDate"
                    type="date"
                    value={dueDate}
                    readOnly={lockedDueDate !== null}
                    onChange={(event) => setField("dueDate", event.target.value)}
                    {...a11y("dueDate")}
                    aria-describedby={
                      [lockedDueDate !== null && "dueDate-hint", fieldErrors.dueDate && "dueDate-error"].filter(Boolean).join(" ") ||
                      undefined
                    }
                  />
                  {lockedDueDate !== null && (
                    <p id="dueDate-hint" className="text-sm text-muted-foreground">
                      Set by payment terms
                    </p>
                  )}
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

              <div className="grid gap-2">
                <Label htmlFor="paymentInstructions">
                  Payment instructions <span className="font-normal text-muted-foreground">(optional)</span>
                </Label>
                <Textarea
                  id="paymentInstructions"
                  rows={3}
                  value={header.paymentInstructions}
                  onChange={(event) => setField("paymentInstructions", event.target.value)}
                  {...a11y("paymentInstructions")}
                />
                {message("paymentInstructions")}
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
          {cancelHref && (
            <Button variant="outline" asChild>
              <Link href={cancelHref}>Cancel</Link>
            </Button>
          )}
        </div>
      </form>
      <section aria-label="Invoice preview" className="grid min-w-0 gap-2 xl:sticky xl:top-6">
        <h2 className="text-sm font-medium text-muted-foreground">Preview</h2>
        <InvoiceDocument data={previewData} />
      </section>
    </div>
  );
}

type DiscountFieldsProps = {
  discount: Record<DiscountField, string>;
  currency: string;
  error?: string;
  onChange: (patch: Partial<Record<DiscountField, string>>) => void;
};

// One optional invoice discount. Choosing None clears the value.
function DiscountFields({ discount, currency, error, onChange }: DiscountFieldsProps) {
  const hasType = discount.discountType !== "";
  return (
    <div className="grid items-start gap-5 sm:max-w-md sm:grid-cols-2">
      <div className="grid gap-2">
        <Label htmlFor="discountType">Discount</Label>
        <select
          id="discountType"
          value={discount.discountType}
          onChange={(event) =>
            onChange(event.target.value === "" ? { discountType: "", discountValue: "" } : { discountType: event.target.value })
          }
          className={SELECT_CLASS}
        >
          <option value="">None</option>
          <option value="FIXED">Fixed amount</option>
          <option value="PERCENT">Percentage</option>
        </select>
      </div>
      {hasType && (
        <div className="grid gap-2">
          <Label htmlFor="discountValue">
            {discount.discountType === "PERCENT" ? "Discount (%)" : `Discount (${currency})`}
          </Label>
          <Input
            id="discountValue"
            inputMode="decimal"
            value={discount.discountValue}
            onChange={(event) => onChange({ discountValue: event.target.value })}
            {...(error ? { "aria-invalid": true, "aria-describedby": "discountValue-error" } : {})}
          />
          {error && (
            <p id="discountValue-error" className="text-sm text-destructive">
              {error}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

// Live subtotal, discount, tax and total. No live region: announcing every keystroke
// would flood screen readers, and the values are plain text on the page.
function InvoiceSummary({
  preview,
  discount,
  currency,
}: {
  preview: InvoicePreview;
  discount: Record<DiscountField, string>;
  currency: string;
}) {
  const tooLarge = <span className="text-destructive">Too large</span>;
  const applied = preview.discountTotal !== "0.00" && (discount.discountType === "FIXED" || discount.discountType === "PERCENT");
  // Explain a discount that is chosen and typed but left out of the totals.
  const notApplied = discount.discountType !== "" && discount.discountValue.trim() !== "" ? preview.discountNotApplied : null;
  return (
    <div className="grid gap-2 border-t pt-4 sm:ml-auto sm:w-72">
      <dl className="grid grid-cols-[1fr_auto] gap-x-6 gap-y-1.5 text-sm">
        <dt className="text-muted-foreground">Subtotal</dt>
        <dd className="text-right tabular-nums">{formatMoney(preview.subtotal, currency)}</dd>
        {applied && (
          <>
            <dt className="text-muted-foreground">
              {discountLabel(discount.discountType as "FIXED" | "PERCENT", discount.discountValue.trim())}
            </dt>
            <dd className="text-right tabular-nums">−{formatMoney(preview.discountTotal, currency)}</dd>
          </>
        )}
        <dt className="text-muted-foreground">Tax</dt>
        <dd className="text-right tabular-nums">{formatMoney(preview.taxTotal, currency)}</dd>
        <dt className="text-base font-semibold">Total</dt>
        <dd className="text-right text-base font-semibold tabular-nums">
          {preview.totalTooLarge ? tooLarge : formatMoney(preview.total, currency)}
        </dd>
      </dl>
      {preview.incompleteCount > 0 && (
        <p className="text-sm text-muted-foreground">Incomplete lines aren&apos;t included yet.</p>
      )}
      {notApplied && <p className="text-sm text-muted-foreground">Discount not applied: {notApplied}</p>}
    </div>
  );
}
