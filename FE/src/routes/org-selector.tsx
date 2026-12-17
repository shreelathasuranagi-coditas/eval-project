import { Link, useNavigate } from "react-router-dom";

import { AuthCard, AuthPage, AuthSubtitle, AuthTitle } from "@/components/auth-card";
import { RoleBadge } from "@/components/role-badge";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { useAuth } from "@/context/AuthContext";
import { useOrg } from "@/context/OrgContext";

/**
 * Shown post-login when GET /api/auth/me returns 2+ organizations
 * (tenancy-model-design.md "Organization Switcher" full-page variant;
 * designs/screens/org-selector.html).
 */
export default function OrgSelectorPage() {
  const { organizations } = useAuth();
  const { setActiveOrg } = useOrg();
  const navigate = useNavigate();

  function selectOrg(orgId: string) {
    setActiveOrg(orgId);
    navigate(`/orgs/${orgId}`);
  }

  return (
    <AuthPage>
      <AuthCard className="max-w-[440px]">
        <AuthTitle>Choose an organization</AuthTitle>
        <AuthSubtitle>You belong to more than one organization. Pick which one to work in.</AuthSubtitle>

        {organizations.length === 0 ? (
          <Alert variant="destructive">
            <div>
              <AlertTitle>You don't belong to any organization yet</AlertTitle>
              <AlertDescription>
                This shouldn't normally happen for a logged-in user. Contact support if this persists, or{" "}
                <Link to="/orgs/new" className="font-medium text-primary underline">
                  create a new organization
                </Link>
                .
              </AlertDescription>
            </div>
          </Alert>
        ) : (
          <div className="space-y-2">
            {organizations.map((org) => (
              <button
                key={org.org_id}
                onClick={() => selectOrg(org.org_id)}
                className="flex w-full items-center justify-between gap-3 rounded-md border border-border bg-muted px-4 py-3 text-left transition-colors hover:border-neutral-500 hover:bg-[var(--bg-hover)]"
              >
                <span className="text-sm font-semibold">{org.name}</span>
                <RoleBadge role={org.role} />
              </button>
            ))}
          </div>
        )}
      </AuthCard>
    </AuthPage>
  );
}
