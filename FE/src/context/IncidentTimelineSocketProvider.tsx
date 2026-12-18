import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

import { buildIncidentTimelineSocketUrl, onWebSocketAuthRejected, WS_FORBIDDEN_CLOSE_CODE } from "@/lib/websocket-auth";
import * as timelineApi from "@/lib/timeline-api";
import type { TimelineEntry } from "@/lib/types";

export type SocketConnectionState = "connecting" | "connected" | "reconnecting";

interface IncidentTimelineSocketValue {
  entries: TimelineEntry[];
  connectionState: SocketConnectionState;
  loadError: string | null;
  /** Called by `PostUpdateComposer` right after a successful POST — the
   * response is already the authoritative, server-persisted entry, so this
   * is really "append now" rather than a true speculative placeholder; the
   * later WebSocket echo of the same entry id is deduped against this. */
  addLocalEntry: (entry: TimelineEntry) => void;
}

const IncidentTimelineSocketContext = createContext<IncidentTimelineSocketValue | undefined>(
  undefined
);

function sortByOccurredAt(entries: TimelineEntry[]): TimelineEntry[] {
  return [...entries].sort((a, b) => a.occurred_at.localeCompare(b.occurred_at));
}

function mergeEntry(prev: TimelineEntry[], entry: TimelineEntry): TimelineEntry[] {
  if (prev.some((e) => e.id === entry.id)) return prev;
  return sortByOccurredAt([...prev, entry]);
}

/**
 * Subscribes to the per-incident WebSocket channel
 * (`WS /ws/orgs/{org_id}/incidents/{id}`), keeps a reconciled, deduped,
 * chronologically-ordered list of timeline entries, and exposes connection
 * health for the "Live"/"Reconnecting…" indicator
 * (incident-timeline-communication-plan.md Section 4).
 *
 * Reconnect-and-refetch: on every reconnect after the *first* successful
 * connect, `GET .../timeline` is refetched once to reconcile any entries
 * missed while the socket was down (plan Section 3 "Reconnect/backfill").
 */
export function IncidentTimelineSocketProvider({
  orgId,
  incidentId,
  children,
}: {
  orgId: string;
  incidentId: string;
  children: ReactNode;
}) {
  const [entries, setEntries] = useState<TimelineEntry[]>([]);
  const [connectionState, setConnectionState] = useState<SocketConnectionState>("connecting");
  const [loadError, setLoadError] = useState<string | null>(null);

  const socketRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hasConnectedOnceRef = useRef(false);
  const unmountedRef = useRef(false);

  const refetch = useCallback(async () => {
    try {
      const rows = await timelineApi.listTimeline(orgId, incidentId);
      setEntries(sortByOccurredAt(rows));
      setLoadError(null);
    } catch {
      setLoadError("Couldn't load the timeline.");
    }
  }, [orgId, incidentId]);

  useEffect(() => {
    unmountedRef.current = false;
    hasConnectedOnceRef.current = false;

    // Initial load — independent of the socket, so the feed renders even if
    // the WS connection is slow to establish (design doc's loading/skeleton
    // state is handled by the consuming component based on `entries`).
    refetch();

    function connect() {
      if (unmountedRef.current) return;
      setConnectionState((s) => (s === "connected" ? "reconnecting" : s));
      const url = buildIncidentTimelineSocketUrl(orgId, incidentId);
      const ws = new WebSocket(url);
      socketRef.current = ws;

      ws.onopen = () => {
        if (unmountedRef.current) return;
        setConnectionState("connected");
        if (hasConnectedOnceRef.current) {
          // Reconnect reconciliation: refetch once to backfill any entries
          // missed during the gap.
          refetch();
        }
        hasConnectedOnceRef.current = true;
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data);
          if (msg.type === "timeline.entry_created" && msg.incident_id === incidentId) {
            setEntries((prev) => mergeEntry(prev, msg.entry as TimelineEntry));
          }
        } catch {
          // Ignore malformed frames rather than tearing down the connection.
        }
      };

      ws.onclose = (event) => {
        socketRef.current = null;
        if (unmountedRef.current) return;
        if (event.code === WS_FORBIDDEN_CLOSE_CODE) {
          onWebSocketAuthRejected();
          return;
        }
        setConnectionState("reconnecting");
        reconnectTimerRef.current = setTimeout(connect, 2000);
      };

      ws.onerror = () => {
        // onclose always follows onerror for browser WebSockets; no
        // separate handling needed here.
      };
    }

    connect();

    return () => {
      unmountedRef.current = true;
      if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current);
      socketRef.current?.close();
      socketRef.current = null;
    };
  }, [orgId, incidentId, refetch]);

  const addLocalEntry = useCallback((entry: TimelineEntry) => {
    setEntries((prev) => mergeEntry(prev, entry));
  }, []);

  const value = useMemo<IncidentTimelineSocketValue>(
    () => ({ entries, connectionState, loadError, addLocalEntry }),
    [entries, connectionState, loadError, addLocalEntry]
  );

  return (
    <IncidentTimelineSocketContext.Provider value={value}>
      {children}
    </IncidentTimelineSocketContext.Provider>
  );
}

export function useIncidentTimelineSocket(): IncidentTimelineSocketValue {
  const ctx = useContext(IncidentTimelineSocketContext);
  if (!ctx) {
    throw new Error(
      "useIncidentTimelineSocket must be used within an IncidentTimelineSocketProvider"
    );
  }
  return ctx;
}
