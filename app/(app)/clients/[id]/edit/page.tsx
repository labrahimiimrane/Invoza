import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { updateClient } from "@/app/(app)/clients/actions";
import { ClientForm } from "@/components/clients/client-form";
import { Card, CardContent } from "@/components/ui/card";
import { getClient } from "@/lib/clients";

export async function generateMetadata({ params }: PageProps<"/clients/[id]/edit">): Promise<Metadata> {
  const client = await getClient((await params).id);
  return { title: `${client ? `Edit ${client.name}` : "Client not found"} - Invoza` };
}

export default async function EditClientPage({ params }: PageProps<"/clients/[id]/edit">) {
  const client = await getClient((await params).id);
  if (!client) notFound();

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-8 md:px-8">
      <div className="mb-6">
        <h1 className="text-2xl font-semibold tracking-tight">Edit client</h1>
        <p className="mt-1 text-muted-foreground break-words">{client.name}</p>
      </div>
      <Card>
        <CardContent>
          <ClientForm
            client={client}
            action={updateClient.bind(null, client.id)}
            submitLabel="Save changes"
            cancelHref={`/clients/${client.id}`}
          />
        </CardContent>
      </Card>
    </div>
  );
}
