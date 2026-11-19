"use client";

import { useActionState } from "react";
import { SELECT_CLASS } from "@/components/invoices/line-items";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { SETTABLE_STATUSES, STATUS_LABELS, type SettableStatus, type UpdateStatusResult } from "@/lib/invoice-status";

type Props = {
  // A server action with the invoice id already bound.
  action: (prevState: UpdateStatusResult | null, formData: FormData) => Promise<UpdateStatusResult>;
  status: SettableStatus;
  hint?: string;
};

export function InvoiceStatusForm({ action, status, hint }: Props) {
  const [state, formAction, pending] = useActionState<UpdateStatusResult | null, FormData>(action, null);
  const error = state && !state.success ? state.error : null;
  const describedBy = [hint && "status-hint", error && "status-error"].filter(Boolean).join(" ") || undefined;

  return (
    <form action={formAction} className="grid gap-2">
      <Label htmlFor="status">Status</Label>
      <div className="flex flex-wrap items-center gap-2">
        <select
          id="status"
          name="status"
          defaultValue={status}
          className={`${SELECT_CLASS} w-auto min-w-36`}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
        >
          {SETTABLE_STATUSES.map((value) => (
            <option key={value} value={value}>
              {STATUS_LABELS[value]}
            </option>
          ))}
        </select>
        <Button type="submit" variant="outline" disabled={pending}>
          {pending ? "Updating..." : "Update status"}
        </Button>
      </div>
      {hint && (
        <p id="status-hint" className="text-sm text-muted-foreground">
          {hint}
        </p>
      )}
      {error && (
        <p id="status-error" role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      {/* Always mounted so screen readers announce the message when it appears. */}
      <p role="status" className="text-sm text-muted-foreground empty:hidden">
        {state?.success ? `Status updated to ${STATUS_LABELS[state.status]}.` : ""}
      </p>
    </form>
  );
}
