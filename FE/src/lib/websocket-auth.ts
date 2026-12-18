/**
 * WebSocket auth wiring (Incident Timeline & Communication module).
 *
 * The backend validates the JWT at handshake time
 * (`app/routers/timeline.py::_authenticate_ws`), closing with code 4403 if
 * it's missing/invalid/expired or the caller isn't a member of the
 * requested org — there is no server-side distinction exposed beyond that
 * close code, same uniform-failure stance as the REST 401 interceptor.
 */
import { API_BASE_URL, getAccessToken } from "@/lib/api-client";

/** Close code the backend uses to reject an unauthorized/unauthenticated
 * WebSocket handshake (app/routers/timeline.py::WS_FORBIDDEN). */
export const WS_FORBIDDEN_CLOSE_CODE = 4403;

/**
 * Builds a `ws://`/`wss://` URL for one of this module's channels, with the
 * current access token attached as a query param — browsers' native
 * WebSocket API can't set an Authorization header, so the token travels as
 * `?token=...` instead (presented at connect time, validated before the
 * server accepts the handshake).
 */
export function buildIncidentTimelineSocketUrl(orgId: string, incidentId: string): string {
  return _buildWsUrl(`/ws/orgs/${orgId}/incidents/${incidentId}`);
}

export function buildOrgIncidentListSocketUrl(orgId: string): string {
  return _buildWsUrl(`/ws/orgs/${orgId}/incidents`);
}

function _buildWsUrl(path: string): string {
  const token = getAccessToken() ?? "";
  const wsBase = API_BASE_URL.replace(/^http/, "ws");
  return `${wsBase}${path}?token=${encodeURIComponent(token)}`;
}

/**
 * Called when a WS connection is rejected/closed with the 4403 "forbidden"
 * code — surfaces the same Session-Expired modal used for REST 401s rather
 * than failing silently, per the design doc. Wired into AuthContext's
 * 401-equivalent handling via `setUnauthorizedHandler` (app/lib/api-client.ts).
 */
let onRejected: (() => void) | null = null;

export function registerWebSocketAuthRejectedHandler(handler: (() => void) | null): void {
  onRejected = handler;
}

export function onWebSocketAuthRejected(): void {
  if (onRejected) {
    onRejected();
  }
}
