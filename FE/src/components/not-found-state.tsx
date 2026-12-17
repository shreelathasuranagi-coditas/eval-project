import { useNavigate } from "react-router-dom";

import { Button } from "@/components/ui/button";
import { useOrg } from "@/context/OrgContext";

/**
 * Shared cross-tenant / generic "not found" state
 * (tenancy-model-design.md "Cross-Tenant Access-Denied State").
 *
 * Rendered whenever an org-scoped route/resource can't be resolved for the
 * current user — a stale deep link, a guessed/enumerated org_id, or a
 * genuinely-missing resource. Copy is deliberately identical in every case:
 * never distinguish "doesn't exist" from "exists in another org" (TEN-09),
 * so cross-tenant probing can't learn anything from the response.
 */
export function NotFoundState() {
  const navigate = useNavigate();
  const { memberships } = useOrg();

  function backToDashboard() {
    if (memberships.length > 0) {
      navigate(`/orgs/${memberships[0].org_id}`, { replace: true });
    } else {
      navigate("/orgs/new", { replace: true });
    }
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-3 p-6 text-center">
      <div
        className="grid h-14 w-14 place-items-center rounded-full bg-muted text-2xl text-muted-foreground"
        aria-hidden="true"
      >
        ?
      </div>
      <h1 className="text-xl font-semibold text-foreground">Page not found</h1>
      <p className="max-w-md text-sm text-muted-foreground">
        The page you're looking for doesn't exist, or isn't available to you.
      </p>
      <Button onClick={backToDashboard}>Back to dashboard</Button>
    </div>
  );
}
