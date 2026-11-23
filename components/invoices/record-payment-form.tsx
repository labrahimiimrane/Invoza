"use client";

import { useActionState, useEffect, useRef } from "react";
import { SELECT_CLASS } from "@/components/invoices/line-items";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  PAYMENT_FIELDS,
  PAYMENT_METHODS,
  PAYMENT_METHOD_LABELS,
  type PaymentField,
  type RecordPaymentResult,
} from "@/lib/payment-fields";

type Props = {
  // A server action with the invoice id already bound.
  action: (prevState: RecordPaymentResult | null, formData: FormData) => Promise<RecordPaymentResult>;
  // The formatted balance due, shown as the amount hint.
  balanceLabel: string;
  // Today's date (YYYY-MM-DD, UTC), the default payment date.
  today: string;
};

export function RecordPaymentForm({ action, balanceLabel, today }: Props) {
  const [state, formAction, pending] = useActionState<RecordPaymentResult | null, FormData>(action, null);
  const formRef = useRef<HTMLFormElement>(null);
  const failed = state && !state.success ? state : null;
  const fieldErrors = failed?.fieldErrors ?? {};
  // After a failure the fields keep what was typed; after a success they reset.
  const value = (field: PaymentField, fallback = "") => failed?.values?.[field] ?? fallback;

  useEffect(() => {
    if (!failed) return;
    const first = PAYMENT_FIELDS.find((field) => failed.fieldErrors?.[field]);
    formRef.current?.querySelector<HTMLElement>(first ? `#payment-${first}` : "#payment-form-error")?.focus();
  }, [failed]);

  const describedBy = (field: PaymentField, hint?: string) =>
    [hint, fieldErrors[field] && `payment-${field}-error`].filter(Boolean).join(" ") || undefined;
  const a11y = (field: PaymentField, hint?: string) => ({
    "aria-invalid": fieldErrors[field] ? true : undefined,
    "aria-describedby": describedBy(field, hint),
  });
  const message = (field: PaymentField) =>
    fieldErrors[field] ? (
      <p id={`payment-${field}-error`} className="text-sm text-destructive">
        {fieldErrors[field]}
      </p>
    ) : null;
  const optional = <span className="font-normal text-muted-foreground">(optional)</span>;

  return (
    <form ref={formRef} action={formAction} noValidate className="grid gap-4">
      <h3 className="font-medium">Record payment</h3>
      {failed && !failed.fieldErrors && (
        <p
          id="payment-form-error"
          tabIndex={-1}
          role="alert"
          className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive"
        >
          {failed.error}
        </p>
      )}

      <div className="grid items-start gap-4 sm:grid-cols-3">
        <div className="grid gap-2">
          <Label htmlFor="payment-amount">Amount</Label>
          <Input
            id="payment-amount"
            name="amount"
            inputMode="decimal"
            defaultValue={value("amount")}
            required
            {...a11y("amount", "payment-amount-hint")}
          />
          <p id="payment-amount-hint" className="text-sm text-muted-foreground">
            Balance due {balanceLabel}
          </p>
          {message("amount")}
        </div>
        <div className="grid gap-2">
          <Label htmlFor="payment-paymentDate">Payment date</Label>
          <Input
            id="payment-paymentDate"
            name="paymentDate"
            type="date"
            defaultValue={value("paymentDate", today)}
            required
            {...a11y("paymentDate")}
          />
          {message("paymentDate")}
        </div>
        <div className="grid gap-2">
          <Label htmlFor="payment-method">Method</Label>
          {/* React resets the form after every action, and a <select> only applies
              defaultValue on mount, so remount it whenever the value to show changes. */}
          <select
            key={value("method")}
            id="payment-method"
            name="method"
            defaultValue={value("method")}
            required
            className={SELECT_CLASS}
            {...a11y("method")}
          >
            <option value="">Choose a method</option>
            {PAYMENT_METHODS.map((method) => (
              <option key={method} value={method}>
                {PAYMENT_METHOD_LABELS[method]}
              </option>
            ))}
          </select>
          {message("method")}
        </div>
      </div>

      <div className="grid items-start gap-4 sm:grid-cols-2">
        <div className="grid gap-2">
          <Label htmlFor="payment-reference">Reference {optional}</Label>
          <Input id="payment-reference" name="reference" defaultValue={value("reference")} {...a11y("reference")} />
          {message("reference")}
        </div>
        <div className="grid gap-2">
          <Label htmlFor="payment-notes">Notes {optional}</Label>
          <Textarea id="payment-notes" name="notes" rows={2} defaultValue={value("notes")} {...a11y("notes")} />
          {message("notes")}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={pending}>
          {pending ? "Recording..." : "Record payment"}
        </Button>
        {/* Always mounted so screen readers announce the message when it appears. */}
        <p role="status" className="text-sm text-muted-foreground empty:hidden">
          {state?.success ? "Payment recorded." : ""}
        </p>
      </div>
    </form>
  );
}
