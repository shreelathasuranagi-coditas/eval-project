import { useEffect, useState } from "react";

import { AssignmentPopover } from "@/components/incidents/assignment-popover";
import { SeverityBadge } from "@/components/incidents/severity-badge";
import { StatusBadge } from "@/components/incidents/status-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useOrg } from "@/context/OrgContext";
import * as incidentsApi from "@/lib/incidents-api";
import * as orgsApi from "@/lib/orgs-api";
import {
  SEVERITIES,
  STATUS_ORDER,
  type IncidentDetail,
  type OrgMember,
  type Severity,
} from "@/lib/types";

/**
 * Overview panel at the top of the incident detail page
 * (incident-lifecycle-design.md "Incident Detail — Overview Panel" /
 * designs/screens/incident-detail.html #incident-header / #panel-overview).
 */
export function IncidentDetailOverviewPanel({
  orgId,
  incident,
  canMutate,
  onChange,
}: {
  orgId: string;
  incident: IncidentDetail;
  /** false for Viewer — entire panel renders read-only (INC-17/ROLE-27). */
  canMutate: boolean;
  onChange: (updated: IncidentDetail) => void;
}) {
  const { memberships } = useOrg();
  const [members, setMembers] = useState<OrgMember[] | null>(null);
  const [membersLoading, setMembersLoading] = useState(false);

  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState(incident.title);
  const [confirmResolveOpen, setConfirmResolveOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setTitleDraft(incident.title);
  }, [incident.title]);

  const isResolved = incident.status === "resolved";
  const currentIndex = STATUS_ORDER.indexOf(incident.status);
  const nextStatus = currentIndex >= 0 && currentIndex < STATUS_ORDER.length - 1
    ? STATUS_ORDER[currentIndex + 1]
    : null;

  function loadMembers() {
    if (members !== null || membersLoading) return;
    setMembersLoading(true);
    orgsApi
      .listMembers(orgId)
      .then((rows) => setMembers(rows))
      .finally(() => setMembersLoading(false));
  }

  async function saveTitle() {
    const trimmed = titleDraft.trim();
    setEditingTitle(false);
    if (!trimmed || trimmed === incident.title) {
      setTitleDraft(incident.title);
      return;
    }
    const updated = await incidentsApi.updateIncident(orgId, incident.id, { title: trimmed });
    onChange(updated);
  }

  async function changeSeverity(severity: Severity) {
    if (severity === incident.severity) return;
    const updated = await incidentsApi.updateIncident(orgId, incident.id, { severity });
    onChange(updated);
  }

  async function advanceStatus() {
    if (!nextStatus) return;
    if (nextStatus === "resolved") {
      setConfirmResolveOpen(true);
      return;
    }
    setBusy(true);
    try {
      const updated = await incidentsApi.transitionIncident(orgId, incident.id, nextStatus);
      onChange(updated);
    } finally {
      setBusy(false);
    }
  }

  async function confirmResolve() {
    setBusy(true);
    try {
      const updated = await incidentsApi.transitionIncident(orgId, incident.id, "resolved");
      onChange(updated);
      setConfirmResolveOpen(false);
    } finally {
      setBusy(false);
    }
  }

  async function handleAssignCommander(userId: string) {
    const updated = await incidentsApi.assignCommander(orgId, incident.id, userId);
    onChange(updated);
  }

  async function handleToggleResponder(userId: string, isCurrentlyResponder: boolean) {
    const updated = isCurrentlyResponder
      ? await incidentsApi.removeResponder(orgId, incident.id, userId).then(() =>
          incidentsApi.getIncident(orgId, incident.id)
        )
      : await incidentsApi.addResponder(orgId, incident.id, userId);
    onChange(updated);
  }

  const currentRole = memberships.find((m) => m.org_id === orgId)?.role;

  return (
    <div className="rounded-xl border border-border bg-card p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            {incident.source === "api" && (
              <span title="Created via the inbound API">
                <Badge variant="gray">via API</Badge>
              </span>
            )}
            <span className="text-xs text-muted-foreground">
              Role in this org: <strong>{currentRole ?? "member"}</strong>
            </span>
          </div>

          {canMutate && editingTitle ? (
            <Input
              autoFocus
              className="mt-1 text-xl font-semibold"
              value={titleDraft}
              onChange={(e) => setTitleDraft(e.target.value)}
              onBlur={saveTitle}
              onKeyDown={(e) => {
                if (e.key === "Enter") saveTitle();
                if (e.key === "Escape") {
                  setTitleDraft(incident.title);
                  setEditingTitle(false);
                }
              }}
            />
          ) : (
            <h1
              className={`mt-1 text-2xl font-semibold text-foreground ${canMutate ? "cursor-text hover:underline decoration-dashed" : ""}`}
              onClick={() => canMutate && setEditingTitle(true)}
              title={canMutate ? "Click to edit" : undefined}
            >
              {incident.title}
            </h1>
          )}

          <p className="mt-2 max-w-2xl text-sm text-muted-foreground">{incident.description}</p>

          <div className="mt-4 flex flex-wrap items-center gap-3">
            {canMutate ? (
              <select
                className="h-8 rounded-full border border-border bg-muted px-2 text-xs font-semibold"
                value={incident.severity}
                disabled={isResolved}
                onChange={(e) => changeSeverity(e.target.value as Severity)}
              >
                {SEVERITIES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            ) : (
              <SeverityBadge severity={incident.severity} />
            )}
            <Badge variant="default">{incident.affected_component}</Badge>
          </div>

          {/* Status stepper — only the immediate next step is clickable
              (incident-lifecycle-design.md: non-adjacent steps rendered
              inert, enforcing INC-13 in the UI layer too). */}
          <div className="mt-4 flex flex-wrap items-center gap-2">
            {STATUS_ORDER.map((s, i) => {
              const isCurrent = s === incident.status;
              const isNext = canMutate && s === nextStatus && !isResolved;
              return (
                <button
                  key={s}
                  type="button"
                  disabled={!isNext || busy}
                  onClick={() => isNext && advanceStatus()}
                  title={
                    isNext || isCurrent
                      ? undefined
                      : `Reach "${s}" after ${STATUS_ORDER[i - 1] ?? "the previous step"}`
                  }
                  className={
                    "rounded-full border px-3 py-1 text-xs font-semibold transition-colors " +
                    (isCurrent
                      ? "border-primary bg-primary/15 text-foreground"
                      : isNext
                        ? "border-border bg-muted text-foreground hover:border-primary cursor-pointer"
                        : "border-border/50 bg-transparent text-muted-foreground/50 cursor-not-allowed")
                  }
                >
                  {s}
                </button>
              );
            })}
            {isResolved && <StatusBadge status="resolved" />}
          </div>
        </div>

        <div className="flex shrink-0 flex-col items-end gap-3">
          <div className="text-right">
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              Incident Commander
            </p>
            {incident.commander_email ? (
              <p className="mt-1 text-sm font-medium text-foreground">{incident.commander_email}</p>
            ) : (
              <p className="mt-1 text-sm text-muted-foreground">Unassigned</p>
            )}
          </div>

          <div className="text-right">
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              Responders ({incident.responders.length})
            </p>
            {incident.responders.length === 0 ? (
              <p className="mt-1 text-sm text-muted-foreground">Unassigned</p>
            ) : (
              <p className="mt-1 text-sm text-foreground">
                {incident.responders.map((r) => r.email).join(", ")}
              </p>
            )}
          </div>

          {canMutate && !isResolved && (
            <AssignmentPopover
              members={members}
              loading={membersLoading}
              currentCommanderId={incident.incident_commander_id}
              currentResponderIds={incident.responders.map((r) => r.user_id)}
              onAssignCommander={handleAssignCommander}
              onToggleResponder={handleToggleResponder}
              trigger={(toggle) => (
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    loadMembers();
                    toggle();
                  }}
                >
                  Assign commander / responders
                </Button>
              )}
            />
          )}
        </div>
      </div>

      <Dialog open={confirmResolveOpen} onOpenChange={setConfirmResolveOpen}>
        <DialogContent>
          <DialogTitle>Resolve this incident?</DialogTitle>
          <DialogDescription>
            This will make the postmortem available and lock further status/severity changes.
          </DialogDescription>
          <div className="mt-6 flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setConfirmResolveOpen(false)} disabled={busy}>
              Cancel
            </Button>
            <Button variant="destructive" onClick={confirmResolve} disabled={busy}>
              Resolve incident
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
