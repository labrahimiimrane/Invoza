// Client-safe invoice status rules. Keep this free of server imports: the
// status badge and status form import it.
import { Prisma } from "@/app/generated/prisma/browser";

// Users set only Draft, Unpaid and Cancelled. Paid, Partially Paid and Overdue
// are derived at request time from payments and the due date. The Prisma
// InvoiceStatus enum also keeps PAID and OVERDUE as legacy values that are never
// stored; PARTIALLY_PAID is a display value only.
export type DisplayStatus = "DRAFT" | "UNPAID" | "PARTIALLY_PAID" | "PAID" | "OVERDUE" | "CANCELLED";
export type SettableStatus = "DRAFT" | "UNPAID" | "CANCELLED";
type StoredStatus = SettableStatus | "PAID" | "OVERDUE";

export const SETTABLE_STATUSES: readonly SettableStatus[] = ["DRAFT", "UNPAID", "CANCELLED"];

// Every status in picker order. Only SETTABLE_STATUSES can be chosen; the rest are derived.
export const DISPLAY_STATUSES: readonly DisplayStatus[] = ["DRAFT", "UNPAID", "PARTIALLY_PAID", "PAID", "OVERDUE", "CANCELLED"];

export type UpdateStatusResult = { success: true; status: SettableStatus } | { success: false; error: string };

export const isSettableStatus = (value: unknown): value is SettableStatus =>
  typeof value === "string" && (SETTABLE_STATUSES as readonly string[]).includes(value);

// A legacy stored PAID or OVERDUE counts as Unpaid.
export const settableStatus = (status: StoredStatus): SettableStatus =>
  status === "DRAFT" || status === "CANCELLED" ? status : "UNPAID";

export const STATUS_LABELS: Record<DisplayStatus, string> = {
  DRAFT: "Draft",
  UNPAID: "Unpaid",
  PARTIALLY_PAID: "Partially paid",
  PAID: "Paid",
  OVERDUE: "Overdue",
  CANCELLED: "Cancelled",
};

// total and paid are 2-decimal money strings; dueDate and today are YYYY-MM-DD
// strings, which compare correctly as strings. Draft and Cancelled are never
// overdue, and the due date itself is not overdue. Overdue wins over Partially Paid.
export function deriveStatus(input: {
  status: StoredStatus;
  total: string;
  paid: string;
  dueDate: string;
  today: string;
}): DisplayStatus {
  const status = settableStatus(input.status);
  if (status !== "UNPAID") return status;
  const paid = new Prisma.Decimal(input.paid);
  if (paid.greaterThanOrEqualTo(input.total)) return "PAID";
  if (input.dueDate < input.today) return "OVERDUE";
  return paid.greaterThan(0) ? "PARTIALLY_PAID" : "UNPAID";
}

// Today's UTC calendar date, matching how @db.Date columns read as UTC midnight.
export const todayUTC = () => new Date().toISOString().slice(0, 10);
