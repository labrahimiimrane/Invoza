import type { Metadata } from "next";
import Link from "next/link";
import { PackageIcon, PlusIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { getBusinessProfile } from "@/lib/business-profile";
import { formatMoney, formatPercent } from "@/lib/money";
import { listServices } from "@/lib/services";
import { unitLabel } from "@/lib/units";

export const metadata: Metadata = { title: "Services - Invoza" };

export default async function ServicesPage() {
  const [services, profile] = await Promise.all([listServices(), getBusinessProfile()]);
  const currency = profile?.currency ?? null;

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-8 md:px-8">
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Services</h1>
          <p className="mt-1 text-muted-foreground">Reusable work you bill for, with prices and tax rates.</p>
        </div>
        <Button asChild>
          <Link href="/services/new">
            <PlusIcon />
            New service
          </Link>
        </Button>
      </div>

      {services.length === 0 ? (
        <div className="grid justify-items-center gap-2 rounded-xl border bg-card px-6 py-12 text-center">
          <PackageIcon className="size-8 text-muted-foreground" aria-hidden />
          <h2 className="text-lg font-semibold">No services yet</h2>
          <p className="text-muted-foreground">Add the services you offer to fill invoice lines in one click.</p>
          <Button asChild className="mt-2">
            <Link href="/services/new">
              <PlusIcon />
              New service
            </Link>
          </Button>
        </div>
      ) : (
        <div className="rounded-xl border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="px-4">Name</TableHead>
                <TableHead className="text-right">Unit price</TableHead>
                <TableHead className="px-4 text-right">Tax rate</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {services.map((service) => (
                <TableRow key={service.id}>
                  <TableCell className="max-w-md px-4 whitespace-normal">
                    <Link href={`/services/${service.id}/edit`} className="font-medium hover:underline">
                      {service.name}
                    </Link>
                    {service.description && (
                      <p className="line-clamp-1 text-muted-foreground" title={service.description}>
                        {service.description}
                      </p>
                    )}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{formatMoney(service.unitPrice, currency)}
                    <span className="text-muted-foreground"> / {unitLabel(service.unitType)}</span>
                  </TableCell>
                  <TableCell className="px-4 text-right tabular-nums">{formatPercent(service.defaultTaxRate)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}
