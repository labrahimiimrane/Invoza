import { cache } from "react";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth-session";
import { optionalEmail, optionalText } from "@/lib/validation";

export const CLIENT_FIELDS = ["name", "companyName", "email", "phone", "billingAddress"] as const;
export type ClientField = (typeof CLIENT_FIELDS)[number];

export type ClientDTO = {
  id: string;
  name: string;
  companyName: string | null;
  email: string | null;
  phone: string | null;
  billingAddress: string | null;
};

// Create and update redirect on success, so the action state only holds failures.
export type ClientFormResult = {
  success: false;
  error: string;
  fieldErrors?: Partial<Record<ClientField, string>>;
  values?: Record<ClientField, string>;
};

export type DeleteClientResult = { success: false; error: string };

export const clientSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Client name is required")
    .max(120, "Client name must be 120 characters or fewer"),
  companyName: optionalText(120, "Company"),
  email: optionalEmail("Email"),
  phone: optionalText(40, "Phone"),
  billingAddress: optionalText(500, "Billing address"),
});

const CLIENT_SELECT = {
  id: true,
  name: true,
  companyName: true,
  email: true,
  phone: true,
  billingAddress: true,
} as const;

export async function listClients(): Promise<ClientDTO[]> {
  // Pages are not protected by the (app) layout alone, so every loader checks the
  // session itself.
  const { id: userId } = await requireUser();
  return prisma.client.findMany({ where: { userId }, orderBy: { name: "asc" }, select: CLIENT_SELECT });
}

// cache() shares one lookup between generateMetadata and the page in a single render.
export const getClient = cache(async (id: string): Promise<ClientDTO | null> => {
  const { id: userId } = await requireUser();
  return prisma.client.findUnique({ where: { id, userId }, select: CLIENT_SELECT });
});
