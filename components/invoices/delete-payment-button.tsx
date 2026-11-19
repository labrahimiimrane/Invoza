"use client";

import { useActionState, useState } from "react";
import { Trash2Icon } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import type { DeletePaymentResult } from "@/lib/payment-fields";

type Props = {
  // A server action with the invoice and payment ids already bound.
  action: () => Promise<DeletePaymentResult>;
  // Used in the confirm text and the button's accessible name, e.g. "$50.00 payment from Nov 19, 2026".
  summary: string;
};

export function DeletePaymentButton({ action, summary }: Props) {
  const [open, setOpen] = useState(false);
  // Close once the delete succeeds; the revalidated page then drops the row.
  const [state, formAction, pending] = useActionState<DeletePaymentResult | null>(async () => {
    const result = await action();
    if (result.success) setOpen(false);
    return result;
  }, null);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="ghost" size="sm" aria-label={`Delete the ${summary}`}>
          <Trash2Icon />
          Delete
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Delete payment?</DialogTitle>
          <DialogDescription>
            This removes the {summary}. The balance goes back up. This can&apos;t be undone.
          </DialogDescription>
        </DialogHeader>
        {state && !state.success && (
          <p role="alert" className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {state.error}
          </p>
        )}
        <form action={formAction}>
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="outline">
                Cancel
              </Button>
            </DialogClose>
            <Button type="submit" variant="destructive" disabled={pending}>
              {pending ? "Deleting..." : "Delete payment"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
