"use client";

import Form from "next/form";
import Link from "next/link";
import { SELECT_CLASS } from "@/components/invoices/line-items";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
// Type-only: the filters module imports server code (the currency check).
import type { InvoiceFilters } from "@/lib/invoice-filters";
import { STATUS_LABELS, type DisplayStatus } from "@/lib/invoice-status";

type Props = {
  filters: InvoiceFilters;
  clients: { id: string; name: string; companyName: string | null }[];
  currencies: string[];
  active: boolean;
  maxSearchLength: number;
};

// A GET form: the filters live in the URL, so it works before hydration and a
// filtered list survives reload. Controls are uncontrolled and keyed by the URL
// values so they reset after Clear filters.
export function InvoiceFilterBar({ filters, clients, currencies, active, maxSearchLength }: Props) {
  const key = JSON.stringify(filters);
  const rangeInvalid = filters.rangeError ? { "aria-invalid": true, "aria-describedby": "range-error" } : {};
  // A valid currency from the URL is still offered so the control reflects it.
  const currencyOptions =
    filters.currency && !currencies.includes(filters.currency) ? [...currencies, filters.currency].sort() : currencies;
  // A client ID from the URL that isn't one of this business's clients still
  // filters the list (to nothing), so the control shows it instead of "All clients".
  const unknownClient = filters.clientId && !clients.some((client) => client.id === filters.clientId) ? filters.clientId : null;

  return (
    <Form key={key} action="/invoices" className="mb-6 grid gap-4 rounded-xl border bg-card p-4" role="search" aria-label="Filter invoices">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <div className="grid gap-2">
          <Label htmlFor="filter-q">Search</Label>
          <Input
            id="filter-q"
            name="q"
            type="search"
            maxLength={maxSearchLength}
            defaultValue={filters.q ?? ""}
            placeholder="Invoice number or client"
          />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="filter-client">Client</Label>
          <select id="filter-client" name="client" defaultValue={filters.clientId ?? ""} className={SELECT_CLASS}>
            <option value="">All clients</option>
            {unknownClient && <option value={unknownClient}>Unknown client</option>}
            {clients.map((client) => (
              <option key={client.id} value={client.id}>
                {client.companyName ? `${client.name} (${client.companyName})` : client.name}
              </option>
            ))}
          </select>
        </div>
        <div className="grid gap-2">
          <Label htmlFor="filter-status">Status</Label>
          <select id="filter-status" name="status" defaultValue={filters.status ?? ""} className={SELECT_CLASS}>
            <option value="">All statuses</option>
            {(Object.keys(STATUS_LABELS) as DisplayStatus[]).map((status) => (
              <option key={status} value={status}>
                {STATUS_LABELS[status]}
              </option>
            ))}
          </select>
        </div>
        <div className="grid gap-2">
          <Label htmlFor="filter-currency">Currency</Label>
          <select id="filter-currency" name="currency" defaultValue={filters.currency ?? ""} className={SELECT_CLASS}>
            <option value="">All currencies</option>
            {currencyOptions.map((code) => (
              <option key={code} value={code}>
                {code}
              </option>
            ))}
          </select>
        </div>
        <div className="grid gap-2">
          <Label htmlFor="filter-from">Issued from</Label>
          <Input id="filter-from" name="from" type="date" defaultValue={filters.fromInput ?? ""} {...rangeInvalid} />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="filter-to">Issued to</Label>
          <Input id="filter-to" name="to" type="date" defaultValue={filters.toInput ?? ""} {...rangeInvalid} />
        </div>
      </div>
      {filters.rangeError && (
        <p id="range-error" className="text-sm text-destructive">
          {filters.rangeError}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit">Apply filters</Button>
        {active && (
          <Button asChild variant="ghost">
            <Link href="/invoices">Clear filters</Link>
          </Button>
        )}
      </div>
    </Form>
  );
}
