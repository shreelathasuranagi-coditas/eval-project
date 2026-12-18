import { useState } from "react";

import { PostmortemSection } from "@/components/postmortem/postmortem-section";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { usePostmortem } from "@/hooks/use-postmortem";
import { STATUS_LABELS, type IncidentStatus, type Postmortem } from "@/lib/types";

const SOURCE_LABELS: Record<string, string> = {
  status_transition: "Status change",
  responder_action: "Responder action",
  manual_update: "Manual update",
  team_note: "Team note",
};

/**
 * `IncidentPostmortemTab` (postmortem-documentation-plan.md Section 4 —
 * maps to `#panel-postmortem` in the incident detail page's Tabs). Renders
 * the unavailable / generating / document states and the five fixed
 * sections in order: Summary, Root Cause, Impact, Timeline, Follow-up
 * Action Items. There is no "Submit for approval"/"Publish" control
 * anywhere in this component (PM-19/20).
 */
export function IncidentPostmortemTab({
  orgId,
  incidentId,
  incidentStatus,
  canWrite,
}: {
  orgId: string;
  incidentId: string;
  incidentStatus: IncidentStatus;
  canWrite: boolean;
}) {
  const {
    data,
    isLoading,
    isError,
    refetch,
    update,
    timelineStale,
    dismissTimelineStale,
  } = usePostmortem(orgId, incidentId);

  const [newNote, setNewNote] = useState("");

  if (incidentStatus !== "resolved") {
    return (
      <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border bg-card py-16 text-center">
        <p className="text-sm font-medium text-foreground">Postmortem not yet available</p>
        <p className="max-w-sm text-sm text-muted-foreground">
          The postmortem becomes available once this incident is Resolved. Current status:{" "}
          {STATUS_LABELS[incidentStatus]}.
        </p>
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="flex items-center justify-center gap-2 rounded-xl border border-border bg-card py-16 text-sm text-muted-foreground">
        <Spinner /> Generating postmortem draft…
      </div>
    );
  }

  if (isError || !data) {
    return (
      <div className="rounded-xl border border-border bg-card p-6 text-center">
        <p className="mb-3 text-sm text-muted-foreground">Couldn't load the postmortem.</p>
        <Button size="sm" variant="secondary" onClick={() => refetch()}>
          Retry
        </Button>
      </div>
    );
  }

  if ("available" in data && data.available === false) {
    // Safety net: the GET itself already gates on incident.status, so this
    // branch should be unreachable given the `incidentStatus !== "resolved"`
    // check above, but mirrors the backend's own response shape exactly.
    return (
      <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border bg-card py-16 text-center">
        <p className="text-sm font-medium text-foreground">Postmortem not yet available</p>
        <p className="max-w-sm text-sm text-muted-foreground">
          Current status: {STATUS_LABELS[data.status]}.
        </p>
      </div>
    );
  }

  const pm = data as Postmortem;

  function saveSection(field: "summary" | "root_cause" | "impact") {
    return async (next: string) => {
      await update({ [field]: next });
    };
  }

  async function addActionItem() {
    const next = [
      ...pm.action_items,
      { id: crypto.randomUUID(), text: "", created_at: new Date().toISOString() },
    ];
    await update({ action_items: next });
  }

  async function editActionItem(id: string, text: string) {
    const next = pm.action_items.map((item) => (item.id === id ? { ...item, text } : item));
    await update({ action_items: next });
  }

  async function removeActionItem(id: string) {
    await update({ action_items: pm.action_items.filter((item) => item.id !== id) });
  }

  async function editTimelineEntry(id: string, label: string) {
    const next = pm.timeline.map((entry) =>
      entry.id === id ? { ...entry, label, edited: true } : entry
    );
    await update({ timeline: next });
  }

  async function removeTimelineEntry(id: string) {
    await update({ timeline: pm.timeline.filter((entry) => entry.id !== id) });
  }

  async function addNote() {
    if (!newNote.trim()) return;
    const next = [
      ...pm.timeline,
      {
        id: crypto.randomUUID(),
        source: "team_note" as const,
        timestamp: new Date().toISOString(),
        label: newNote.trim(),
        actor: null,
        seeded: false,
        edited: false,
      },
    ];
    await update({ timeline: next });
    setNewNote("");
    dismissTimelineStale();
  }

  return (
    <div className="flex gap-6">
      <nav className="hidden w-40 shrink-0 flex-col gap-2 pt-1 text-sm lg:flex">
        <a href="#pm-summary" className="text-muted-foreground hover:text-foreground">
          Summary
        </a>
        <a href="#pm-root-cause" className="text-muted-foreground hover:text-foreground">
          Root Cause
        </a>
        <a href="#pm-impact" className="text-muted-foreground hover:text-foreground">
          Impact
        </a>
        <a href="#pm-timeline" className="text-muted-foreground hover:text-foreground">
          Timeline
        </a>
        <a href="#pm-actions" className="text-muted-foreground hover:text-foreground">
          Action Items
        </a>
      </nav>

      <div className="min-w-0 flex-1 rounded-xl border border-border bg-card">
        <PostmortemSection
          id="pm-summary"
          title="Summary"
          value={pm.summary}
          placeholder="No summary written yet — add one."
          editable={canWrite}
          lastEditedBy={pm.summary_updated_by_email}
          lastEditedAt={pm.summary_updated_at}
          onSave={saveSection("summary")}
        />
        <PostmortemSection
          id="pm-root-cause"
          title="Root Cause"
          value={pm.root_cause}
          placeholder="No root cause recorded yet — add one."
          editable={canWrite}
          lastEditedBy={pm.root_cause_updated_by_email}
          lastEditedAt={pm.root_cause_updated_at}
          onSave={saveSection("root_cause")}
        />
        <PostmortemSection
          id="pm-impact"
          title="Impact"
          value={pm.impact}
          placeholder="No impact summary yet — add one."
          editable={canWrite}
          lastEditedBy={pm.impact_updated_by_email}
          lastEditedAt={pm.impact_updated_at}
          onSave={saveSection("impact")}
        />

        <section id="pm-timeline" className="scroll-mt-20 border-b border-border px-6 py-5">
          <div className="mb-3 flex items-center gap-2">
            <h3 className="text-sm font-semibold text-foreground">Timeline</h3>
            <span className="rounded-full border border-sky-500/40 bg-sky-500/10 px-2 py-0.5 text-xs font-semibold text-sky-400">
              Auto-seeded
            </span>
          </div>

          {timelineStale && (
            <Alert className="mb-3">
              <div className="flex w-full items-center justify-between gap-3">
                <div>
                  <AlertTitle>New timeline activity available</AlertTitle>
                  <AlertDescription>
                    The incident's timeline has new entries since this postmortem was generated.
                  </AlertDescription>
                </div>
                <Button size="sm" variant="secondary" onClick={dismissTimelineStale}>
                  Dismiss
                </Button>
              </div>
            </Alert>
          )}

          {pm.timeline.length === 0 ? (
            <p className="text-sm text-muted-foreground">No timeline entries captured.</p>
          ) : (
            <ul className="space-y-2">
              {pm.timeline.map((entry) => (
                <li key={entry.id} className="rounded-md border border-border bg-muted/40 p-3">
                  <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                    <span>
                      {new Date(entry.timestamp).toLocaleString()} ·{" "}
                      {SOURCE_LABELS[entry.source] ?? entry.source}
                      {entry.actor && <> · {entry.actor.name}</>}
                      {entry.edited && " · edited"}
                    </span>
                    {canWrite && (
                      <button
                        type="button"
                        className="text-danger-500 hover:underline"
                        onClick={() => removeTimelineEntry(entry.id)}
                      >
                        Remove
                      </button>
                    )}
                  </div>
                  {canWrite ? (
                    <Input
                      className="mt-1"
                      value={entry.label}
                      onChange={(e) => editTimelineEntry(entry.id, e.target.value)}
                    />
                  ) : (
                    <p className="mt-1 text-sm text-foreground">{entry.label}</p>
                  )}
                </li>
              ))}
            </ul>
          )}

          {canWrite && (
            <div className="mt-3 flex gap-2">
              <Input
                placeholder="Add a note to the timeline…"
                value={newNote}
                onChange={(e) => setNewNote(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && addNote()}
              />
              <Button size="sm" variant="secondary" onClick={addNote} disabled={!newNote.trim()}>
                Add note
              </Button>
            </div>
          )}
        </section>

        <section id="pm-actions" className="scroll-mt-20 px-6 py-5">
          <h3 className="mb-3 text-sm font-semibold text-foreground">Follow-up Action Items</h3>

          {pm.action_items.length === 0 ? (
            <div className="rounded-md border border-dashed border-border px-3 py-4 text-sm text-muted-foreground">
              No action items yet.
            </div>
          ) : (
            <ul className="space-y-2">
              {pm.action_items.map((item) => (
                <li key={item.id} className="flex items-center gap-2">
                  {canWrite ? (
                    <>
                      <Input
                        className="flex-1"
                        value={item.text}
                        onChange={(e) => editActionItem(item.id, e.target.value)}
                      />
                      <button
                        type="button"
                        className="text-xs text-danger-500 hover:underline"
                        onClick={() => removeActionItem(item.id)}
                      >
                        Remove
                      </button>
                    </>
                  ) : (
                    <p className="flex-1 text-sm text-foreground">{item.text}</p>
                  )}
                </li>
              ))}
            </ul>
          )}

          {canWrite && (
            <Button size="sm" variant="secondary" className="mt-3" onClick={addActionItem}>
              + Add action item
            </Button>
          )}
        </section>
      </div>
    </div>
  );
}
