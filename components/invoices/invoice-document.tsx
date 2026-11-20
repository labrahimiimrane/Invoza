// The invoice as it will print. Rendered by the invoice page (server) and by the
// live preview in the invoice form (client), so it must stay free of hooks,
// "use client" and server imports.
import type { ReactNode } from "react";
import Link from "next/link";
import { formatMoney, formatPercent } from "@/lib/money";
import { formatQuantityWithUnit, unitLabel, type UnitType } from "@/lib/units";
import { formatDate } from "@/lib/utils";
import { DEFAULT_INVOICE_TEMPLATE, type InvoiceTemplate } from "@/lib/invoice-templates";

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
  // The layout from Settings, read at render time. Defaults to Classic.
  template?: InvoiceTemplate;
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

const Heading = ({ className, children }: { className: string; children: ReactNode }) => (
  <h3 className={`mb-1.5 ${className}`}>{children}</h3>
);

// Each template restyles the same content tree; only these class strings differ,
// so every template shows the same fields in the same order. Classic is the
// original layout. Print must stay legible without background printing, so
// shaded areas also carry a border there.
const PRINT_RESET =
  "print:rounded-none print:border-0 print:bg-transparent print:p-0 print:text-black print:shadow-none";
const CLASSIC_LABEL = "text-xs font-semibold tracking-wider text-muted-foreground uppercase";

type TemplateStyles = {
  article: string;
  header: string;
  brand: string;
  businessName: string;
  titleBlock: string;
  title: string;
  // Wraps the parties and the dates; `contents` keeps them direct rows of the article.
  meta: string;
  parties: string;
  dates: string;
  label: string;
  headRow: string;
  headCell: string;
  bodyCell: string;
  totals: string;
  totalsLabel: string;
  totalsValue: string;
  totalLabel: string;
  totalValue: string;
  footer: string;
};

const STYLES: Record<InvoiceTemplate, TemplateStyles> = {
  CLASSIC: {
    article: `grid gap-8 rounded-xl border bg-card p-6 text-sm text-card-foreground shadow-sm sm:p-10 ${PRINT_RESET}`,
    header: "flex flex-wrap items-start justify-between gap-4",
    brand: "grid gap-3",
    businessName: "text-lg font-semibold break-words",
    titleBlock: "text-right",
    title: "text-2xl font-bold tracking-tight",
    meta: "contents",
    parties: "grid gap-6 sm:grid-cols-2",
    dates: "grid grid-cols-2 gap-4 sm:max-w-lg sm:grid-cols-3",
    label: CLASSIC_LABEL,
    headRow: `border-b text-left ${CLASSIC_LABEL}`,
    headCell: "py-2",
    bodyCell: "py-2.5",
    totals: "ml-auto grid w-full max-w-72 grid-cols-[1fr_auto] gap-x-6 gap-y-1.5 border-t pt-4 print:break-inside-avoid",
    totalsLabel: "text-muted-foreground",
    totalsValue: "text-right tabular-nums",
    totalLabel: "text-base font-semibold",
    totalValue: "text-right text-base font-semibold tabular-nums",
    footer: "border-t pt-4 text-center text-muted-foreground break-words whitespace-pre-line print:break-inside-avoid",
  },
  MODERN: {
    article: `grid gap-8 rounded-xl border bg-card p-6 text-sm text-card-foreground shadow-sm sm:p-10 ${PRINT_RESET}`,
    // Title on the left, business on the right.
    header: "flex flex-row-reverse flex-wrap items-start justify-between gap-4 border-b pb-6",
    brand: "grid justify-items-end gap-3 text-right",
    businessName: "text-lg font-semibold break-words",
    titleBlock: "text-left",
    title: "text-3xl font-bold tracking-tight",
    meta: "contents",
    parties: "grid gap-6 sm:grid-cols-2",
    dates: "grid grid-cols-2 gap-4 sm:max-w-lg sm:grid-cols-3",
    label: "text-xs font-semibold text-muted-foreground",
    headRow: "border-b bg-muted text-left text-xs font-semibold text-muted-foreground print:bg-transparent",
    headCell: "py-2.5 first:pl-3 last:pr-3",
    bodyCell: "py-2.5 first:pl-3 last:pr-3",
    totals: "ml-auto grid w-full max-w-72 grid-cols-[1fr_auto] gap-y-1.5 print:break-inside-avoid",
    totalsLabel: "px-3 text-muted-foreground",
    totalsValue: "px-3 text-right tabular-nums",
    totalLabel:
      "mt-1 rounded-l-md bg-muted px-3 py-2 text-base font-semibold print:rounded-none print:border-y print:bg-transparent",
    totalValue:
      "mt-1 rounded-r-md bg-muted px-3 py-2 text-right text-base font-semibold tabular-nums print:rounded-none print:border-y print:bg-transparent",
    footer: "border-t pt-4 text-center text-muted-foreground break-words whitespace-pre-line print:break-inside-avoid",
  },
  COMPACT: {
    article: `grid gap-5 rounded-xl border bg-card p-5 text-xs text-card-foreground shadow-sm sm:p-7 ${PRINT_RESET}`,
    header: "flex flex-wrap items-start justify-between gap-3",
    brand: "grid gap-2",
    businessName: "text-base font-semibold break-words",
    titleBlock: "text-right",
    title: "text-xl font-bold tracking-tight",
    // From, Bill to and the dates share one row.
    meta: "grid gap-4 sm:grid-cols-3",
    parties: "contents",
    dates: "grid content-start gap-2",
    label: "text-[0.625rem] font-semibold tracking-wider text-muted-foreground uppercase",
    headRow: "border-b text-left text-[0.625rem] font-semibold tracking-wider text-muted-foreground uppercase",
    headCell: "py-1.5",
    bodyCell: "py-1.5",
    totals: "ml-auto grid w-full max-w-64 grid-cols-[1fr_auto] gap-x-6 gap-y-1 border-t pt-3 print:break-inside-avoid",
    totalsLabel: "text-muted-foreground",
    totalsValue: "text-right tabular-nums",
    totalLabel: "text-sm font-semibold",
    totalValue: "text-right text-sm font-semibold tabular-nums",
    footer: "border-t pt-3 text-center text-muted-foreground break-words whitespace-pre-line print:break-inside-avoid",
  },
};

export function InvoiceDocument({ data }: { data: InvoiceDocumentData }) {
  const money = (amount: string) => formatMoney(amount, data.currency);
  const date = (value: string | null) => (value ? formatDate(value) : <Muted>Not set</Muted>);
  const estimate = data.kind === "estimate";
  const s = STYLES[data.template ?? DEFAULT_INVOICE_TEMPLATE];

  return (
    <article className={s.article}>
      <header className={s.header}>
        <div className={s.brand}>
          {data.from?.logoUrl && (
            // Decorative: the business name sits right below it. A same-origin,
            // auth-checked route, so not a next/image candidate.
            // eslint-disable-next-line @next/next/no-img-element
            <img src={data.from.logoUrl} alt="" className="max-h-16 max-w-48 object-contain object-left" />
          )}
          <p className={s.businessName}>{data.from?.name ?? <Muted>Your business</Muted>}</p>
        </div>
        <div className={s.titleBlock}>
          <h2 className={s.title}>{estimate ? "ESTIMATE" : "INVOICE"}</h2>
          <p className="mt-1 tabular-nums">{data.number ?? <Muted>Assigned when saved</Muted>}</p>
        </div>
      </header>

      <div className={s.meta}>
        <div className={s.parties}>
          <section>
            <Heading className={s.label}>From</Heading>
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
            <Heading className={s.label}>Bill to</Heading>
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

        <dl className={s.dates}>
          <div>
            <dt className={s.label}>Issue date</dt>
            <dd className="mt-1">{date(data.issueDate)}</dd>
          </div>
          <div>
            <dt className={s.label}>{estimate ? "Expiry date" : "Due date"}</dt>
            <dd className="mt-1">{date(data.dueDate)}</dd>
          </div>
          {data.paymentTerms && (
            <div>
              <dt className={s.label}>Payment terms</dt>
              <dd className="mt-1">{data.paymentTerms}</dd>
            </div>
          )}
        </dl>
      </div>

      <div className="overflow-x-auto print:overflow-visible">
        <table className="w-full min-w-[28rem] border-collapse print:min-w-0">
          <thead>
            <tr className={s.headRow}>
              <th scope="col" className={`${s.headCell} pr-3 font-semibold`}>Description</th>
              <th scope="col" className={`${s.headCell} px-3 text-right font-semibold`}>Qty</th>
              <th scope="col" className={`${s.headCell} px-3 text-right font-semibold`}>Unit price</th>
              <th scope="col" className={`${s.headCell} px-3 text-right font-semibold`}>Tax</th>
              <th scope="col" className={`${s.headCell} pl-3 text-right font-semibold`}>Amount</th>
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
                    <td className={`${s.bodyCell} pr-3 break-words`}>{line.description || <Muted>No description</Muted>}</td>
                    <td className={`${s.bodyCell} px-3 text-right whitespace-nowrap tabular-nums`}>
                      {valid
                        ? formatQuantityWithUnit(line.quantity, line.unitType)
                        : line.unitType
                          ? `${line.quantity} ${unitLabel(line.unitType)}`
                          : line.quantity}
                    </td>
                    <td className={`${s.bodyCell} px-3 text-right tabular-nums`}>{valid ? money(line.unitPrice) : line.unitPrice}</td>
                    <td className={`${s.bodyCell} px-3 text-right tabular-nums`}>{valid ? formatPercent(line.taxRate) : line.taxRate}</td>
                    <td className={`${s.bodyCell} pl-3 text-right tabular-nums`}>
                      {line.lineTotal !== null ? money(line.lineTotal) : <Muted>-</Muted>}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      <dl className={s.totals}>
        <dt className={s.totalsLabel}>Subtotal</dt>
        <dd className={s.totalsValue}>{money(data.subtotal)}</dd>
        {data.discount && data.discount.amount !== "0.00" && (
          <>
            <dt className={s.totalsLabel}>{data.discount.label}</dt>
            <dd className={s.totalsValue}>−{money(data.discount.amount)}</dd>
          </>
        )}
        <dt className={s.totalsLabel}>Tax</dt>
        <dd className={s.totalsValue}>{money(data.taxTotal)}</dd>
        <dt className={s.totalLabel}>Total</dt>
        <dd className={s.totalValue}>
          {data.totalTooLarge ? <span className="text-destructive">Too large</span> : money(data.total)}
        </dd>
      </dl>

      {data.paymentInstructions && (
        <section>
          <Heading className={s.label}>Payment instructions</Heading>
          <p className="break-words whitespace-pre-line">{data.paymentInstructions}</p>
        </section>
      )}

      {data.notes && (
        <section>
          <Heading className={s.label}>Notes</Heading>
          <p className="break-words whitespace-pre-line">{data.notes}</p>
        </section>
      )}

      {data.footerText && (
        <footer className={s.footer}>
          {data.footerText}
        </footer>
      )}
    </article>
  );
}
