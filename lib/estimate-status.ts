// Client-safe estimate status rules. Keep this free of server imports: the
// status badge and status form import it.

// All four are stored and set by hand. Expired is display-only: a Draft or Sent
// estimate past its expiry date. Accepted and Declined are never Expired.
export type SettableEstimateStatus = "DRAFT" | "SENT" | "ACCEPTED" | "DECLINED";
export type EstimateDisplayStatus = SettableEstimateStatus | "EXPIRED";

export const SETTABLE_ESTIMATE_STATUSES: readonly SettableEstimateStatus[] = ["DRAFT", "SENT", "ACCEPTED", "DECLINED"];

export type UpdateEstimateStatusResult =
  | { success: true; status: SettableEstimateStatus }
  | { success: false; error: string };

export const isSettableEstimateStatus = (value: unknown): value is SettableEstimateStatus =>
  typeof value === "string" && (SETTABLE_ESTIMATE_STATUSES as readonly string[]).includes(value);

export const ESTIMATE_STATUS_LABELS: Record<EstimateDisplayStatus, string> = {
  DRAFT: "Draft",
  SENT: "Sent",
  ACCEPTED: "Accepted",
  DECLINED: "Declined",
  EXPIRED: "Expired",
};

// expiryDate and today are YYYY-MM-DD strings, which compare correctly as
// strings. The expiry date itself is not expired.
export function deriveEstimateStatus(input: {
  status: SettableEstimateStatus;
  expiryDate: string;
  today: string;
}): EstimateDisplayStatus {
  const open = input.status === "DRAFT" || input.status === "SENT";
  return open && input.expiryDate < input.today ? "EXPIRED" : input.status;
}

export type LinkedInvoice = { id: string; number: string };

export type EstimateConversionBlock =
  | { reason: "NOT_ACCEPTED" }
  | { reason: "CONVERTED"; invoice: LinkedInvoice };

// Only an Accepted estimate with no linked invoice can be converted. Accepted is
// never Expired, so the stored status is enough. Null means it can be converted.
export function estimateConversionBlock(input: {
  status: SettableEstimateStatus;
  invoice: LinkedInvoice | null;
}): EstimateConversionBlock | null {
  if (input.invoice) return { reason: "CONVERTED", invoice: input.invoice };
  if (input.status !== "ACCEPTED") return { reason: "NOT_ACCEPTED" };
  return null;
}
