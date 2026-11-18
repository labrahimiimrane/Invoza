import { z } from "zod";
import { getBusinessProfile } from "@/lib/business-profile";
import { listClients } from "@/lib/clients";
import { isValidId } from "@/lib/form";
import { INVOICE_FIELDS, MAX_LINES, type CreateInvoiceResult } from "@/lib/invoice-fields";
import { calculateInvoice, type InvoiceAmounts } from "@/lib/invoice-math";
import { DECIMAL_2DP, RATE_2DP, isRateInRange } from "@/lib/money";
import { listServices } from "@/lib/services";
import { optionalText } from "@/lib/validation";

export const INVALID_ERROR = "Please fix the highlighted fields.";
const ITEMS_READ_ERROR = "Something went wrong reading the line items. Try again.";
const QUANTITY = /^\d{1,8}(\.\d{1,2})?$/;

// A real calendar date in YYYY-MM-DD form, compared as UTC midnight.
const isCalendarDate = (value: string) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
};

const dateField = z.string().trim().refine(isCalendarDate, "Enter a valid date");

const headerSchema = z
  .object({
    clientId: z.string().trim().refine(isValidId, "Choose a client"),
    issueDate: dateField,
    dueDate: dateField,
    notes: optionalText(2000, "Notes"),
  })
  // ISO dates compare correctly as strings.
  .refine((value) => value.dueDate >= value.issueDate, {
    path: ["dueDate"],
    message: "Due date can't be before the issue date",
  });

const lineSchema = z.object({
  serviceId: z
    .string()
    .refine((value) => value === "" || isValidId(value), "Choose a service or Custom item")
    .transform((value) => (value === "" ? null : value)),
  description: z.string().trim().min(1, "Describe this line").max(500, "Description must be 500 characters or fewer"),
  quantity: z
    .string()
    .trim()
    .refine((value) => QUANTITY.test(value) && /[1-9]/.test(value), "Enter a quantity greater than 0, up to 2 decimals"),
  unitPrice: z.string().trim().regex(DECIMAL_2DP, "Enter an amount like 150 or 150.50"),
  taxRate: z
    .string()
    .trim()
    .refine((value) => RATE_2DP.test(value) && isRateInRange(value), "Enter a rate between 0 and 100, up to 2 decimals"),
});

const itemsSchema = z
  .array(lineSchema)
  .min(1, "Please add at least one line item.")
  .max(MAX_LINES, `An invoice can have up to ${MAX_LINES} lines.`);

export type ParsedInvoice = {
  clientId: string;
  issueDate: Date;
  dueDate: Date;
  notes: string | null;
  items: z.output<typeof lineSchema>[];
  amounts: InvoiceAmounts;
};

const toDate = (value: string) => new Date(`${value}T00:00:00Z`);

const collect = (issues: z.core.$ZodIssue[], prefix: string[], into: Record<string, string>) => {
  for (const issue of issues) {
    const key = [...prefix, ...issue.path.map(String)].join(".");
    into[key || "items"] ??= issue.message;
  }
};

export function parseInvoiceForm(
  formData: FormData,
): { ok: true; data: ParsedInvoice } | { ok: false; result: CreateInvoiceResult } {
  const read = (name: string) => {
    const value = formData.get(name);
    return typeof value === "string" ? value : "";
  };

  let rawItems: unknown;
  try {
    rawItems = JSON.parse(read("items"));
  } catch {
    return { ok: false, result: { success: false, error: ITEMS_READ_ERROR } };
  }

  const fieldErrors: Record<string, string> = {};
  const header = headerSchema.safeParse(Object.fromEntries(INVOICE_FIELDS.map((field) => [field, read(field)])));
  if (!header.success) collect(header.error.issues, [], fieldErrors);

  const items = itemsSchema.safeParse(rawItems);
  if (!items.success) {
    // A non-array payload or wrong-typed line is a client bug, not user input.
    const malformed = items.error.issues.some(
      (issue) => issue.code === "invalid_type" && (issue.path.length === 0 || issue.path.length === 2),
    );
    if (malformed) return { ok: false, result: { success: false, error: ITEMS_READ_ERROR } };
    collect(items.error.issues, ["items"], fieldErrors);
  }

  if (!header.success || !items.success) {
    return { ok: false, result: { success: false, error: INVALID_ERROR, fieldErrors } };
  }

  const amounts = calculateInvoice(items.data);
  if (amounts.oversizedLines.length > 0) {
    for (const index of amounts.oversizedLines) fieldErrors[`items.${index}.unitPrice`] = "This line total is too large";
    return { ok: false, result: { success: false, error: INVALID_ERROR, fieldErrors } };
  }
  if (amounts.oversizedTotal) {
    return { ok: false, result: { success: false, error: "The invoice total is too large." } };
  }

  return {
    ok: true,
    data: {
      clientId: header.data.clientId,
      issueDate: toDate(header.data.issueDate),
      dueDate: toDate(header.data.dueDate),
      notes: header.data.notes,
      items: items.data,
      amounts,
    },
  };
}

export async function getInvoiceFormData() {
  const [profile, clients, services] = await Promise.all([getBusinessProfile(), listClients(), listServices()]);
  return { profile, clients, services };
}
