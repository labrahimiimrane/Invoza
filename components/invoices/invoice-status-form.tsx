"use client";

import { startTransition, useActionState, useState } from "react";
import { SELECT_CLASS } from "@/components/invoices/line-items";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  DISPLAY_STATUSES,
  STATUS_LABELS,
  isSettableStatus,
  type DisplayStatus,
  type UpdateStatusResult,
} from "@/lib/invoice-status";

type Props = {
  // A server action with the invoice id already bound.
  action: (prevState: UpdateStatusResult | null, formData: FormData) => Promise<UpdateStatusResult>;
  // The derived status shown on the badge.
  current: DisplayStatus;
  hint?: string;
};

export function InvoiceStatusForm({ action, current, hint }: Props) {
  const [state, formAction, pending] = useActionState<UpdateStatusResult | null, FormData>(action, null);
  // The user's pick; null shows `current`, so the picker matches the badge.
  const [choice, setChoice] = useState<string | null>(null);
  // After a successful update, show the refreshed derived status again. An
  // error keeps the pick so the user can see what was refused.
  const [handledState, setHandledState] = useState(state);
  if (state !== handledState) {
    setHandledState(state);
    if (state?.success) setChoice(null);
  }

  const selected = choice ?? current;
  const error = state && !state.success ? state.error : null;
  const describedBy = [hint && "status-hint", error && "status-error"].filter(Boolean).join(" ") || undefined;

  return (
    <form
      action={formAction}
      // Dispatch by hand: React resets a form after its action, which would move
      // the controlled select back to its server-rendered default option.
      onSubmit={(event) => {
        event.preventDefault();
        const formData = new FormData(event.currentTarget);
        startTransition(() => formAction(formData));
      }}
      className="grid gap-2"
    >
      <Label htmlFor="status">Status</Label>
      <div className="flex flex-wrap items-center gap-2">
        <select
          id="status"
          name="status"
          value={selected}
          onChange={(event) => setChoice(event.target.value)}
          className={`${SELECT_CLASS} w-auto min-w-36`}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
        >
          {DISPLAY_STATUSES.map((value) =>
            isSettableStatus(value) ? (
              <option key={value} value={value}>
                {STATUS_LABELS[value]}
              </option>
            ) : (
              // Paid, Partially paid and Overdue come from payments and the due date.
              <option key={value} value={value} disabled>
                {STATUS_LABELS[value]} (automatic)
              </option>
            ),
          )}
        </select>
        <Button type="submit" variant="outline" disabled={pending || !isSettableStatus(selected)}>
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
