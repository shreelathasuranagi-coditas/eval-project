/**
 * Org-switch event bus.
 *
 * TODO (Incident Timeline & Communication module): once a WebSocket
 * connection for incident timelines exists, subscribe to it here via
 * `onOrgSwitch` to tear down the previous org's subscription and open a new
 * one scoped to the newly active org_id — per tenancy-model-design.md's
 * "Real-Time/WebSocket Considerations" and "Switching active organization"
 * flow. No WebSocket exists yet (see lib/websocket-auth.ts), so this is
 * presently a no-op bus with zero listeners; `OrgContext.setActiveOrg` calls
 * `notifyOrgSwitch` on every org switch regardless, so the integration point
 * is already wired for whenever that module lands.
 */
type OrgSwitchListener = (orgId: string) => void;

const listeners = new Set<OrgSwitchListener>();

export function onOrgSwitch(listener: OrgSwitchListener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function notifyOrgSwitch(orgId: string): void {
  listeners.forEach((listener) => listener(orgId));
}
