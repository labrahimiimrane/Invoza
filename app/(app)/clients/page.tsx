import type { Metadata } from "next";
import Link from "next/link";
import { DownloadIcon, PlusIcon, UsersIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { listClients } from "@/lib/clients";

export const metadata: Metadata = { title: "Clients - Invoza" };

const empty = <span className="text-muted-foreground">-</span>;

export default async function ClientsPage() {
  const clients = await listClients();

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-8 md:px-8">
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Clients</h1>
          <p className="mt-1 text-muted-foreground">The people and companies you invoice.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {clients.length > 0 && (
            <Button asChild variant="outline">
              {/* A plain link, not next/link: a file download is never prefetched. */}
              <a href="/api/export/clients" download>
                <DownloadIcon aria-hidden />
                Export CSV
              </a>
            </Button>
          )}
          <Button asChild>
            <Link href="/clients/new">
              <PlusIcon />
              New client
            </Link>
          </Button>
        </div>
      </div>

      {clients.length === 0 ? (
        <div className="grid justify-items-center gap-2 rounded-xl border bg-card px-6 py-12 text-center">
          <UsersIcon className="size-8 text-muted-foreground" aria-hidden />
          <h2 className="text-lg font-semibold">No clients yet</h2>
          <p className="text-muted-foreground">Add your first client so you can start invoicing them.</p>
          <Button asChild className="mt-2">
            <Link href="/clients/new">
              <PlusIcon />
              New client
            </Link>
          </Button>
        </div>
      ) : (
        <div className="rounded-xl border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="px-4">Name</TableHead>
                <TableHead>Company</TableHead>
                <TableHead>Email</TableHead>
                <TableHead className="px-4">Phone</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {clients.map((client) => (
                <TableRow key={client.id}>
                  <TableCell className="px-4 font-medium">
                    <Link href={`/clients/${client.id}`} className="hover:underline">
                      {client.name}
                    </Link>
                  </TableCell>
                  <TableCell>{client.companyName ?? empty}</TableCell>
                  <TableCell>{client.email ?? empty}</TableCell>
                  <TableCell className="px-4">{client.phone ?? empty}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}
