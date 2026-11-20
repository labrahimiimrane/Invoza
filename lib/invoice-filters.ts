// Invoice list filters, read from the /invoices search params. Number, client,
// date and currency filters run in the database; status is derived per request
// from payments and today's date, so it is applied after loading.
import type { Prisma } from "@/app/generated/prisma/client";
import { isCurrencyCode } from "@/lib/business-profile";
import { isValidId } from "@/lib/form";
import { isCalendarDate } from "@/lib/invoice-fields";
import { STATUS_LABELS, deriveStatus, type DisplayStatus } from "@/lib/invoice-status";

export const MAX_SEARCH_LENGTH = 100;
export const RANGE_ERROR = "Start date must be on or before the end date";

export type SearchParams = Record<string, string | string[] | undefined>;

export type InvoiceFilters = {
  q?: string;
  clientId?: string;
  currency?: string;
  status?: DisplayStatus;
  // Applied issue-date bounds, inclusive, YYYY-MM-DD. Left out on a reversed range.
  from?: string;
  to?: string;
  // Valid dates as entered, for the inputs to redisplay even when not applied.
  fromInput?: string;
  toInput?: string;
  rangeError?: string;
};

const isDisplayStatus = (value: string): value is DisplayStatus => Object.hasOwn(STATUS_LABELS, value);

export function parseInvoiceFilters(params: SearchParams): InvoiceFilters {
  const read = (name: string) => {
    const value = params[name];
    return (Array.isArray(value) ? value[0] : value)?.trim() ?? "";
  };

  const filters: InvoiceFilters = {};
  const q = read("q").slice(0, MAX_SEARCH_LENGTH).trim();
  if (q) filters.q = q;
  const clientId = read("client");
  if (clientId && isValidId(clientId)) filters.clientId = clientId;
  const currency = read("currency");
  if (currency && isCurrencyCode(currency)) filters.currency = currency;
  const status = read("status");
  if (isDisplayStatus(status)) filters.status = status;

  const from = read("from");
  const to = read("to");
  if (isCalendarDate(from)) filters.fromInput = from;
  if (isCalendarDate(to)) filters.toInput = to;
  // ISO dates compare correctly as strings.
  if (filters.fromInput && filters.toInput && filters.fromInput > filters.toInput) {
    filters.rangeError = RANGE_ERROR;
  } else {
    if (filters.fromInput) filters.from = filters.fromInput;
    if (filters.toInput) filters.to = filters.toInput;
  }
  return filters;
}

export const hasActiveFilters = (filters: InvoiceFilters) =>
  Boolean(filters.q || filters.clientId || filters.currency || filters.status || filters.fromInput || filters.toInput);

const toDate = (value: string) => new Date(`${value}T00:00:00Z`);

// Prisma sends `contains` to PostgreSQL as ILIKE '%' || $1 || '%' without
// escaping, so % and _ would act as wildcards. Backslash is ILIKE's default escape.
export const escapeLike = (value: string) => value.replace(/[\\%_]/g, "\\$&");

// Always scoped to the session user; the filters only narrow that set.
export function invoiceWhere(userId: string, filters: InvoiceFilters = {}): Prisma.InvoiceWhereInput {
  const where: Prisma.InvoiceWhereInput = { userId };
  if (filters.q) {
    const match = { contains: escapeLike(filters.q), mode: "insensitive" as const };
    where.OR = [{ number: match }, { clientName: match }, { clientCompanyName: match }];
  }
  if (filters.clientId) where.clientId = filters.clientId;
  if (filters.currency) where.currency = filters.currency;
  if (filters.from || filters.to) {
    where.issueDate = {
      ...(filters.from && { gte: toDate(filters.from) }),
      ...(filters.to && { lte: toDate(filters.to) }),
    };
  }
  return where;
}

// Matches the status each row's badge shows, so Unpaid excludes Overdue and
// Partially Paid. `today` is YYYY-MM-DD, UTC.
export function filterByStatus<T extends Omit<Parameters<typeof deriveStatus>[0], "today">>(
  items: T[],
  status: DisplayStatus | undefined,
  today: string,
): T[] {
  if (!status) return items;
  return items.filter((item) => deriveStatus({ ...item, today }) === status);
}
