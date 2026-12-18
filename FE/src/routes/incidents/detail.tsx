import { useCallback, useEffect, useState } from "react";
import { useParams } from "react-router-dom";

import { AppHeader } from "@/components/app-header";
import { IncidentDetailOverviewPanel } from "@/components/incidents/incident-detail-overview-panel";
import { IncidentTimelineTab } from "@/components/incidents/incident-timeline-tab";
import { NotFoundState } from "@/components/not-found-state";
import { IncidentPostmortemTab } from "@/components/postmortem/incident-postmortem-tab";
import { IncidentTasksTab } from "@/components/tasks/incident-tasks-tab";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/context/AuthContext";
import { useOrg } from "@/context/OrgContext";
import { ApiError } from "@/lib/api-client";
import * as incidentsApi from "@/lib/incidents-api";
import type { IncidentDetail } from "@/lib/types";

type DetailTab = "overview" | "timeline" | "tasks" | "postmortem";

/**
 * Incident detail page (incident-lifecycle-plan.md Section 4 /
 * incident-timeline-communication-plan.md Section 4). Overview and Timeline
 * tabs are built here; Tasks/Postmortem tabs belong to their own modules.
 */
export default function IncidentDetailPage() {
  const { orgId, incidentId } = useParams<{ orgId: string; incidentId: string }>();
  const { memberships } = useOrg();
  const { user } = useAuth();

  const [incident, setIncident] = useState<IncidentDetail | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<DetailTab>("overview");

  const currentRole = memberships.find((m) => m.org_id === orgId)?.role;
  const canMutate = currentRole === "org_admin" || currentRole === "responder";

  // Task Tracking module (TASK-25/26): Org Admin may write any incident's
  // tasks; a Responder only if they're a participant (commander or
  // responder) on *this* incident; Viewer never. Mirrors the backend's
  // `require_incident_write_access` so the UI hides exactly what the API
  // would reject.
  const isParticipant =
    !!user &&
    !!incident &&
    (incident.incident_commander_id === user.id ||
      incident.responders.some((r) => r.user_id === user.id));
  const canWriteTasks = currentRole === "org_admin" || (currentRole === "responder" && isParticipant);

  const load = useCallback(async () => {
    if (!orgId || !incidentId) return;
    try {
      const detail = await incidentsApi.getIncident(orgId, incidentId);
      setIncident(detail);
      setLoadError(null);
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) {
        setNotFound(true);
      } else {
        setLoadError(err instanceof ApiError ? err.message : "Couldn't load this incident.");
      }
    }
  }, [orgId, incidentId]);

  useEffect(() => {
    load();
  }, [load]);

  if (!orgId || !incidentId) return null;
  if (notFound) return <NotFoundState />;

  return (
    <div className="min-h-screen bg-background">
      <AppHeader orgId={orgId} />

      <main className="mx-auto max-w-6xl p-6">
        {loadError && (
          <Alert variant="destructive">
            <div>
              <AlertTitle>Couldn't load this incident</AlertTitle>
              <AlertDescription>{loadError}</AlertDescription>
            </div>
            <Button size="sm" variant="secondary" onClick={load}>
              Retry
            </Button>
          </Alert>
        )}

        {!loadError && !incident && (
          <div className="h-40 w-full animate-pulse rounded-xl bg-muted" />
        )}

        {incident && (
          <>
            <div className="mt-6 flex items-center gap-1 border-b border-border">
              {(["overview", "timeline", "tasks", "postmortem"] as DetailTab[]).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setActiveTab(tab)}
                  className={
                    "border-b-2 px-3 py-2 text-sm font-medium capitalize transition-colors " +
                    (activeTab === tab
                      ? "border-primary text-foreground"
                      : "border-transparent text-muted-foreground hover:text-foreground")
                  }
                >
                  {tab}
                </button>
              ))}
            </div>

            <div className="mt-6">
              {activeTab === "overview" && (
                <IncidentDetailOverviewPanel
                  orgId={orgId}
                  incident={incident}
                  canMutate={canMutate}
                  onChange={setIncident}
                />
              )}
              {activeTab === "timeline" && (
                <IncidentTimelineTab orgId={orgId} incidentId={incidentId} canPost={canMutate} />
              )}
              {activeTab === "tasks" && (
                <IncidentTasksTab orgId={orgId} incidentId={incidentId} canWrite={canWriteTasks} />
              )}
              {activeTab === "postmortem" && (
                <IncidentPostmortemTab
                  orgId={orgId}
                  incidentId={incidentId}
                  incidentStatus={incident.status}
                  canWrite={canMutate}
                />
              )}
            </div>
          </>
        )}
      </main>
    </div>
  );
}
