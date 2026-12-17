import { useOrg } from "@/context/OrgContext";
import type { Role } from "@/lib/types";

/**
 * Route-level role gate (roles-permissions-plan.md Section 4). Returns
 * whether the active membership's `currentRole` is in `roles` — `false`
 * while `OrgContext` hasn't resolved yet (treat as "not yet allowed", never
 * as "allowed"), re-evaluated automatically whenever `currentRole` changes
 * (org switch, or `OrgContext` re-fetching memberships).
 *
 * Primarily defense-in-depth: the nav item that links to a role-gated route
 * is itself hidden via `RoleGate`, so this mostly guards against direct
 * URL navigation. Pair with `components/require-role.tsx` for whole-page
 * gating that also renders the correct loading/denied state.
 */
export function useRequireRole(roles: Role[]): boolean {
  const { currentRole } = useOrg();
  return currentRole !== null && roles.includes(currentRole as Role);
}
