import { useEffect, useRef, useState } from "react";

import { PostUpdateComposer } from "@/components/incidents/post-update-composer";
import { TimelineEntryRow } from "@/components/incidents/timeline-entry-row";
import {
  IncidentTimelineSocketProvider,
  useIncidentTimelineSocket,
} from "@/context/IncidentTimelineSocketProvider";

function LiveIndicator({ state }: { state: "connecting" | "connected" | "reconnecting" }) {
  if (state === "connected") {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-400">
        <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />
        Live
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
      <span className="h-1.5 w-1.5 rounded-full border border-muted-foreground" />
      {state === "connecting" ? "Connecting…" : "Reconnecting…"}
    </span>
  );
}

function TimelineFeed() {
  const { entries, connectionState, loadError } = useIncidentTimelineSocket();
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [hasScrolledUp, setHasScrolledUp] = useState(false);
  const prevCountRef = useRef(0);
  const isFirstLoadRef = useRef(true);

  // Auto-scroll to the latest entry on first load, and on every new entry
  // *unless* the user has scrolled up to read history (design doc: "if the
  // user has scrolled up ... a 'New updates ↓' floating Button appears
  // rather than forcibly auto-scrolling them away").
  useEffect(() => {
    const container = scrollRef.current;
    if (!container) return;
    const grew = entries.length > prevCountRef.current;
    prevCountRef.current = entries.length;
    if (isFirstLoadRef.current && entries.length > 0) {
      isFirstLoadRef.current = false;
      container.scrollTop = container.scrollHeight;
      return;
    }
    if (grew && !hasScrolledUp) {
      container.scrollTop = container.scrollHeight;
    }
  }, [entries, hasScrolledUp]);

  function handleScroll() {
    const container = scrollRef.current;
    if (!container) return;
    const distanceFromBottom =
      container.scrollHeight - container.scrollTop - container.clientHeight;
    setHasScrolledUp(distanceFromBottom > 80);
  }

  function scrollToBottom() {
    const container = scrollRef.current;
    if (!container) return;
    container.scrollTop = container.scrollHeight;
    setHasScrolledUp(false);
  }

  return (
    <div className="flex h-[32rem] flex-col rounded-xl border border-border bg-card">
      <div className="flex items-center justify-between border-b border-border px-4 py-3">
        <h2 className="text-sm font-semibold text-foreground">Timeline</h2>
        <LiveIndicator state={connectionState} />
      </div>

      <div className="relative min-h-0 flex-1">
        <div
          ref={scrollRef}
          onScroll={handleScroll}
          className="h-full space-y-1 overflow-y-auto px-4 py-3"
        >
          {entries.length === 0 && !loadError ? (
            <div className="space-y-2 py-2">
              {[0, 1, 2].map((i) => (
                <div key={i} className="h-10 w-full animate-pulse rounded bg-muted" />
              ))}
            </div>
          ) : (
            entries.map((entry) => <TimelineEntryRow key={entry.id} entry={entry} />)
          )}
          {loadError && (
            <p className="py-4 text-center text-sm text-muted-foreground">{loadError}</p>
          )}
        </div>

        {hasScrolledUp && (
          <button
            type="button"
            onClick={scrollToBottom}
            className="absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full border border-border bg-popover px-3 py-1.5 text-xs font-medium text-foreground shadow-lg hover:bg-muted"
          >
            New updates ↓
          </button>
        )}
      </div>
    </div>
  );
}

/**
 * `IncidentTimelineTab` (incident-timeline-communication-plan.md Section 4
 * — maps to `#panel-timeline` in the incident detail page's Tabs). Owns the
 * WebSocket subscription lifecycle (opens when this mounts, tears down on
 * unmount/navigate-away) via `IncidentTimelineSocketProvider`.
 */
export function IncidentTimelineTab({
  orgId,
  incidentId,
  canPost,
}: {
  orgId: string;
  incidentId: string;
  /** false for Viewer — composer is replaced with a muted note, not
   * rendered-then-disabled (TLC-11/ROLE-29). */
  canPost: boolean;
}) {
  return (
    <IncidentTimelineSocketProvider orgId={orgId} incidentId={incidentId}>
      <div className="flex flex-col gap-0">
        <TimelineFeed />
        <div className="rounded-b-xl border border-t-0 border-border bg-card">
          {canPost ? (
            <PostUpdateComposer orgId={orgId} incidentId={incidentId} />
          ) : (
            <div className="border-t border-border p-4 text-center text-sm text-muted-foreground">
              Only Responders and Org Admins can post updates.
            </div>
          )}
        </div>
      </div>
    </IncidentTimelineSocketProvider>
  );
}
