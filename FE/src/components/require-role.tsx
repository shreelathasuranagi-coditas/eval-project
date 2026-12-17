import type { ReactNode } from "react";

import { PermissionDeniedState } from "@/components/permission-denied-state";
import { useOrg } from "@/context/OrgContext";
import { useRequireRole } from "@/hooks/use-require-role";
import type { Role } from "@/lib/types";

/**
 * Whole-page role guard — nest INSIDE `RequireAuth` + `RequireActiveOrg`
 * (same composition pattern as `components/require-active-org.tsx`).
 * Renders nothing while `OrgContext` is still resolving (avoids a flash of
 * the denied state), the shared `PermissionDeniedState` once resolved if
 * `currentRole` isn't in `allow`, or `children` otherwise.
 */
export function RequireRole({ allow, children }: { allow: Role[]; children: ReactNode }) {
  const { status } = useOrg();
  const allowed = useRequireRole(allow);

  if (status === "idle" || status === "loading") {
    return null;
  }

  if (!allowed) {
    return <PermissionDeniedState />;
  }

  return <>{children}</>;
}
