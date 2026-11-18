import { Badge } from "@/components/ui/badge";
import { STATUS_LABELS, type DisplayStatus } from "@/lib/invoice-status";

const VARIANTS = {
  DRAFT: "outline",
  UNPAID: "secondary",
  PAID: "default",
  OVERDUE: "destructive",
} as const satisfies Record<DisplayStatus, string>;

// The label is always shown as text, so status never relies on colour alone.
export function StatusBadge({ status }: { status: DisplayStatus }) {
  return <Badge variant={VARIANTS[status]}>{STATUS_LABELS[status]}</Badge>;
}
