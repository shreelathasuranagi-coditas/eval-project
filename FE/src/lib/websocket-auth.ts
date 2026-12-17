/**
 * WebSocket auth wiring stub.
 *
 * TODO (Incident Timeline & Communication module): there is no WebSocket
 * connection in the app yet (no incidents exist). When that module opens the
 * incident-timeline socket, it should:
 *   1. Call `getAccessToken()` (from "@/lib/api-client") and present it as
 *      the connection credential — either as a query param on the socket URL
 *      (e.g. `wss://.../ws/incidents/:id?token=...`) or as the first message
 *      after connecting, depending on what the backend's WS auth middleware
 *      expects.
 *   2. If the server rejects the handshake (invalid/expired token), call
 *      `onWebSocketAuthRejected()` below instead of failing silently, so the
 *      same Session-Expired modal used for REST 401s is shown — per the
 *      design doc's "surface the same Session-Expired modal rather than a
 *      silent connection failure."
 *
 * This function is the integration point; wire it into AuthContext's
 * 401-equivalent handling once a WS auth-rejection event exists to call it.
 */
export function onWebSocketAuthRejected(): void {
  // Intentionally unimplemented until the WebSocket module exists.
  // When implemented, this should invoke the same handler AuthContext
  // registers via `setUnauthorizedHandler` in "@/lib/api-client".
  console.warn(
    "[websocket-auth] onWebSocketAuthRejected() called but no WebSocket module is wired up yet. " +
      "TODO: connect this to AuthContext's session-expired handling once the Incident Timeline " +
      "module establishes a real WebSocket connection."
  );
}
