// The invoice as it will print. Rendered by the invoice page (server) and by the
// live preview in the invoice form (client), so it must stay free of hooks,
// "use client" and server imports.
import type { ReactNode } from "react";
import Link from "next/link";
import { formatMoney, formatPercent } from "@/lib/money";
import { formatQuantityWithUnit, unitLabel, type UnitType } from "@/lib/units";
import { formatDate } from "@/lib/utils";

export type InvoiceDocumentLine = {
  key: string;
  description: string;
  quantity: string;
  // null means no unit: only the quantity shows.
  unitType: UnitType | null;
  unitPrice: string;
  taxRate: string;
  // null while a draft line's amounts are invalid: the typed values then show as-is.
  lineTotal: string | null;
};

export type InvoiceDocumentData = {
  // An estimate reads "ESTIMATE" and labels dueDate as the expiry date. Defaults to invoice.
  kind?: "invoice" | "estimate";
  number: string | null;
  issueDate: string | null; // YYYY-MM-DD
  dueDate: string | null; // YYYY-MM-DD; an estimate's expiry date
  // "Net 30" or "Due on receipt"; null hides the item.
  paymentTerms: string | null;
  currency: string;
  from: {
    name: string;
    email: string | null;
    phone: string | null;
    website: string | null;
    taxId: string | null;
    address: string | null;
    // The versioned /api/logo URL; null shows no logo.
    logoUrl: string | null;
  } | null;
  billTo: { name: string; companyName: string | null; email: string | null; billingAddress: string | null } | null;
  lines: InvoiceDocumentLine[];
  subtotal: string;
  // Shown between Subtotal and Tax when the amount is above zero.
  discount: { label: string; amount: string } | null;
  taxTotal: string;
  total: string;
  totalTooLarge?: boolean;
  notes: string | null;
  paymentInstructions: string | null;
  // From Settings, read at render time; null hides it.
  footerText: string | null;
};

// "Discount" for a fixed amount, "Discount (10%)" for a percentage.
export function discountLabel(type: "FIXED" | "PERCENT", value: string): string {
  return type === "PERCENT" ? `Discount (${formatPercent(value)})` : "Discount";
}

const Muted = ({ children }: { children: ReactNode }) => <span className="text-muted-foreground">{children}</span>;

const Heading = ({ children }: { children: ReactNode }) => (
  <h3 className="mb-1.5 text-xs font-semibold tracking-wider text-muted-foreground uppercase">{children}</h3>
);

export function InvoiceDocument({ data }: { data: InvoiceDocumentData }) {
  const money = (amount: string) => formatMoney(amount, data.currency);
  const date = (value: string | null) => (value ? formatDate(value) : <Muted>Not set</Muted>);
  const estimate = data.kind === "estimate";

  return (
    <article className="grid gap-8 rounded-xl border bg-card p-6 text-sm text-card-foreground shadow-sm sm:p-10 print:rounded-none print:border-0 print:bg-transparent print:p-0 print:text-black print:shadow-none">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="grid gap-3">
          {data.from?.logoUrl && (
            // Decorative: the business name sits right below it. A same-origin,
            // auth-checked route, so not a next/image candidate.
            // eslint-disable-next-line @next/next/no-img-element
            <img src={data.from.logoUrl} alt="" className="max-h-16 max-w-48 object-contain object-left" />
          )}
          <p className="text-lg font-semibold break-words">{data.from?.name ?? <Muted>Your business</Muted>}</p>
        </div>
        <div className="text-right">
          <h2 className="text-2xl font-bold tracking-tight">{estimate ? "ESTIMATE" : "INVOICE"}</h2>
          <p className="mt-1 tabular-nums">{data.number ?? <Muted>Assigned when saved</Muted>}</p>
        </div>
      </header>

      <div className="grid gap-6 sm:grid-cols-2">
        <section>
          <Heading>From</Heading>
          {data.from ? (
            <div className="grid gap-0.5 break-words">
              <span className="font-medium">{data.from.name}</span>
              {data.from.email && <span>{data.from.email}</span>}
              {data.from.phone && <span>{data.from.phone}</span>}
              {/* Plain text, never a link: the value is user-typed. */}
              {data.from.website && <span>{data.from.website}</span>}
              {data.from.address && <span className="whitespace-pre-line">{data.from.address}</span>}
              {data.from.taxId && <span>Tax ID: {data.from.taxId}</span>}
            </div>
          ) : (
            <Link href="/settings" className="text-muted-foreground underline underline-offset-4">
              Add your business details in Settings
            </Link>
          )}
        </section>
        <section>
          <Heading>Bill to</Heading>
          {data.billTo ? (
            <div className="grid gap-0.5 break-words">
              <span className="font-medium">{data.billTo.name}</span>
              {data.billTo.companyName && <span>{data.billTo.companyName}</span>}
              {data.billTo.email && <span>{data.billTo.email}</span>}
              {data.billTo.billingAddress && <span className="whitespace-pre-line">{data.billTo.billingAddress}</span>}
            </div>
          ) : (
            <Muted>Choose a client</Muted>
          )}
        </section>
      </div>

      <dl className="grid grid-cols-2 gap-4 sm:max-w-lg sm:grid-cols-3">
        <div>
          <dt className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">Issue date</dt>
          <dd className="mt-1">{date(data.issueDate)}</dd>
        </div>
        <div>
          <dt className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">{estimate ? "Expiry date" : "Due date"}</dt>
          <dd className="mt-1">{date(data.dueDate)}</dd>
        </div>
        {data.paymentTerms && (
          <div>
            <dt className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">Payment terms</dt>
            <dd className="mt-1">{data.paymentTerms}</dd>
          </div>
        )}
      </dl>

      <div className="overflow-x-auto print:overflow-visible">
        <table className="w-full min-w-[28rem] border-collapse print:min-w-0">
          <thead>
            <tr className="border-b text-left text-xs font-semibold tracking-wider text-muted-foreground uppercase">
              <th scope="col" className="py-2 pr-3 font-semibold">Description</th>
              <th scope="col" className="px-3 py-2 text-right font-semibold">Qty</th>
              <th scope="col" className="px-3 py-2 text-right font-semibold">Unit price</th>
              <th scope="col" className="px-3 py-2 text-right font-semibold">Tax</th>
              <th scope="col" className="py-2 pl-3 text-right font-semibold">Amount</th>
            </tr>
          </thead>
          <tbody>
            {data.lines.length === 0 ? (
              <tr>
                <td colSpan={5} className="py-4 text-center">
                  <Muted>No line items yet</Muted>
                </td>
              </tr>
            ) : (
              data.lines.map((line) => {
                const valid = line.lineTotal !== null;
                return (
                  <tr key={line.key} className="border-b align-top last:border-b-0 print:break-inside-avoid">
                    <td className="py-2.5 pr-3 break-words">{line.description || <Muted>No description</Muted>}</td>
                    <td className="px-3 py-2.5 text-right whitespace-nowrap tabular-nums">
                      {valid
                        ? formatQuantityWithUnit(line.quantity, line.unitType)
                        : line.unitType
                          ? `${line.quantity} ${unitLabel(line.unitType)}`
                          : line.quantity}
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{valid ? money(line.unitPrice) : line.unitPrice}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{valid ? formatPercent(line.taxRate) : line.taxRate}</td>
                    <td className="py-2.5 pl-3 text-right tabular-nums">
                      {line.lineTotal !== null ? money(line.lineTotal) : <Muted>-</Muted>}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      <dl className="ml-auto grid w-full max-w-72 grid-cols-[1fr_auto] gap-x-6 gap-y-1.5 border-t pt-4 print:break-inside-avoid">
        <dt className="text-muted-foreground">Subtotal</dt>
        <dd className="text-right tabular-nums">{money(data.subtotal)}</dd>
        {data.discount && data.discount.amount !== "0.00" && (
          <>
            <dt className="text-muted-foreground">{data.discount.label}</dt>
            <dd className="text-right tabular-nums">−{money(data.discount.amount)}</dd>
          </>
        )}
        <dt className="text-muted-foreground">Tax</dt>
        <dd className="text-right tabular-nums">{money(data.taxTotal)}</dd>
        <dt className="text-base font-semibold">Total</dt>
        <dd className="text-right text-base font-semibold tabular-nums">
          {data.totalTooLarge ? <span className="text-destructive">Too large</span> : money(data.total)}
        </dd>
      </dl>

      {data.paymentInstructions && (
        <section>
          <Heading>Payment instructions</Heading>
          <p className="break-words whitespace-pre-line">{data.paymentInstructions}</p>
        </section>
      )}

      {data.notes && (
        <section>
          <Heading>Notes</Heading>
          <p className="break-words whitespace-pre-line">{data.notes}</p>
        </section>
      )}

      {data.footerText && (
        <footer className="border-t pt-4 text-center text-muted-foreground break-words whitespace-pre-line print:break-inside-avoid">
          {data.footerText}
        </footer>
      )}
    </article>
  );
}
