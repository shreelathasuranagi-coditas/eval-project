import type { MeResponse } from "@/lib/types";

/**
 * Post-login/signup redirect target based on organization membership count:
 *   0 orgs  -> Create Organization page (/orgs/new)
 *   1 org   -> that org's dashboard directly (/orgs/:orgId)
 *   2+ orgs -> Org Selector (/org-selector)
 *
 * Single source of truth for the redirect decision so it isn't duplicated
 * across Signup/Login pages. Note this does NOT call OrgContext.setActiveOrg
 * — callers (Login/Signup pages, Org Selector) are responsible for that
 * before navigating, since this function only has `MeResponse`, not the
 * OrgContext instance.
 */
export function resolvePostAuthRoute(me: MeResponse): string {
  if (me.organizations.length === 0) {
    return "/orgs/new";
  }
  if (me.organizations.length === 1) {
    return `/orgs/${me.organizations[0].org_id}`;
  }
  return "/org-selector";
}
