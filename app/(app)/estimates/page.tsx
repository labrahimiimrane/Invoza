import type { Metadata } from "next";
import Link from "next/link";
import { ClipboardListIcon, PlusIcon } from "lucide-react";
import { EstimateStatusBadge } from "@/components/estimates/status-badge";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { deriveEstimateStatus } from "@/lib/estimate-status";
import { listEstimates } from "@/lib/estimates";
import { todayUTC } from "@/lib/invoice-status";
import { formatMoney } from "@/lib/money";
import { formatDate } from "@/lib/utils";

export const metadata: Metadata = { title: "Estimates - Invoza" };

function NewEstimateButton({ className }: { className?: string }) {
  return (
    <Button asChild className={className}>
      <Link href="/estimates/new">
        <PlusIcon />
        New estimate
      </Link>
    </Button>
  );
}

export default async function EstimatesPage() {
  const estimates = await listEstimates();
  // Read the clock only after the data reads (cacheComponents prerender rule).
  const today = todayUTC();

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-8 md:px-8">
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Estimates</h1>
          <p className="mt-1 text-muted-foreground">Quotes for your clients, newest first.</p>
        </div>
        <NewEstimateButton />
      </div>

      {estimates.length === 0 ? (
        <div className="grid justify-items-center gap-2 rounded-xl border bg-card px-6 py-12 text-center">
          <ClipboardListIcon className="size-8 text-muted-foreground" aria-hidden />
          <h2 className="text-lg font-semibold">No estimates yet</h2>
          <p className="text-muted-foreground">Create your first estimate to quote a client.</p>
          <NewEstimateButton className="mt-2" />
        </div>
      ) : (
        <div className="rounded-xl border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="px-4">Number</TableHead>
                <TableHead>Client</TableHead>
                <TableHead>Issue date</TableHead>
                <TableHead>Expiry date</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="px-4 text-right">Total</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {estimates.map((estimate) => (
                <TableRow key={estimate.id}>
                  <TableCell className="px-4 font-medium">
                    <Link href={`/estimates/${estimate.id}`} className="hover:underline">
                      {estimate.number}
                    </Link>
                  </TableCell>
                  <TableCell>
                    {estimate.clientName}
                    {estimate.clientCompanyName && (
                      <span className="block text-sm text-muted-foreground">{estimate.clientCompanyName}</span>
                    )}
                  </TableCell>
                  <TableCell>{formatDate(estimate.issueDate)}</TableCell>
                  <TableCell>{formatDate(estimate.expiryDate)}</TableCell>
                  <TableCell>
                    <EstimateStatusBadge status={deriveEstimateStatus({ ...estimate, today })} />
                  </TableCell>
                  <TableCell className="px-4 text-right tabular-nums">
                    {formatMoney(estimate.total, estimate.currency)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}
