import type { ReactNode } from "react";

import { useOrg } from "@/context/OrgContext";
import type { Role } from "@/lib/types";

/**
 * `<RoleGate allow={['org_admin','responder']}>...</RoleGate>` —
 * roles-permissions-plan.md Section 4 / roles-permissions-design.md's
 * "hide, don't disable" rule: renders `children` only if the active
 * membership's `currentRole` (OrgContext) is in `allow`; renders nothing
 * otherwise. Cross-cutting — every other module's UI (nav items, action
 * buttons, incident mutation controls) composes this instead of ad hoc
 * per-feature role checks (ROLE-32).
 */
export function RoleGate({ allow, children }: { allow: Role[]; children: ReactNode }) {
  const { currentRole } = useOrg();
  if (!currentRole || !allow.includes(currentRole as Role)) {
    return null;
  }
  return <>{children}</>;
}
