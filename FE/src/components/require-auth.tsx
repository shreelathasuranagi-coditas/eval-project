import type { ReactNode } from "react";
import { Navigate, useLocation } from "react-router-dom";

import { useAuth } from "@/context/AuthContext";

/**
 * Route guard: redirects unauthenticated users to /login, preserving the
 * attempted route so they land back on it after logging in (AUTH-11 — "You
 * need to log in to view this page"). Renders nothing while auth status is
 * still resolving to avoid a flash of the login page.
 *
 * For org-scoped routes (`/orgs/:orgId/...`), nest `RequireActiveOrg`
 * (components/require-active-org.tsx) inside this guard — it checks the
 * `orgId` URL param against `OrgContext.memberships` before rendering,
 * per tenancy-model-plan.md section 4 / authentication-plan.md section 4.
 */
export function RequireAuth({ children }: { children: ReactNode }) {
  const { status } = useAuth();
  const location = useLocation();

  if (status === "loading") {
    return null;
  }

  if (status !== "authenticated") {
    return <Navigate to="/login" state={{ returnTo: location.pathname + location.search }} replace />;
  }

  return <>{children}</>;
}
