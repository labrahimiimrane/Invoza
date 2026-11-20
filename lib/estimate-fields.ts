// Client-safe estimate form constants, shared by the form and the server parser.
import { formatInvoiceNumber } from "@/lib/invoice-fields";

export const ESTIMATE_FIELDS = ["clientId", "currency", "issueDate", "expiryDate", "notes"] as const;
export type EstimateField = (typeof ESTIMATE_FIELDS)[number];

// Create and update redirect on success, so their results only hold failures.
// fieldErrors keys: the ESTIMATE_FIELDS, "discountValue", "items", "items.<index>.<field>".
export type EstimateFailure = { success: false; error: string; fieldErrors?: Record<string, string> };

// Estimates have their own fixed-prefix sequence: EST-0001, EST-0002...
export const ESTIMATE_PREFIX = "EST-";
export const formatEstimateNumber = (value: number) => formatInvoiceNumber(ESTIMATE_PREFIX, value);

export const EXPIRY_BEFORE_ISSUE_ERROR = "Expiry date can't be before the issue date";
