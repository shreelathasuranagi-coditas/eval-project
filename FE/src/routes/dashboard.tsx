import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";

import { AppHeader } from "@/components/app-header";
import { useOrg } from "@/context/OrgContext";
import * as orgsApi from "@/lib/orgs-api";
import type { OrgDetail } from "@/lib/types";

/**
 * Real dashboard shell at `/orgs/:orgId`, replacing dashboard-placeholder.tsx.
 * Wired to OrgContext/the active org (org switcher in the header, org name +
 * role from the active membership). The actual incidents table/filters/live
 * WebSocket feed (designs/screens/dashboard.html) are owned by the Incident
 * Lifecycle and Incident Timeline & Communication modules — this renders the
 * app chrome plus an empty-state placeholder for those modules to build on.
 */
export default function DashboardPage() {
  const { orgId } = useParams<{ orgId: string }>();
  const { memberships } = useOrg();
  const [org, setOrg] = useState<OrgDetail | null>(null);

  const membership = memberships.find((m) => m.org_id === orgId);

  useEffect(() => {
    if (!orgId) return;
    let cancelled = false;
    orgsApi.getOrg(orgId).then((detail) => {
      if (!cancelled) setOrg(detail);
    });
    return () => {
      cancelled = true;
    };
  }, [orgId]);

  return (
    <div className="min-h-screen bg-background">
      <AppHeader orgId={orgId!} />

      <main className="mx-auto max-w-5xl p-6">
        <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
          {org?.name ?? membership?.name ?? "Organization"}
        </p>
        <h1 className="mt-1 text-2xl font-semibold text-foreground">Incidents</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          You're viewing this organization as <strong>{membership?.role ?? "member"}</strong>.
        </p>

        <div className="mt-8 flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border py-16 text-center">
          <p className="text-sm font-medium text-foreground">No incidents yet</p>
          <p className="max-w-sm text-sm text-muted-foreground">
            The incidents list, live WebSocket updates, and "Declare incident" flow are built by the Incident
            Lifecycle and Incident Timeline &amp; Communication modules.
          </p>
        </div>
      </main>
    </div>
  );
}
