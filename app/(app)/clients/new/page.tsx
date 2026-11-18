import type { Metadata } from "next";
import { createClient } from "@/app/(app)/clients/actions";
import { ClientForm } from "@/components/clients/client-form";
import { Card, CardContent } from "@/components/ui/card";

export const metadata: Metadata = { title: "New client - Invoza" };

export default function NewClientPage() {
  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-8 md:px-8">
      <div className="mb-6">
        <h1 className="text-2xl font-semibold tracking-tight">New client</h1>
        <p className="mt-1 text-muted-foreground">These details appear in the &quot;Bill to&quot; section of invoices.</p>
      </div>
      <Card>
        <CardContent>
          <ClientForm client={null} action={createClient} submitLabel="Create client" cancelHref="/clients" />
        </CardContent>
      </Card>
    </div>
  );
}
