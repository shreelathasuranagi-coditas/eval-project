import { useEffect, useRef, useState } from "react";

import { buildOrgIncidentListSocketUrl, onWebSocketAuthRejected, WS_FORBIDDEN_CLOSE_CODE } from "@/lib/websocket-auth";

export type OrgSocketConnectionState = "connecting" | "connected" | "reconnecting";

interface IncidentUpdatedMessage {
  type: "incident.updated";
  incident_id: string;
  status: string | null;
  severity: string | null;
}

/**
 * Subscribes to the per-org incident-list WebSocket feed
 * (`WS /ws/orgs/{org_id}/incidents`) — the Incident Lifecycle dashboard's
 * live-row-update channel (incident-timeline-communication-plan.md Section
 * 3: "used by the Incident Lifecycle dashboard for live row updates").
 *
 * This replaces the plain-fetch-only dashboard left by the Incident
 * Lifecycle module with a live feed: `onIncidentUpdated` is called for every
 * `incident.updated` push so the caller can patch its already-loaded
 * `IncidentSummary[]` in place (status/severity) without a full refetch —
 * callers that need the *full* row shape (e.g. a brand-new incident
 * appearing) still refetch on their own cadence/trigger, since this socket
 * only ever carries the lightweight `incident.updated` shape, never a full
 * incident object (plan Section 3).
 */
export function useOrgIncidentSocket(
  orgId: string | undefined,
  onIncidentUpdated: (message: IncidentUpdatedMessage) => void
): OrgSocketConnectionState {
  const [connectionState, setConnectionState] = useState<OrgSocketConnectionState>("connecting");
  const onIncidentUpdatedRef = useRef(onIncidentUpdated);
  onIncidentUpdatedRef.current = onIncidentUpdated;

  useEffect(() => {
    if (!orgId) return;
    let unmounted = false;
    let socket: WebSocket | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;

    function connect() {
      if (unmounted || !orgId) return;
      setConnectionState((s) => (s === "connected" ? "reconnecting" : s));
      const url = buildOrgIncidentListSocketUrl(orgId);
      socket = new WebSocket(url);

      socket.onopen = () => {
        if (!unmounted) setConnectionState("connected");
      };

      socket.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data);
          if (msg.type === "incident.updated") {
            onIncidentUpdatedRef.current(msg as IncidentUpdatedMessage);
          }
        } catch {
          // Ignore malformed frames.
        }
      };

      socket.onclose = (event) => {
        socket = null;
        if (unmounted) return;
        if (event.code === WS_FORBIDDEN_CLOSE_CODE) {
          onWebSocketAuthRejected();
          return;
        }
        setConnectionState("reconnecting");
        reconnectTimer = setTimeout(connect, 2000);
      };
    }

    connect();

    return () => {
      unmounted = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      socket?.close();
    };
  }, [orgId]);

  return connectionState;
}
