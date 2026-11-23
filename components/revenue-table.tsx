import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatMonth, type CurrencyRevenue } from "@/lib/dashboard";
import { formatMoney } from "@/lib/money";

// One table and one bar scale per currency; currencies are never combined.
export function RevenueTable({ revenue: { currency, months }, caption }: { revenue: CurrencyRevenue; caption?: string }) {
  return (
    <div className="rounded-xl border bg-card">
      <Table>
        <TableCaption className="mt-0 mb-2 px-4 pt-3 text-left font-medium text-foreground caption-top">
          {caption ?? currency}
        </TableCaption>
        <TableHeader>
          <TableRow>
            <TableHead className="px-4">Month</TableHead>
            {/* The bars are decoration: hide the whole column, header and cells,
                so assistive tech reads a two-column Month / Received table. */}
            <TableHead aria-hidden className="w-full" />
            <TableHead className="px-4 text-right">Received</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {months.map(({ month, amount, percent }) => (
            <TableRow key={month}>
              <TableCell className="px-4">{formatMonth(month)}</TableCell>
              <TableCell aria-hidden>
                <div className="h-2 min-w-12 rounded-full bg-muted">
                  <div className="h-2 rounded-full bg-primary" style={{ width: `${percent}%` }} />
                </div>
              </TableCell>
              <TableCell className="px-4 text-right tabular-nums">{formatMoney(amount, currency)}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
