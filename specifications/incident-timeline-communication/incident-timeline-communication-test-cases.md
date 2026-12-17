# Incident Timeline & Communication — Test Cases

Derived from `incident-timeline-communication-spec.md` (Section 5 "Incident Timeline & Communication" of the IncidentIQ product requirements).

## Timeline Recording

| ID | Title | Preconditions | Steps | Expected Result | Priority |
|---|---|---|---|---|---|
| TLC-01 | Status transition auto-creates timeline entry | Incident exists in "Investigating" status | 1. Transition incident status from Investigating to Identified via Incident Lifecycle module | A timeline entry is automatically created recording the status transition; responder did not manually log it | High |
| TLC-02 | Every lifecycle status transition produces an entry | Incident exists | 1. Transition incident through Investigating → Identified → Monitoring → Resolved sequentially | Each transition produces its own corresponding timeline entry, in order | High |
| TLC-03 | Responder action recorded on timeline | Incident exists, responder available | 1. Responder joins the incident<br>2. Responder is assigned as Incident Commander | Both actions appear as timeline entries | High |
| TLC-04 | Manual update posted and attributed | Responder is authenticated and part of incident | 1. Responder posts a free-text update to the timeline | Update appears on the timeline, attributed to the posting responder | High |
| TLC-05 | Timeline entry has timestamp | Any timeline entry created (status change, action, or manual update) | 1. Inspect the entry's properties | Entry contains the exact time it was recorded | High |
| TLC-06 | Timeline entry has attribution | Manual update or responder action occurs | 1. Inspect the entry | The user who posted/performed the action is recorded against the entry | High |
| TLC-07 | Entries displayed in chronological order | Multiple entries exist (status changes, actions, manual updates) interleaved in time | 1. Load the incident timeline | Entries are displayed/stored strictly in the order they occurred | High |
| TLC-08 | Timeline is single source of truth per incident | Incident with multiple entry types | 1. Review timeline for "what happened and when" | Timeline contains a complete, chronological record covering all recorded events for that incident | Medium |
| TLC-09 | Resolved incident timeline feeds postmortem draft | Incident transitioned to Resolved, has timeline entries (key timestamps, status transitions, responders involved) | 1. Resolve the incident<br>2. Trigger/observe postmortem draft auto-generation | Draft postmortem is auto-generated using timeline data (key timestamps, transitions, responders) | High |
| TLC-10 | Status changes cannot be manually logged as duplicate entries | Incident status just transitioned automatically | 1. Attempt to have a responder manually create a duplicate "status change" style entry for the same transition | System relies on automatic recording for status transitions; manual logging of status changes is not a required/expected capability (out of scope per spec, which states responders do not need to manually log status changes) | Low |
| TLC-11 | Non-responder role posting manual update | Viewer role user authenticated into incident (per Roles & Permissions: Viewers have read-only access) | 1. Viewer attempts to post a manual timeline update | Action is rejected; Viewers have read-only access to timelines | Medium |

## Real-Time Delivery

| ID | Title | Preconditions | Steps | Expected Result | Priority |
|---|---|---|---|---|---|
| TLC-12 | Timeline update pushed via WebSocket | Client connected to incident view over WebSocket | 1. A new timeline entry is recorded (status change, action, or manual update) | Entry is pushed live to the connected client without the client requesting it | High |
| TLC-13 | Push delivered to all connected clients | Multiple clients connected to the same incident's view | 1. A timeline entry is recorded | All connected clients receive the update simultaneously, without page refresh | High |
| TLC-14 | No polling mechanism used | Client connected to incident view | 1. Monitor network traffic from client over a period with no new entries | Client issues no repeated/polling requests for updates; only the WebSocket push channel is used | Medium |
| TLC-15 | Live update reflects on responder's view without refresh | Responder viewing an incident | 1. Another responder posts a manual update | Original responder's view updates live (status/new entry) with no manual refresh | High |
| TLC-16 | Client only receives pushes for authorized incidents | Client authenticated to Org A, connected to Org A incident view | 1. An update occurs on an Org B incident | Client does NOT receive the push for the Org B incident (real-time channel is scoped to incident/organization) | High |
| TLC-17 | Unauthorized client cannot subscribe to incident's real-time channel | Client not authorized to view a given incident | 1. Client attempts to open a WebSocket connection/subscription for that incident | Connection/subscription is rejected; no updates are pushed | High |
| TLC-18 | Real-time channel scoping respects multi-tenant isolation | Clients from two different organizations connected | 1. Trigger timeline updates in each organization's incidents independently | Each client only receives updates for its own organization's incidents; no cross-tenant leakage | High |

## Status Page

| ID | Title | Preconditions | Steps | Expected Result | Priority |
|---|---|---|---|---|---|
| TLC-19 | Each organization has its own status page | Two organizations exist, each with incidents | 1. View Org A's status page<br>2. View Org B's status page | Each organization has a distinct status page showing only its own published updates | High |
| TLC-20 | Status page viewable without login | No authentication session present | 1. Navigate to an organization's status page URL | Page loads and displays published updates without requiring login | High |
| TLC-21 | Responder chooses to publish update to status page | Responder posting a manual timeline update | 1. Responder posts update and selects "publish to status page" option | Update appears both on internal timeline and on the organization's public status page | High |
| TLC-22 | Update not marked for publication stays internal | Responder posting a manual timeline update | 1. Responder posts update WITHOUT selecting publish-to-status-page option | Update appears on internal timeline only; does NOT appear on the public status page | High |
| TLC-23 | Responder actions not flagged for publication never leak to status page | Responder joins incident / is assigned as Incident Commander (not a publish-eligible action) | 1. Check the organization's public status page | Internal-only responder action entries are not visible on the status page | High |
| TLC-24 | Status page shows only subset of entries, not full timeline | Incident has a mix of published and unpublished entries | 1. Compare internal full timeline to public status page content | Status page displays strictly the subset explicitly marked for publication; internal timeline shows all entries | High |
| TLC-25 | Status page distinct from internal timeline for authenticated org members | Org Admin, Responder, and Viewer accounts available | 1. Each authenticated role views the incident's internal timeline<br>2. Each also views the public status page | Internal timeline (full) is available to authenticated org members; status page (subset) is the separate external-facing view | Medium |
| TLC-26 | Unauthenticated user cannot access internal timeline | No authentication session present | 1. Attempt to navigate directly to an incident's internal timeline view | Access is denied/redirected; only the public status page is accessible without login | High |
| TLC-27 | Status page selection is per-update, not an incident-level toggle | Responder posting multiple updates on the same incident | 1. Post one update marked for publication<br>2. Post a second update not marked for publication | Only the first update appears on the status page; the second remains internal, confirming per-update granularity | Medium |
