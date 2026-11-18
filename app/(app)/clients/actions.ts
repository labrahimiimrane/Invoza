"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import {
  CLIENT_FIELDS,
  clientSchema,
  type ClientField,
  type ClientFormResult,
  type DeleteClientResult,
} from "@/lib/clients";

const GONE_ERROR = "This client no longer exists.";
const SAVE_ERROR = "Couldn't save the client. Try again.";

type Parsed =
  | { ok: true; data: ReturnType<typeof clientSchema.parse> }
  | { ok: false; result: ClientFormResult };

function parseClientForm(formData: FormData): Parsed & { values: Record<ClientField, string> } {
  const values = Object.fromEntries(
    CLIENT_FIELDS.map((field) => {
      const value = formData.get(field);
      return [field, typeof value === "string" ? value : ""];
    }),
  ) as Record<ClientField, string>;

  const parsed = clientSchema.safeParse(values);
  if (parsed.success) return { ok: true, data: parsed.data, values };

  const fieldErrors: Partial<Record<ClientField, string>> = {};
  for (const issue of parsed.error.issues) {
    const field = issue.path[0] as ClientField;
    fieldErrors[field] ??= issue.message;
  }
  return {
    ok: false,
    values,
    result: { success: false, error: "Please fix the highlighted fields.", fieldErrors, values },
  };
}

// Bound ids round-trip through the browser, so treat them as untrusted input.
const isValidId = (id: unknown): id is string => typeof id === "string" && id.length > 0 && id.length <= 64;

export async function createClient(
  _prevState: ClientFormResult | null,
  formData: FormData,
): Promise<ClientFormResult> {
  const parsed = parseClientForm(formData);
  if (!parsed.ok) return parsed.result;

  let id: string;
  try {
    ({ id } = await prisma.client.create({ data: parsed.data, select: { id: true } }));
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
  const parsed = parseClientForm(formData);
  if (!parsed.ok) return parsed.result;
  if (!isValidId(id)) return { success: false, error: GONE_ERROR, values: parsed.values };

  try {
    const { count } = await prisma.client.updateMany({ where: { id }, data: parsed.data });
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
  // Deleting is idempotent: a missing or already-deleted client counts as success.
  if (isValidId(id)) {
    try {
      await prisma.client.deleteMany({ where: { id } });
    } catch (error) {
      console.error("Failed to delete client", error);
      return { success: false, error: "Couldn't delete the client. Try again." };
    }
  }

  revalidatePath("/clients");
  redirect("/clients");
}
