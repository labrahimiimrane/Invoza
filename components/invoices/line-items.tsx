"use client";

import { PlusIcon, Trash2Icon } from "lucide-react";
import { MAX_LINES, type InvoiceLineInput, type LineField } from "@/lib/invoice-fields";
import type { InvoicePreview } from "@/lib/invoice-math";
import { formatMoney } from "@/lib/money";
import type { ServiceDTO } from "@/lib/services";
import { UNIT_OPTIONS } from "@/lib/units";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

// Styled native <select>, matching the business-profile currency field.
export const SELECT_CLASS =
  "h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-base outline-none transition-colors focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 md:text-sm dark:bg-input/30";

// Rows switch to the one-line grid by their container's width, not the
// viewport's, so they also stack in the narrow split-view column.
const ROW_GRID = "grid gap-3 @4xl:grid-cols-[10rem_minmax(0,1fr)_5rem_6rem_7rem_5rem_7rem_2rem] @4xl:items-start";

type Props = {
  lines: InvoiceLineInput[];
  services: ServiceDTO[];
  // Live amounts from previewInvoice, one per line in the same order.
  amounts: InvoicePreview["lines"];
  currency: string;
  fieldErrors: Record<string, string>;
  onChange: (index: number, patch: Partial<InvoiceLineInput>) => void;
  onAdd: () => void;
  onRemove: (index: number) => void;
};

export function LineItems({ lines, services, amounts, currency, fieldErrors, onChange, onAdd, onRemove }: Props) {
  const pickService = (index: number, serviceId: string) => {
    const service = services.find((item) => item.id === serviceId);
    // Picking a service fills the line (still editable); "Custom item" keeps what was typed.
    onChange(
      index,
      service
        ? {
            serviceId,
            description: service.name,
            unitType: service.unitType,
            unitPrice: service.unitPrice,
            taxRate: service.defaultTaxRate,
          }
        : { serviceId: "" },
    );
  };

  return (
    <div className="@container grid gap-4">
      {fieldErrors.items && (
        <p id="items-error" tabIndex={-1} role="alert" className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {fieldErrors.items}
        </p>
      )}

      <div className={`${ROW_GRID} hidden text-sm font-medium text-muted-foreground @4xl:grid`} aria-hidden>
        <span>Service</span>
        <span>Description</span>
        <span>Qty</span>
        <span>Unit</span>
        <span>Unit price</span>
        <span>Tax (%)</span>
        <span className="text-right">Amount</span>
        <span />
      </div>

      <ol className="grid gap-4">
        {lines.map((line, index) => {
          const n = index + 1;
          const id = (field: LineField) => `items-${index}-${field}`;
          const error = (field: LineField) => fieldErrors[`items.${index}.${field}`];
          const a11y = (field: LineField) =>
            error(field) ? { "aria-invalid": true, "aria-describedby": `${id(field)}-error` } : {};
          const label = (field: LineField, text: string) => (
            <Label htmlFor={id(field)} className="text-xs @4xl:sr-only">
              <span className="sr-only">Line {n} </span>
              {text}
            </Label>
          );
          const message = (field: LineField) =>
            error(field) ? (
              <p id={`${id(field)}-error`} className="text-sm text-destructive">
                {error(field)}
              </p>
            ) : null;

          return (
            <li key={line.key} className={`${ROW_GRID} border-b pb-4 last:border-b-0 last:pb-0`}>
              <div className="grid gap-1.5">
                {label("serviceId", "Service")}
                <select
                  id={id("serviceId")}
                  value={line.serviceId}
                  onChange={(event) => pickService(index, event.target.value)}
                  className={SELECT_CLASS}
                  {...a11y("serviceId")}
                >
                  <option value="">Custom item</option>
                  {services.map((service) => (
                    <option key={service.id} value={service.id}>
                      {service.name}
                    </option>
                  ))}
                </select>
                {message("serviceId")}
              </div>
              <div className="grid gap-1.5">
                {label("description", "Description")}
                <Input
                  id={id("description")}
                  value={line.description}
                  onChange={(event) => onChange(index, { description: event.target.value })}
                  {...a11y("description")}
                />
                {message("description")}
              </div>
              <div className="grid gap-1.5">
                {label("quantity", "Qty")}
                <Input
                  id={id("quantity")}
                  inputMode="decimal"
                  autoComplete="off"
                  value={line.quantity}
                  onChange={(event) => onChange(index, { quantity: event.target.value })}
                  className="tabular-nums"
                  {...a11y("quantity")}
                />
                {message("quantity")}
              </div>
              <div className="grid gap-1.5">
                {label("unitType", "Unit")}
                <select
                  id={id("unitType")}
                  value={line.unitType}
                  onChange={(event) => onChange(index, { unitType: event.target.value })}
                  className={SELECT_CLASS}
                  {...a11y("unitType")}
                >
                  <option value="">No unit</option>
                  {UNIT_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
                {message("unitType")}
              </div>
              <div className="grid gap-1.5">
                {label("unitPrice", "Unit price")}
                <Input
                  id={id("unitPrice")}
                  inputMode="decimal"
                  autoComplete="off"
                  placeholder="0.00"
                  value={line.unitPrice}
                  onChange={(event) => onChange(index, { unitPrice: event.target.value })}
                  className="tabular-nums"
                  {...a11y("unitPrice")}
                />
                {message("unitPrice")}
              </div>
              <div className="grid gap-1.5">
                {label("taxRate", "Tax rate (%)")}
                <Input
                  id={id("taxRate")}
                  inputMode="decimal"
                  autoComplete="off"
                  value={line.taxRate}
                  onChange={(event) => onChange(index, { taxRate: event.target.value })}
                  className="tabular-nums"
                  {...a11y("taxRate")}
                />
                {message("taxRate")}
              </div>
              <div className="grid gap-1.5 @4xl:text-right">
                <span className="text-xs font-medium @4xl:sr-only">
                  <span className="sr-only">Line {n} </span>
                  Amount
                </span>
                <p className="flex h-8 items-center tabular-nums @4xl:justify-end">
                  {amounts[index]?.tooLarge ? (
                    <span className="text-destructive">Too large</span>
                  ) : amounts[index]?.lineTotal ? (
                    formatMoney(amounts[index].lineTotal, currency)
                  ) : (
                    <span className="text-muted-foreground">-</span>
                  )}
                </p>
              </div>
              <div className="flex items-end @4xl:pt-0">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={`Remove line ${n}`}
                  disabled={lines.length === 1}
                  onClick={() => onRemove(index)}
                >
                  <Trash2Icon />
                </Button>
              </div>
            </li>
          );
        })}
      </ol>

      <div>
        <Button type="button" variant="outline" onClick={onAdd} disabled={lines.length >= MAX_LINES}>
          <PlusIcon />
          Add line
        </Button>
      </div>
    </div>
  );
}
