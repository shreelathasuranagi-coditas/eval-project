import { Badge } from "@/components/ui/badge";
import { severityBadgeVariant } from "@/lib/incident-badges";
import type { Severity } from "@/lib/types";

export function SeverityBadge({ severity, className }: { severity: Severity; className?: string }) {
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${severityBadgeVariant[severity]} ${className ?? ""}`}
    >
      {severity}
    </span>
  );
}

// Re-export the generic Badge for call sites that just want a neutral pill.
export { Badge };
