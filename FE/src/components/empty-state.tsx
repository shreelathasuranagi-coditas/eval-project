import type { ReactNode } from "react";

/**
 * Generic empty-state block, reused across the app wherever a filtered/
 * empty list needs distinct copy from "nothing has ever been created here"
 * (incident-lifecycle-design.md: "No active incidents" vs "No incidents
 * match filters" are deliberately different states, not the same copy).
 */
export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border py-16 text-center">
      <p className="text-sm font-medium text-foreground">{title}</p>
      {description && <p className="max-w-sm text-sm text-muted-foreground">{description}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}
