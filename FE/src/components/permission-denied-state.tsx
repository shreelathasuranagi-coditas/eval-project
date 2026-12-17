import { useNavigate } from "react-router-dom";

import { Button } from "@/components/ui/button";
import { useOrg } from "@/context/OrgContext";

/**
 * "You don't have permission to view this page" EmptyState
 * (roles-permissions-design.md "Permission-restricted" state) — shown when
 * a user without the required role navigates directly to a role-gated
 * route. Primarily defense-in-depth since the triggering nav item itself is
 * hidden via `RoleGate` for users who'd hit this.
 */
export function PermissionDeniedState() {
  const navigate = useNavigate();
  const { activeOrgId } = useOrg();

  function backToDashboard() {
    navigate(activeOrgId ? `/orgs/${activeOrgId}` : "/orgs/new", { replace: true });
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-3 p-6 text-center">
      <div
        className="grid h-14 w-14 place-items-center rounded-full bg-muted text-2xl"
        aria-hidden="true"
      >
        🔒
      </div>
      <h1 className="text-xl font-semibold text-foreground">
        You don't have permission to view this page
      </h1>
      <p className="max-w-md text-sm text-muted-foreground">
        Only Org Admins can manage organization members. Head back to your incidents.
      </p>
      <Button onClick={backToDashboard}>Back to dashboard</Button>
    </div>
  );
}
