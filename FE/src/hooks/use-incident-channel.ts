import { useEffect, useRef } from "react";

import {
  buildIncidentTimelineSocketUrl,
  onWebSocketAuthRejected,
  WS_FORBIDDEN_CLOSE_CODE,
} from "@/lib/websocket-auth";

/**
 * Subscribes to the incident's existing per-incident WebSocket channel
 * (`WS /ws/orgs/{org_id}/incidents/{id}`, owned by the Incident Timeline &
 * Communication module) for *any* message type — not just
 * `timeline.entry_created`. Used by the Task Tracking and Postmortem
 * modules to patch their own React Query caches on `task.created|updated|
 * deleted` and `postmortem.timeline_stale` pushes (task-tracking-plan.md /
 * postmortem-documentation-plan.md), per the explicit "reuse the existing
 * channel, don't build a separate one" guidance — this opens its own
 * connection to that same backend room rather than threading a second
 * consumer through `IncidentTimelineSocketProvider`, since the Tasks/
 * Postmortem tabs can be open while the Timeline tab (and its provider)
 * isn't mounted at all.
 */
export function useIncidentChannel(
  orgId: string | undefined,
  incidentId: string | undefined,
  onMessage: (msg: Record<string, unknown>) => void
): void {
  const onMessageRef = useRef(onMessage);
  onMessageRef.current = onMessage;

  useEffect(() => {
    if (!orgId || !incidentId) return;
    let unmounted = false;
    let socket: WebSocket | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;

    function connect() {
      if (unmounted || !orgId || !incidentId) return;
      const url = buildIncidentTimelineSocketUrl(orgId, incidentId);
      socket = new WebSocket(url);

      socket.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data);
          onMessageRef.current(msg);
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
        reconnectTimer = setTimeout(connect, 2000);
      };
    }

    connect();

    return () => {
      unmounted = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      socket?.close();
    };
  }, [orgId, incidentId]);
}
