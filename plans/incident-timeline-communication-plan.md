# Incident Timeline & Communication — Implementation Plan

> Implements `specifications/incident-timeline-communication/incident-timeline-communication-spec.md` and `designs/incident-timeline-communication/incident-timeline-communication-design.md`. Tech stack per `requirement.md` section 9.

## 1. Overview

This module records every status change, responder action, and manually posted update on an incident as a single chronological, timestamped, attributed timeline — the system of record for "what happened and when." It pushes every new entry live to all connected clients over WebSockets (no polling), and maintains a per-organization public status page that surfaces only the subset of manual updates a responder explicitly chose to publish. It consumes lifecycle events from the Incident Lifecycle module and feeds the Postmortem module's draft generation.

## 2. Data Model / Database Schema (PostgreSQL)

### `incident_timeline_entries`

| Column | Type | Notes |
|---|---|---|
| `id` | `uuid` PK, default `gen_random_uuid()` | |
| `org_id` | `uuid` NOT NULL, FK → `organizations.id` | Denormalized for tenant-scoped queries without joining through `incidents` |
| `incident_id` | `uuid` NOT NULL, FK → `incidents.id` ON DELETE CASCADE | References Incident Lifecycle module's table |
| `entry_type` | `text` NOT NULL, `CHECK (entry_type IN ('status_change','responder_action','manual_update'))` | Three sources per spec 5.1 |
| `author_user_id` | `uuid` NULL, FK → `users.id` | Attribution; NULL only for system-generated entries with no human actor (none expected in practice — status changes/actions are always attributed to the acting user) |
| `payload` | `jsonb` NOT NULL | Shape varies by `entry_type`, see below — this is the "flexible content" JSONB field called out in requirement.md §9 |
| `published_to_status_page` | `boolean` NOT NULL DEFAULT `false` | Only ever `true` for `entry_type='manual_update'`; set at creation time per the posting responder's explicit choice, immutable after (no retroactive publish/unpublish in spec) |
| `occurred_at` | `timestamptz` NOT NULL DEFAULT `now()` | The authoritative ordering timestamp (spec: "exact time the entry was recorded") |
| `created_at` | `timestamptz` NOT NULL DEFAULT `now()` | Row-insert time; identical to `occurred_at` in practice but kept separate for audit clarity |

`payload` shapes by `entry_type`:
- `status_change`: `{"from": "investigating", "to": "identified"}`
- `responder_action`: `{"action": "joined_incident" | "assigned_commander" | "added_responder" | "removed_responder", "target_user_id": "<uuid>"}`
- `manual_update`: `{"text": "free-form responder update"}`

Indexes:
- `idx_timeline_org_id` on (`org_id`)
- `idx_timeline_incident_occurred_at` on (`incident_id`, `occurred_at`) — chronological feed per incident (TLC-07)
- `idx_timeline_published` on (`incident_id`, `published_to_status_page`) WHERE `published_to_status_page = true` — fast status-page queries (TLC-24)

Constraints:
- `CHECK (entry_type <> 'manual_update' OR payload ? 'text')` — manual updates must carry text.
- `published_to_status_page` can only be `true` when `entry_type = 'manual_update'`: enforce via `CHECK ((entry_type = 'manual_update') OR (published_to_status_page = false))` so status-change/responder-action rows can never leak to the public page (TLC-23) even through a bug — this is the structural guarantee the design doc calls for ("structurally never sent," not merely hidden client-side).

### Status page read model

No separate table is required: the public status page is served by a query against `incident_timeline_entries` filtered to `published_to_status_page = true`, joined to `incidents` filtered to `org_id = :org_id` (resolved from the status page's org slug/identifier — assumed exposed by the tenancy-model module, e.g. `organizations.slug`). This keeps a single source of truth rather than duplicating published content into a second table.

### Notes on multi-tenancy & dependent schema

- Assumes `organizations`, `users`, org-membership/role tables (tenancy-model, roles-permissions) and the `incidents` table (Incident Lifecycle module, including its `status`, `severity`, `affected_component` columns) already exist.
- All queries filter `WHERE org_id = :org_id`; consider Postgres RLS as defense-in-depth alongside app-level filtering, consistent with the Incident Lifecycle plan.

## 3. Backend Implementation (FastAPI)

### REST endpoints

| Method | Path | Auth | Request | Response | Notes |
|---|---|---|---|---|---|
| `GET` | `/api/orgs/{org_id}/incidents/{id}/timeline` | any authenticated org role | — | `200` list of entries, chronological order | Full internal timeline — all entry types, all entries regardless of publish flag |
| `POST` | `/api/orgs/{org_id}/incidents/{id}/timeline/updates` | Responder or Org Admin | `{text, publish_to_status_page: bool}` | `201` created entry | Manual update; `publish_to_status_page` defaults `false` (opt-in, per design) |
| `GET` | `/api/status/{org_slug}` | **public, no auth** | — | `200` `{org_name, overall_status, incidents: [{id, title, status, component, published_updates: [{occurred_at, text}]}]}` | Public status page data; excludes resolved incidents older than a cutoff into a separate `past_incidents` array per design (e.g. incidents resolved >7 days are grouped as "past") |

Internal, non-public entry creation is **not** exposed as a direct "create status_change/responder_action entry" endpoint — these entry types are only ever created server-side as a side effect of calls into other modules (see "Event producer hooks" below), which structurally prevents duplicate manual status-change logging (TLC-10).

### Event producer hook (internal function, not a route)

Expose a shared internal function, e.g. `timeline_service.record_entry(org_id, incident_id, entry_type, author_user_id, payload, published=False)`, that:
1. Inserts the row.
2. Broadcasts it over the incident's WebSocket channel (see below).
3. Is called by:
   - Incident Lifecycle module on incident creation (`entry_type='status_change'`, `payload={"from": null, "to": "investigating"}`, or a dedicated `incident_declared` variant), status transitions, and severity changes.
   - Incident Lifecycle module on commander/responder assignment (`entry_type='responder_action'`).
   - This module's own `POST .../timeline/updates` endpoint (`entry_type='manual_update'`).

### WebSocket endpoint / channel design

| Channel | Path | Scope | Subscriber auth |
|---|---|---|---|
| Per-incident live feed | `WS /ws/orgs/{org_id}/incidents/{id}` | One incident | JWT passed as query param or subprotocol at connect time; server validates the user is an org member with access to that `org_id`/`incident_id` before accepting the connection (reject with close code 4403 otherwise — TLC-17) |
| Per-org incident list feed | `WS /ws/orgs/{org_id}/incidents` | All incidents in an org (used by the Incident Lifecycle dashboard for live row updates) | Same auth pattern, scoped to `org_id` |

- Server-side connection registry: an in-process `ConnectionManager` (dict of `incident_id -> set[WebSocket]` and `org_id -> set[WebSocket]`) is sufficient for a single-process deployment; if horizontal scaling is ever needed, a Redis pub/sub backplane would replace the in-process dict — out of scope to build now but worth noting as the natural extension point.
- On `record_entry()`, broadcast `{"type": "timeline.entry_created", "incident_id": ..., "entry": {...}}` to all sockets registered for that `incident_id`, and a lighter `{"type": "incident.updated", "incident_id": ..., "status": ..., "severity": ...}` to all sockets registered for that `org_id` (for dashboard row updates).
- On disconnect/org-switch/navigate-away, the client sends a close frame and the server removes it from the registry; if a user's org membership is revoked mid-session, the server must proactively close their socket(s) for that org (checked on next broadcast or via a periodic membership-revalidation sweep) — matches the design doc's "You no longer have access to this incident" requirement.
- Reconnect/backfill: client reconnects and calls `GET .../timeline` to refetch and reconcile any entries missed during the gap (server does not need a replay/cursor mechanism for MVP — spec only requires "no polling" for the steady-state live view, not a guaranteed-delivery log).
- Tenant isolation (TLC-16, TLC-18): every broadcast is scoped strictly to the `incident_id`/`org_id` key in the registry; a connection is only ever registered under the org/incident it was authorized for at connect time, so cross-tenant leakage is structurally impossible rather than filtered post-hoc.

### Business logic

- **Chronological ordering** (TLC-07): entries are always queried `ORDER BY occurred_at ASC`; `occurred_at` is set server-side at insert time (never client-supplied) so ordering can't be spoofed.
- **Attribution** (TLC-06): `author_user_id` is always taken from the authenticated request's JWT subject, never from the request body.
- **Publish-to-status-page is per-update, immutable at creation** (TLC-27): the flag is set once, at insert, from the `publish_to_status_page` field on the manual-update request; there is no PATCH/update-after-the-fact endpoint for this flag, matching the spec's "per-update choice made ... at the time of posting."
- **Status page content selection**: the public endpoint's query only ever selects rows with `published_to_status_page = true`; it never has access to a flag it could accidentally invert, since status-change/responder-action rows can't have the flag `true` at all (DB CHECK constraint, section 2).

### Auth / permission checks

- `GET .../timeline` (internal): any authenticated member of the org (Org Admin, Responder, Viewer) — Viewer is read-only but can view the full timeline (TLC-25).
- `POST .../timeline/updates`: Responder or Org Admin only; Viewer gets `403` (TLC-11).
- `GET /api/status/{org_slug}`: no auth required at all — public route, excluded from the JWT-required middleware/dependency (TLC-20).
- Internal timeline route (frontend) for unauthenticated users: redirected to login, not rendered (TLC-26) — enforced by the frontend route guard plus the backend 401 on the underlying API call.
- WebSocket connect: reject unauthenticated or unauthorized-for-that-incident/org connection attempts at handshake time (TLC-17).

### Error cases (from test cases)

| Case | Response |
|---|---|
| Viewer posts manual update (TLC-11) | `403 Forbidden` |
| Empty/missing `text` on manual update | `422` (Pydantic: `text` required, non-empty) |
| WebSocket connect for unauthorized incident/org (TLC-17) | Connection rejected at handshake (close before accept, or close code 4403 immediately after) |
| Unauthenticated access to internal timeline route/API (TLC-26) | `401`; frontend redirects to login |
| Status page requested for nonexistent/unknown org slug | `404` (public-safe generic message, no stack trace, per design doc's "never resemble an internal app error") |
| Cross-org timeline entry leak attempt | Structurally prevented — all timeline queries and WS registrations are scoped by `org_id`/`incident_id` validated against the requester's membership |

## 4. Frontend Implementation (React + TypeScript + Tailwind + shadcn/ui)

References `designs/screens/incident-detail.html` (Timeline tab) and `designs/screens/status-page.html`.

### Pages/components

- **`IncidentTimelineTab`** (maps to `#panel-timeline` within the incident detail page's `Tabs`): chronological vertical feed (oldest at top, newest at bottom, auto-scroll to latest). Each row is a `TimelineEntry` component:
  - `status_change`: compact text "Status changed from **Investigating** to **Identified**" using the same status `Badge` variants as the Incident Lifecycle module.
  - `responder_action`: person icon + text (e.g. "Jane joined the incident", "Jane assigned Priya as Incident Commander").
  - `manual_update`: `Card`-like block with free text, avatar+name attribution, relative timestamp (hover tooltip shows exact UTC time), and a "Published to status page" `Badge`/icon when `published_to_status_page` is true — per the design doc, this badge is "the sole safeguard communicating to responders what customers can see" so it must render prominently, not as a faint icon.
  - A small pulsing "Live" `Badge` near the tab header reflecting WebSocket connection state (`connected` / `reconnecting`).
- **`PostUpdateComposer`** (sticky bar at the bottom of the timeline tab): shadcn `Textarea` + `Switch` labeled "Publish to status page" (default **off**) with supporting copy "Visible on your public status page" placed directly adjacent to it, + `Button` "Post update" (disabled while textarea is empty). On submit: optimistic local append + WebSocket will also deliver the authoritative copy to all clients (dedupe by entry id); on error, `Toast` "Couldn't post update — try again" and textarea content is preserved (not cleared).
  - Viewer role: composer replaced entirely with a muted note "Only Responders and Org Admins can post updates" — no textarea/button rendered (TLC-11, matches the "absence not disabled" pattern used elsewhere in this product).
- **`PublicStatusPage`** (maps to `status-page.html`, standalone unauthenticated route `/status/:orgSlug`, no app shell/nav): header with org name/logo, overall-status `Banner` (green "All systems operational" / amber "Investigating an issue" / red, derived from whether any active incident has published updates), list of incident `Card`s (title, status `Badge`, component, chronological list of only published updates — plain timestamp + text), with resolved incidents collapsing into a "Past incidents" section. `EmptyState` "No incidents to report" when nothing active is published.
  - Per the design doc's spec-literal recommendation: an incident with zero published updates does not appear on the status page at all (rather than showing with just a status badge) — implement the frontend to simply render whatever the `GET /api/status/{org_slug}` response contains, since the backend query already excludes unpublished-only incidents by construction... actually note: the backend returns `incidents` only for those with at least one published entry; keep this filtering server-side so the public page component stays a dumb renderer of the response.

### State management for live updates

- `IncidentTimelineSocketProvider` (or integrated into the Incident Lifecycle module's shared `IncidentsSocketProvider`) opens `WS /ws/orgs/{org_id}/incidents/{id}` when `IncidentTimelineTab` mounts; incoming `timeline.entry_created` messages append to a React Query cache list (`['timeline', incidentId]`) via `queryClient.setQueryData`, with dedupe against any optimistic local entry by matching on a client-generated temp id or by entry id once the server echoes it back.
- Connection state (`connecting` / `connected` / `reconnecting`) drives the "Live" indicator; on reconnect, refetch `GET .../timeline` once to reconcile any gap (per design doc's backfill requirement), merging by entry `id`.
- If the user scrolls up to read history, new incoming entries do not force-scroll them — instead show a floating "New updates ↓" `Button` that scrolls to bottom + marks seen when clicked.
- The public status page uses a plain polling-or-lightweight-refresh strategy (e.g. refetch every N seconds, or re-use the same WebSocket infra scoped to a public/unauthenticated channel) since the spec's "no polling" requirement is explicitly scoped to the authenticated incident view, not the public page.

### API/WebSocket integration points

- `timelineApi.list(incidentId)`, `timelineApi.postUpdate(incidentId, {text, publish})`, `statusPageApi.get(orgSlug)` as typed client functions.
- WebSocket message handling centralized in the provider described above; `IncidentTimelineTab` and the Incident Lifecycle dashboard both consume the same connection infrastructure but subscribe to different message types/channels.

## 5. Key Edge Cases / Test Scenarios

- Status transitions produce exactly one timeline entry per transition, automatically, in order — no manual duplicate-logging path exists in the UI or API (TLC-01, TLC-02, TLC-10).
- Responder actions (join, assigned as commander) appear as entries, attributed and timestamped (TLC-03, TLC-05, TLC-06).
- Manual updates are attributed to the posting responder and require the Responder/Org Admin role; Viewers cannot post (TLC-04, TLC-11).
- Entries always render/stored in strict chronological order, even when multiple types are interleaved (TLC-07, TLC-08).
- Resolved incident's full timeline (key timestamps, transitions, responders) is queryable by the Postmortem module for draft generation (TLC-09) — this module just needs to expose a complete, ordered read of entries; it does not generate the draft itself.
- WebSocket pushes reach all connected clients simultaneously, with no polling in the authenticated view, and reflect live on other responders' screens without refresh (TLC-12, TLC-13, TLC-14, TLC-15).
- Real-time channel strictly scoped per-incident/per-org; unauthorized connect attempts are rejected at handshake, and cross-tenant broadcasts are structurally impossible given the registry design (TLC-16, TLC-17, TLC-18).
- Status page is per-org, publicly viewable with no login, and shows strictly the published subset — never the full internal timeline, never unpublished responder-action noise (TLC-19, TLC-20, TLC-23, TLC-24, TLC-25).
- Publish choice is made once, per-update, at post time — not an incident-level toggle; posting a second unpublished update after a published one keeps only the first visible externally (TLC-21, TLC-22, TLC-27).
- Unauthenticated users cannot reach the internal timeline route/API; only the public status page is accessible without login (TLC-26).
- Dropped WebSocket connections must reconcile via refetch-on-reconnect rather than silently losing entries (design doc's reconnection requirement, supporting TLC-12–15's "trust the feed is current" goal).

## 6. Dependencies on Other Modules

- **Incident Lifecycle**: this module's `incidents.status`/`severity` columns, status-transition events, and commander/responder-assignment events are produced by that module; this plan assumes its `incidents` table (id, org_id, status, severity, affected_component, title) already exists and that it calls this module's `timeline_service.record_entry()` on every status change, severity change, and assignment action. Read the Incident Lifecycle plan for the exact transition/assignment endpoint contracts this module reacts to.
- **Tenancy model**: assumes `organizations` (including a public `slug` or similar identifier used in the public status page URL) and that every authenticated request resolves an `org_id`.
- **Roles & permissions**: assumes membership/role lookups (`has_role`, `is_org_member`) for gating `POST .../timeline/updates` to Responder/Org Admin and for validating WebSocket connection authorization.
- **Authentication**: assumes JWT-based sessions for all internal routes and the WebSocket handshake; the public status page and its API route are explicitly exempt from auth.
- **Postmortem / Documentation** (downstream): consumes this module's ordered timeline read (`GET .../timeline`) to auto-generate its draft once an incident reaches `resolved`; no write-back from Postmortem into timeline data is in scope here.
