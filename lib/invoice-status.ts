// Client-safe invoice status rules. Keep this free of server imports: the
// status badge and status form import it.

// Mirrors the Prisma InvoiceStatus enum. OVERDUE stays in the enum but the app
// never stores it: overdue is derived from the due date at request time.
export type DisplayStatus = "DRAFT" | "UNPAID" | "PAID" | "OVERDUE";
export type StoredStatus = Exclude<DisplayStatus, "OVERDUE">;

export const STORED_STATUSES: readonly StoredStatus[] = ["DRAFT", "UNPAID", "PAID"];

export type UpdateStatusResult = { success: true; status: StoredStatus } | { success: false; error: string };

export const isStoredStatus = (value: unknown): value is StoredStatus =>
  typeof value === "string" && (STORED_STATUSES as readonly string[]).includes(value);

export const STATUS_LABELS: Record<DisplayStatus, string> = {
  DRAFT: "Draft",
  UNPAID: "Unpaid",
  PAID: "Paid",
  OVERDUE: "Overdue",
};

// An unpaid invoice is overdue once its due date is before `today`; the due date
// itself is not overdue. Dates are YYYY-MM-DD strings, which compare correctly as
// strings. A legacy stored OVERDUE row still shows as overdue.
export function displayStatus(status: DisplayStatus, dueDate: string, today: string): DisplayStatus {
  if (status === "UNPAID" && dueDate < today) return "OVERDUE";
  return status;
}

// Today's UTC calendar date, matching how @db.Date columns read as UTC midnight.
export const todayUTC = () => new Date().toISOString().slice(0, 10);
