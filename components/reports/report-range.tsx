"use client";

import Form from "next/form";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
// Type-only: the filters module imports server code (the currency check).
import type { DateRange } from "@/lib/invoice-filters";

// A GET form: the range lives in the URL, so it works before hydration and
// survives reload. Inputs are uncontrolled and keyed by the URL values so they
// reset after Clear.
export function ReportRange({ range }: { range: DateRange }) {
  const invalid = range.rangeError ? { "aria-invalid": true, "aria-describedby": "range-error" } : {};
  const active = Boolean(range.fromInput || range.toInput);

  return (
    <Form
      key={JSON.stringify(range)}
      action="/reports"
      className="grid gap-4 rounded-xl border bg-card p-4"
      aria-label="Report period"
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="grid gap-2">
          <Label htmlFor="report-from">From</Label>
          <Input id="report-from" name="from" type="date" defaultValue={range.fromInput ?? ""} {...invalid} />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="report-to">To</Label>
          <Input id="report-to" name="to" type="date" defaultValue={range.toInput ?? ""} {...invalid} />
        </div>
      </div>
      {range.rangeError && (
        <p id="range-error" className="text-sm text-destructive">
          {range.rangeError}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit">Apply</Button>
        {active && (
          <Button asChild variant="ghost">
            <Link href="/reports">Clear</Link>
          </Button>
        )}
      </div>
    </Form>
  );
}
