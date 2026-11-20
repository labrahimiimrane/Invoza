"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { Prisma } from "@/app/generated/prisma/client";
import { isValidId, parseForm } from "@/lib/form";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth-session";
import {
  CLIENT_FIELDS,
  clientSchema,
  type ClientFormResult,
  type DeleteClientResult,
} from "@/lib/clients";

const GONE_ERROR = "This client no longer exists.";
const SAVE_ERROR = "Couldn't save the client. Try again.";
const INVALID_ERROR = "Please fix the highlighted fields.";

export async function createClient(
  _prevState: ClientFormResult | null,
  formData: FormData,
): Promise<ClientFormResult> {
  const { id: userId } = await requireUser();
  const parsed = parseForm(clientSchema, CLIENT_FIELDS, formData);
  if (!parsed.ok) return { success: false, error: INVALID_ERROR, fieldErrors: parsed.fieldErrors, values: parsed.values };

  let id: string;
  try {
    ({ id } = await prisma.client.create({ data: { ...parsed.data, userId }, select: { id: true } }));
  } catch (error) {
    console.error("Failed to create client", error);
    return { success: false, error: SAVE_ERROR, values: parsed.values };
  }

  revalidatePath("/clients");
  redirect(`/clients/${id}`);
}

export async function updateClient(
  id: string,
  _prevState: ClientFormResult | null,
  formData: FormData,
): Promise<ClientFormResult> {
  const { id: userId } = await requireUser();
  const parsed = parseForm(clientSchema, CLIENT_FIELDS, formData);
  if (!parsed.ok) return { success: false, error: INVALID_ERROR, fieldErrors: parsed.fieldErrors, values: parsed.values };
  if (!isValidId(id)) return { success: false, error: GONE_ERROR, values: parsed.values };

  try {
    const { count } = await prisma.client.updateMany({ where: { id, userId }, data: parsed.data });
    if (count === 0) return { success: false, error: GONE_ERROR, values: parsed.values };
  } catch (error) {
    console.error("Failed to update client", error);
    return { success: false, error: SAVE_ERROR, values: parsed.values };
  }

  revalidatePath("/clients");
  revalidatePath(`/clients/${id}`);
  redirect(`/clients/${id}`);
}

export async function deleteClient(id: string): Promise<DeleteClientResult> {
  const { id: userId } = await requireUser();
  // Deleting is idempotent: a missing or already-deleted client counts as success.
  if (isValidId(id)) {
    try {
      await prisma.client.deleteMany({ where: { id, userId } });
    } catch (error) {
      // Invoices and estimates reference clients with onDelete: Restrict, so Postgres refuses the delete.
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2003") {
        return { success: false, error: "This client has invoices or estimates, so it can't be deleted." };
      }
      console.error("Failed to delete client", error);
      return { success: false, error: "Couldn't delete the client. Try again." };
    }
  }

  revalidatePath("/clients");
  redirect("/clients");
}
