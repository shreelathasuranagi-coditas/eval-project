import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";

import { AppHeader } from "@/components/app-header";
import { DeclareIncidentDialog } from "@/components/incidents/declare-incident-dialog";
import { SeverityBadge } from "@/components/incidents/severity-badge";
import { StatusBadge } from "@/components/incidents/status-badge";
import { EmptyState } from "@/components/empty-state";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { RoleGate } from "@/components/role-gate";
import { formatAge, useNow } from "@/hooks/use-now";
import { useOrgIncidentSocket } from "@/hooks/use-org-incident-socket";
import { useOrg } from "@/context/OrgContext";
import { ApiError } from "@/lib/api-client";
import * as incidentsApi from "@/lib/incidents-api";
import type { StatusFilter } from "@/lib/incidents-api";
import * as orgsApi from "@/lib/orgs-api";
import {
  SEVERITIES,
  type IncidentStatus,
  type IncidentSummary,
  type OrgDetail,
  type Severity,
} from "@/lib/types";

/**
 * `IncidentDashboardPage` (incident-lifecycle-plan.md Section 4 /
 * designs/screens/dashboard.html). Data loads via REST fetch/useState, with
 * the Incident Timeline & Communication module's per-org
 * `WS /ws/orgs/{org_id}/incidents` feed layered on top for live row updates
 * (`incident.updated` pushes patch `status`/`severity` on matching rows in
 * place — a brand-new incident or a row leaving/entering the current filter
 * still relies on the existing REST refetch path).
 */
export default function DashboardPage() {
  const { orgId } = useParams<{ orgId: string }>();
  const navigate = useNavigate();
  const { memberships } = useOrg();
  const [org, setOrg] = useState<OrgDetail | null>(null);

  const membership = memberships.find((m) => m.org_id === orgId);

  const [statusFilter, setStatusFilter] = useState<StatusFilter>("active");
  const [severityFilter, setSeverityFilter] = useState<Severity[]>([]);
  const [incidents, setIncidents] = useState<IncidentSummary[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [declareOpen, setDeclareOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const now = useNow();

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

  const loadIncidents = useCallback(async () => {
    if (!orgId) return;
    try {
      const rows = await incidentsApi.listIncidents(orgId, statusFilter, severityFilter);
      setIncidents(rows);
      setLoadError(null);
    } catch (err) {
      setLoadError(err instanceof ApiError ? err.message : "Couldn't load incidents.");
    }
  }, [orgId, statusFilter, severityFilter]);

  useEffect(() => {
    setIncidents(null);
    loadIncidents();
  }, [loadIncidents]);

  const socketState = useOrgIncidentSocket(orgId, (message) => {
    setIncidents((prev) =>
      prev
        ? prev.map((incident) =>
            incident.id === message.incident_id
              ? {
                  ...incident,
                  status: (message.status as IncidentStatus) ?? incident.status,
                  severity: (message.severity as Severity) ?? incident.severity,
                }
              : incident
          )
        : prev
    );
  });

  function toggleSeverity(s: Severity) {
    setSeverityFilter((prev) => (prev.includes(s) ? prev.filter((x) => x !== s) : [...prev, s]));
  }

  function clearFilters() {
    setStatusFilter("active");
    setSeverityFilter([]);
  }

  const hasFilters = statusFilter !== "active" || severityFilter.length > 0;

  if (!orgId) return null;

  return (
    <div className="min-h-screen bg-background">
      <AppHeader orgId={orgId} />

      <main className="mx-auto max-w-6xl p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              {org?.name ?? membership?.name ?? "Organization"}
            </p>
            <div className="mt-1 flex items-center gap-2">
              <h1 className="text-2xl font-semibold text-foreground">Incidents</h1>
              {socketState === "connected" ? (
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-400">
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />
                  Live
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                  <span className="h-1.5 w-1.5 rounded-full border border-muted-foreground" />
                  {socketState === "connecting" ? "Connecting…" : "Reconnecting…"}
                </span>
              )}
            </div>
          </div>

          {/* Hidden entirely for Viewer, not disabled (INC-17). */}
          <RoleGate allow={["org_admin", "responder"]}>
            <Button variant="destructive" onClick={() => setDeclareOpen(true)}>
              Declare incident
            </Button>
          </RoleGate>
        </div>

        {/* Filter bar */}
        <div className="mt-6 flex flex-wrap items-center gap-4">
          <div className="flex rounded-md border border-border p-0.5">
            {(["active", "all", "resolved"] as StatusFilter[]).map((f) => (
              <button
                key={f}
                onClick={() => setStatusFilter(f)}
                className={
                  "rounded px-3 py-1.5 text-xs font-medium capitalize transition-colors " +
                  (statusFilter === f ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground")
                }
              >
                {f}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {SEVERITIES.map((s) => (
              <button
                key={s}
                onClick={() => toggleSeverity(s)}
                className={
                  "rounded-full border px-2.5 py-1 text-xs font-semibold transition-opacity " +
                  (severityFilter.length === 0 || severityFilter.includes(s) ? "opacity-100" : "opacity-40")
                }
              >
                <SeverityBadge severity={s} />
              </button>
            ))}
          </div>
        </div>

        {loadError && (
          <Alert variant="destructive" className="mt-6">
            <div>
              <AlertTitle>Couldn't load incidents</AlertTitle>
              <AlertDescription>{loadError}</AlertDescription>
            </div>
            <Button size="sm" variant="secondary" onClick={loadIncidents}>
              Retry
            </Button>
          </Alert>
        )}

        <div className="mt-6 overflow-x-auto rounded-xl border border-border">
          {incidents === null ? (
            <div className="space-y-2 p-4">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="h-10 w-full animate-pulse rounded bg-muted" />
              ))}
            </div>
          ) : incidents.length === 0 ? (
            hasFilters ? (
              <EmptyState
                title="No incidents match filters"
                description="Try a different status or severity combination."
                action={
                  <Button variant="secondary" size="sm" onClick={clearFilters}>
                    Clear filters
                  </Button>
                }
              />
            ) : (
              <EmptyState
                title="No active incidents — your systems are healthy"
                description="New incidents declared here, or created via the inbound API, will show up immediately."
              />
            )
          ) : (
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-border text-xs uppercase tracking-wide text-muted-foreground">
                  <th className="px-4 py-3 font-medium">Severity</th>
                  <th className="px-4 py-3 font-medium">Title</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium">Component</th>
                  <th className="px-4 py-3 font-medium">Commander</th>
                  <th className="px-4 py-3 font-medium">Age</th>
                  <th className="px-4 py-3 font-medium">Tasks</th>
                </tr>
              </thead>
              <tbody>
                {incidents.map((incident) => (
                  <tr key={incident.id} className="border-b border-border last:border-0 transition-colors">
                    <td className="px-4 py-3">
                      <SeverityBadge severity={incident.severity} />
                    </td>
                    <td className="px-4 py-3">
                      <Link
                        to={`/orgs/${orgId}/incidents/${incident.id}`}
                        className="font-medium text-foreground hover:underline"
                      >
                        {incident.title}
                      </Link>
                      {incident.source === "api" && (
                        <span title="Created via the inbound API">
                          <Badge variant="gray" className="ml-2">
                            via API
                          </Badge>
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={incident.status} />
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">{incident.affected_component}</td>
                    <td className="px-4 py-3 text-muted-foreground">
                      {incident.commander_email ?? "Unassigned"}
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">{formatAge(incident.created_at, now)}</td>
                    <td className="px-4 py-3 text-muted-foreground">{incident.task_count}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </main>

      <DeclareIncidentDialog
        orgId={orgId}
        open={declareOpen}
        onOpenChange={setDeclareOpen}
        onDeclared={(incident) => {
          setToast("Incident declared");
          setTimeout(() => setToast(null), 4000);
          navigate(`/orgs/${orgId}/incidents/${incident.id}`);
        }}
      />

      {toast && (
        <div
          className="fixed bottom-4 right-4 z-50 rounded-md border border-border bg-popover p-3 text-sm shadow-lg"
          aria-live="polite"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
