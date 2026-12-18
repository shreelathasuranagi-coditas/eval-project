import { statusBadgeVariant } from "@/lib/incident-badges";
import { STATUS_LABELS, type IncidentStatus } from "@/lib/types";

export function StatusBadge({ status, className }: { status: IncidentStatus; className?: string }) {
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${statusBadgeVariant[status]} ${className ?? ""}`}
    >
      {STATUS_LABELS[status]}
    </span>
  );
}
