// Pieces shared by the invoice and estimate forms: line and discount state
// helpers, the discount control, the live totals and the preview mapping.
// No hooks, so both client forms (and their tests) can use them freely.
import { formatMoney } from "@/lib/money";
import type { DiscountField, InvoiceLineInput, LineField } from "@/lib/invoice-fields";
import type { InvoicePreview } from "@/lib/invoice-math";
import { isUnitType } from "@/lib/units";
import { discountLabel, type InvoiceDocumentData } from "@/components/invoices/invoice-document";
import { SELECT_CLASS } from "@/components/invoices/line-items";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export const NO_DISCOUNT: Record<DiscountField, string> = { discountType: "", discountValue: "" };

const EMPTY_LINE: Record<LineField, string> = {
  serviceId: "",
  description: "",
  quantity: "1",
  unitType: "",
  unitPrice: "",
  taxRate: "0",
};

export const blankLine = (defaultTaxRate: string | null): Record<LineField, string> => ({
  ...EMPTY_LINE,
  taxRate: defaultTaxRate ?? EMPTY_LINE.taxRate,
});

let nextLineKey = 0;
export const newLine = (values: Record<LineField, string> = EMPTY_LINE): InvoiceLineInput => ({
  key: `line-${nextLineKey++}`,
  ...values,
});

// Valid lines show formatted amounts; incomplete ones show what was typed and "-".
export const previewLines = (lines: InvoiceLineInput[], preview: InvoicePreview): InvoiceDocumentData["lines"] =>
  lines.map((line, index) => {
    const amounts = preview.lines[index];
    const valid = amounts?.lineTotal != null && !amounts.tooLarge;
    return {
      key: line.key,
      description: line.description.trim(),
      quantity: valid ? line.quantity.trim() : line.quantity,
      unitType: isUnitType(line.unitType) ? line.unitType : null,
      unitPrice: valid ? line.unitPrice.trim() : line.unitPrice,
      taxRate: valid ? line.taxRate.trim() : line.taxRate,
      lineTotal: valid ? amounts.lineTotal : null,
    };
  });

export const previewDiscount = (
  discount: Record<DiscountField, string>,
  preview: InvoicePreview,
): InvoiceDocumentData["discount"] =>
  discount.discountType === "FIXED" || discount.discountType === "PERCENT"
    ? { label: discountLabel(discount.discountType, discount.discountValue.trim()), amount: preview.discountTotal }
    : null;

type DiscountFieldsProps = {
  discount: Record<DiscountField, string>;
  currency: string;
  error?: string;
  onChange: (patch: Partial<Record<DiscountField, string>>) => void;
};

// One optional invoice or estimate discount. Choosing None clears the value.
export function DiscountFields({ discount, currency, error, onChange }: DiscountFieldsProps) {
  const hasType = discount.discountType !== "";
  return (
    <div className="grid items-start gap-5 sm:max-w-md sm:grid-cols-2">
      <div className="grid gap-2">
        <Label htmlFor="discountType">Discount</Label>
        <select
          id="discountType"
          value={discount.discountType}
          onChange={(event) =>
            onChange(event.target.value === "" ? { discountType: "", discountValue: "" } : { discountType: event.target.value })
          }
          className={SELECT_CLASS}
        >
          <option value="">None</option>
          <option value="FIXED">Fixed amount</option>
          <option value="PERCENT">Percentage</option>
        </select>
      </div>
      {hasType && (
        <div className="grid gap-2">
          <Label htmlFor="discountValue">
            {discount.discountType === "PERCENT" ? "Discount (%)" : `Discount (${currency})`}
          </Label>
          <Input
            id="discountValue"
            inputMode="decimal"
            value={discount.discountValue}
            onChange={(event) => onChange({ discountValue: event.target.value })}
            {...(error ? { "aria-invalid": true, "aria-describedby": "discountValue-error" } : {})}
          />
          {error && (
            <p id="discountValue-error" className="text-sm text-destructive">
              {error}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

// Live subtotal, discount, tax and total. No live region: announcing every keystroke
// would flood screen readers, and the values are plain text on the page.
export function InvoiceSummary({
  preview,
  discount,
  currency,
}: {
  preview: InvoicePreview;
  discount: Record<DiscountField, string>;
  currency: string;
}) {
  const tooLarge = <span className="text-destructive">Too large</span>;
  const applied = preview.discountTotal !== "0.00" && (discount.discountType === "FIXED" || discount.discountType === "PERCENT");
  // Explain a discount that is chosen and typed but left out of the totals.
  const notApplied = discount.discountType !== "" && discount.discountValue.trim() !== "" ? preview.discountNotApplied : null;
  return (
    <div className="grid gap-2 border-t pt-4 sm:ml-auto sm:w-72">
      <dl className="grid grid-cols-[1fr_auto] gap-x-6 gap-y-1.5 text-sm">
        <dt className="text-muted-foreground">Subtotal</dt>
        <dd className="text-right tabular-nums">{formatMoney(preview.subtotal, currency)}</dd>
        {applied && (
          <>
            <dt className="text-muted-foreground">
              {discountLabel(discount.discountType as "FIXED" | "PERCENT", discount.discountValue.trim())}
            </dt>
            <dd className="text-right tabular-nums">−{formatMoney(preview.discountTotal, currency)}</dd>
          </>
        )}
        <dt className="text-muted-foreground">Tax</dt>
        <dd className="text-right tabular-nums">{formatMoney(preview.taxTotal, currency)}</dd>
        <dt className="text-base font-semibold">Total</dt>
        <dd className="text-right text-base font-semibold tabular-nums">
          {preview.totalTooLarge ? tooLarge : formatMoney(preview.total, currency)}
        </dd>
      </dl>
      {preview.incompleteCount > 0 && (
        <p className="text-sm text-muted-foreground">Incomplete lines aren&apos;t included yet.</p>
      )}
      {notApplied && <p className="text-sm text-muted-foreground">Discount not applied: {notApplied}</p>}
    </div>
  );
}
