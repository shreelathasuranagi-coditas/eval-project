import type { IncidentStatus, Severity } from "@/lib/types";

/**
 * Shared color maps (incident-lifecycle-design.md): "implement as a shared
 * severityBadgeVariant/statusBadgeVariant map, consistent with
 * designs/design-system/styles.css badge tokens." Every component that
 * renders a severity/status Badge (dashboard table, detail panel, dialogs)
 * must use these instead of inlining its own color logic.
 */
export const severityBadgeVariant: Record<Severity, string> = {
  SEV1: "border-transparent bg-danger-500/15 text-danger-400",
  SEV2: "border-transparent bg-orange-500/15 text-orange-400",
  SEV3: "border-transparent bg-amber-500/15 text-amber-400",
  SEV4: "border-transparent bg-neutral-500/15 text-neutral-300",
};

export const statusBadgeVariant: Record<IncidentStatus, string> = {
  investigating: "border-transparent bg-amber-500/15 text-amber-400",
  identified: "border-transparent bg-blue-500/15 text-blue-300",
  monitoring: "border-transparent bg-teal-500/15 text-teal-300",
  resolved: "border-transparent bg-emerald-500/15 text-emerald-400",
};
