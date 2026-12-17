import { useEffect, type ReactNode } from "react";
import { useParams } from "react-router-dom";

import { NotFoundState } from "@/components/not-found-state";
import { useOrg } from "@/context/OrgContext";

/**
 * Route guard for every `/orgs/:orgId/...` route — nest this INSIDE
 * `RequireAuth`. Confirms the `orgId` URL param is present in
 * `OrgContext.memberships` before rendering children or letting any
 * org-scoped data-fetching hook fire (tenancy-model-plan.md section 4 /
 * TEN-17): while memberships haven't resolved yet, renders nothing (loading
 * state) rather than firing a request with a null/unresolved org_id; once
 * resolved, an orgId absent from memberships (stale link, removed
 * membership, guessed/foreign org_id) renders the shared cross-tenant
 * Not-Found state instead of a distinct "forbidden" message.
 */
export function RequireActiveOrg({ children }: { children: ReactNode }) {
  const { orgId } = useParams<{ orgId: string }>();
  const { memberships, status, activeOrgId, setActiveOrg } = useOrg();

  const membership = orgId ? memberships.find((m) => m.org_id === orgId) : undefined;

  // Keep OrgContext.activeOrgId in sync with the URL (direct nav / refresh
  // / browser back-forward all land here without having gone through the
  // switcher's onClick handler).
  useEffect(() => {
    if (membership && orgId && activeOrgId !== orgId) {
      setActiveOrg(orgId);
    }
  }, [membership, orgId, activeOrgId, setActiveOrg]);

  if (status === "idle" || status === "loading") {
    return null;
  }

  if (!orgId || !membership) {
    return <NotFoundState />;
  }

  return <>{children}</>;
}
