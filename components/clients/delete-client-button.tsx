"use client";

import { useActionState } from "react";
import { Trash2Icon } from "lucide-react";
import { deleteClient } from "@/app/(app)/clients/actions";
import type { DeleteClientResult } from "@/lib/clients";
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

type Props = { id: string; name: string };

export function DeleteClientButton({ id, name }: Props) {
  const [state, formAction, pending] = useActionState<DeleteClientResult | null>(
    deleteClient.bind(null, id),
    null,
  );

  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="destructive">
          <Trash2Icon />
          Delete
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Delete {name}?</DialogTitle>
          <DialogDescription>This permanently removes the client. This can&apos;t be undone.</DialogDescription>
        </DialogHeader>
        {state && (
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
              {pending ? "Deleting..." : "Delete client"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
