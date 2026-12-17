import { NavLink } from "react-router-dom";

import { OrgSwitcher } from "@/components/org-switcher";
import { RoleGate } from "@/components/role-gate";
import { useAuth } from "@/context/AuthContext";

function navLinkClassName({ isActive }: { isActive: boolean }): string {
  return isActive
    ? "text-sm font-medium text-foreground"
    : "text-sm font-medium text-muted-foreground hover:text-foreground";
}

/**
 * Shared app chrome (logo, Org Switcher, primary nav, user/logout) for every
 * `/orgs/:orgId/...` screen — used by both the dashboard and the Members &
 * Roles settings screen so nav gating lives in exactly one place. The
 * "Members" nav item is `org_admin`-only via `RoleGate` (hide, don't
 * disable, per roles-permissions-design.md) rather than shown-then-blocked.
 */
export function AppHeader({ orgId }: { orgId: string }) {
  const { user, logout } = useAuth();

  return (
    <header className="flex items-center gap-4 border-b border-border px-6 py-3">
      <div className="flex items-center gap-2 text-sm font-bold text-foreground">
        <span className="grid h-7 w-7 place-items-center rounded-md bg-gradient-to-br from-brand-400 to-accent-500 text-xs font-bold text-white">
          iQ
        </span>
        IncidentIQ
      </div>

      <OrgSwitcher />

      <nav className="ml-2 flex items-center gap-4">
        <NavLink to={`/orgs/${orgId}`} end className={navLinkClassName}>
          Incidents
        </NavLink>
        <RoleGate allow={["org_admin"]}>
          <NavLink to={`/orgs/${orgId}/settings/members`} className={navLinkClassName}>
            Members
          </NavLink>
        </RoleGate>
      </nav>

      <div className="flex-1" />
      <span className="text-xs text-muted-foreground">{user?.email}</span>
      <button onClick={logout} className="text-xs font-medium text-primary underline">
        Log out
      </button>
    </header>
  );
}
