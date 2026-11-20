import { Badge } from "@/components/ui/badge";
import { ESTIMATE_STATUS_LABELS, type EstimateDisplayStatus } from "@/lib/estimate-status";

const VARIANTS = {
  DRAFT: "outline",
  SENT: "secondary",
  ACCEPTED: "default",
  DECLINED: "outline",
  EXPIRED: "destructive",
} as const satisfies Record<EstimateDisplayStatus, string>;

// The label is always shown as text, so status never relies on colour alone.
export function EstimateStatusBadge({ status }: { status: EstimateDisplayStatus }) {
  return <Badge variant={VARIANTS[status]}>{ESTIMATE_STATUS_LABELS[status]}</Badge>;
}
