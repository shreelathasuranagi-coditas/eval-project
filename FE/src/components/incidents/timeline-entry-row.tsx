import { StatusBadge } from "@/components/incidents/status-badge";
import { Badge } from "@/components/ui/badge";
import type { IncidentStatus, TimelineEntry } from "@/lib/types";

function formatExactUtc(iso: string): string {
  const d = new Date(iso);
  return d.toUTCString().replace("GMT", "UTC");
}

function formatRelative(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const diffSec = Math.max(0, Math.floor(diffMs / 1000));
  if (diffSec < 5) return "just now";
  if (diffSec < 60) return `${diffSec}s ago`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  return `${diffDay}d ago`;
}

const RESPONDER_ACTION_LABELS: Record<string, string> = {
  commander_assigned: "assigned a new Incident Commander",
  commander_unassigned: "unassigned the Incident Commander",
  responder_added: "added a responder",
  responder_removed: "removed a responder",
  severity_changed: "changed the severity",
};

function Timestamp({ entry }: { entry: TimelineEntry }) {
  return (
    <span
      className="ml-2 shrink-0 text-xs text-muted-foreground"
      title={`${formatExactUtc(entry.occurred_at)}`}
    >
      {formatRelative(entry.occurred_at)}
    </span>
  );
}

function actorLabel(entry: TimelineEntry): string {
  return entry.author_email ?? "System";
}

/**
 * Per-entry-type rendering (incident-timeline-communication-design.md "1.
 * Incident Timeline (internal)"): status-change entries render compactly
 * with status Badges inline, responder actions get a person-icon-style
 * compact line, and manual updates get a Card-like block with the
 * "Published to status page" badge — "the sole safeguard communicating to
 * responders what customers can see," so it must render prominently.
 */
export function TimelineEntryRow({ entry }: { entry: TimelineEntry }) {
  if (entry.entry_type === "status_change") {
    const from = entry.payload.from as IncidentStatus | null | undefined;
    const to = entry.payload.to as IncidentStatus;
    return (
      <div className="flex items-start gap-3 py-2.5">
        <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-primary" aria-hidden />
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5 text-sm">
          <span className="font-medium text-foreground">{actorLabel(entry)}</span>
          <span className="text-muted-foreground">changed status</span>
          {from ? (
            <>
              <span className="text-muted-foreground">from</span>
              <StatusBadge status={from} />
              <span className="text-muted-foreground">to</span>
            </>
          ) : (
            <span className="text-muted-foreground">to</span>
          )}
          <StatusBadge status={to} />
          <Timestamp entry={entry} />
        </div>
      </div>
    );
  }

  if (entry.entry_type === "responder_action") {
    const action = String(entry.payload.action ?? "");
    const label = RESPONDER_ACTION_LABELS[action] ?? action.split("_").join(" ");
    const severityNote =
      action === "severity_changed" && entry.payload.from && entry.payload.to
        ? ` (${entry.payload.from} → ${entry.payload.to})`
        : "";
    return (
      <div className="flex items-start gap-3 py-2.5">
        <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-muted text-xs" aria-hidden>
          👤
        </span>
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5 text-sm">
          <span className="font-medium text-foreground">{actorLabel(entry)}</span>
          <span className="text-muted-foreground">
            {label}
            {severityNote}
          </span>
          <Timestamp entry={entry} />
        </div>
      </div>
    );
  }

  // manual_update
  const text = String(entry.payload.text ?? "");
  return (
    <div className="rounded-lg border border-border bg-muted/40 p-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm">
          <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-muted text-xs" aria-hidden>
            💬
          </span>
          <span className="font-medium text-foreground">{actorLabel(entry)}</span>
          <Timestamp entry={entry} />
        </div>
        {entry.published_to_status_page && (
          <Badge variant="blue" title="Visible on the public status page">
            Published
          </Badge>
        )}
      </div>
      <p className="mt-2 whitespace-pre-wrap text-sm text-foreground">{text}</p>
    </div>
  );
}
