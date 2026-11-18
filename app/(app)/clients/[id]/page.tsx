import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeftIcon, PencilIcon } from "lucide-react";
import { deleteClient } from "@/app/(app)/clients/actions";
import { ConfirmDeleteButton } from "@/components/confirm-delete-button";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { getClient, type ClientDTO } from "@/lib/clients";

export async function generateMetadata({ params }: PageProps<"/clients/[id]">): Promise<Metadata> {
  const client = await getClient((await params).id);
  return { title: `${client?.name ?? "Client not found"} - Invoza` };
}

const DETAILS: { field: Exclude<keyof ClientDTO, "id">; label: string }[] = [
  { field: "companyName", label: "Company" },
  { field: "email", label: "Email" },
  { field: "phone", label: "Phone" },
  { field: "billingAddress", label: "Billing address" },
];

export default async function ClientPage({ params }: PageProps<"/clients/[id]">) {
  const client = await getClient((await params).id);
  if (!client) notFound();

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-8 md:px-8">
      <Link href="/clients" className="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeftIcon className="size-4" aria-hidden />
        Back to clients
      </Link>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <h1 className="text-2xl font-semibold tracking-tight break-words">{client.name}</h1>
        <div className="flex gap-2">
          <Button variant="outline" asChild>
            <Link href={`/clients/${client.id}/edit`}>
              <PencilIcon />
              Edit
            </Link>
          </Button>
          <ConfirmDeleteButton
            action={deleteClient.bind(null, client.id)}
            title={`Delete ${client.name}?`}
            description={"This permanently removes the client. This can't be undone."}
            confirmLabel="Delete client"
          />
        </div>
      </div>
      <Card>
        <CardContent>
          <dl className="grid gap-5 sm:grid-cols-2">
            {DETAILS.map(({ field, label }) => (
              <div key={field} className={field === "billingAddress" ? "sm:col-span-2" : undefined}>
                <dt className="text-sm text-muted-foreground">{label}</dt>
                <dd className="mt-1 break-words whitespace-pre-line">
                  {client[field] ?? <span className="text-muted-foreground">Not provided</span>}
                </dd>
              </div>
            ))}
          </dl>
        </CardContent>
      </Card>
    </div>
  );
}
