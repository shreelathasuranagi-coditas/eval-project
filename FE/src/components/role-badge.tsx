import { Badge, type BadgeProps } from "@/components/ui/badge";
import { ROLE_LABELS, type Role } from "@/lib/types";

/**
 * Shared role-color/label mapping (roles-permissions-plan.md Section 4):
 * Org Admin = purple, Responder = blue, Viewer = gray. This is the single
 * authoritative `RoleBadge` — reused by the org switcher, org selector, the
 * Members & Roles table, and (by later modules) incident responder/assignee
 * pickers. Falls back to a gray badge with the raw value for any
 * unrecognized role string so it degrades gracefully rather than throwing.
 */
function roleBadgeVariant(role: string): BadgeProps["variant"] {
  if (role === "org_admin") return "purple";
  if (role === "responder") return "blue";
  return "gray";
}

export function RoleBadge({ role, className }: { role: string; className?: string }) {
  return (
    <Badge variant={roleBadgeVariant(role)} className={className}>
      {ROLE_LABELS[role as Role] ?? role}
    </Badge>
  );
}
