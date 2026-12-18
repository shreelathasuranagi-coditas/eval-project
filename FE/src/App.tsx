import { Navigate, Route, Routes } from "react-router-dom";

import { NotFoundState } from "@/components/not-found-state";
import { RequireActiveOrg } from "@/components/require-active-org";
import { RequireAuth } from "@/components/require-auth";
import { RequireRole } from "@/components/require-role";
import { SessionExpiredModal } from "@/components/session-expired-modal";
import { useAuth } from "@/context/AuthContext";
import DashboardPage from "@/routes/dashboard";
import IncidentDetailPage from "@/routes/incidents/detail";
import LoginPage from "@/routes/login";
import OrgSelectorPage from "@/routes/org-selector";
import CreateOrganizationPage from "@/routes/orgs/new";
import MembersSettingsPage from "@/routes/orgs/settings/members";
import SignupPage from "@/routes/signup";
import PublicStatusPage from "@/routes/status/public";

/**
 * Catch-all route: unauthenticated visitors still get redirected to
 * /login (so e.g. a logged-out user hitting a stale /orgs/:orgId link
 * doesn't briefly flash the cross-tenant Not-Found state); authenticated
 * visitors hitting an unmatched path get the shared Not-Found state
 * (components/not-found-state.tsx) — the same component org-scoped route
 * guards use, since this app has no distinct "page doesn't exist at all"
 * treatment from "exists but not in your org".
 */
function AuthenticatedNotFound() {
  const { status } = useAuth();
  if (status !== "authenticated") {
    return <Navigate to="/login" replace />;
  }
  return <NotFoundState />;
}

export default function App() {
  return (
    <>
      {/* Mounted once, globally, so a 401 anywhere in the app surfaces the
          same modal regardless of which route triggered it. */}
      <SessionExpiredModal />

      <Routes>
        <Route path="/" element={<Navigate to="/login" replace />} />
        <Route path="/signup" element={<SignupPage />} />
        <Route path="/login" element={<LoginPage />} />

        {/* Incident Timeline & Communication module: public, unauthenticated
            status page — deliberately outside RequireAuth/RequireActiveOrg
            (TLC-20/26). No app shell/nav, reachable with zero session. */}
        <Route path="/status/:orgSlug" element={<PublicStatusPage />} />

        <Route
          path="/org-selector"
          element={
            <RequireAuth>
              <OrgSelectorPage />
            </RequireAuth>
          }
        />
        <Route
          path="/orgs/new"
          element={
            <RequireAuth>
              <CreateOrganizationPage />
            </RequireAuth>
          }
        />
        <Route
          path="/orgs/:orgId"
          element={
            <RequireAuth>
              <RequireActiveOrg>
                <DashboardPage />
              </RequireActiveOrg>
            </RequireAuth>
          }
        />
        <Route
          path="/orgs/:orgId/incidents/:incidentId"
          element={
            <RequireAuth>
              <RequireActiveOrg>
                <IncidentDetailPage />
              </RequireActiveOrg>
            </RequireAuth>
          }
        />
        <Route
          path="/orgs/:orgId/settings/members"
          element={
            <RequireAuth>
              <RequireActiveOrg>
                <RequireRole allow={["org_admin"]}>
                  <MembersSettingsPage />
                </RequireRole>
              </RequireActiveOrg>
            </RequireAuth>
          }
        />

        <Route path="*" element={<AuthenticatedNotFound />} />
      </Routes>
    </>
  );
}
