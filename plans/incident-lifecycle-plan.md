# Incident Lifecycle — Implementation Plan

> Implements `specifications/incident-lifecycle/incident-lifecycle-spec.md` and `designs/incident-lifecycle/incident-lifecycle-design.md`. Tech stack per `requirement.md` section 9.

## 1. Overview

The Incident Lifecycle module owns the core incident record: classifying incidents on a fixed SEV1–SEV4 severity scale, driving them through a fixed, ordered status sequence (Investigating → Identified → Monitoring → Resolved), creating them (manual "Declare Incident" action or generic inbound `POST /api/incidents` webhook), and manually staffing them with an Incident Commander and responders drawn from the organization's member list. It does not own the timeline feed, task tracking, or postmortems — those modules consume events this module produces.

## 2. Data Model / Database Schema (PostgreSQL)

### `incidents`

| Column | Type | Notes |
|---|---|---|
| `id` | `uuid` PK, default `gen_random_uuid()` | |
| `org_id` | `uuid` NOT NULL, FK → `organizations.id` | Tenant scoping on every row |
| `title` | `text` NOT NULL | |
| `description` | `text` NOT NULL | |
| `severity` | `text` NOT NULL, `CHECK (severity IN ('SEV1','SEV2','SEV3','SEV4'))` | Fixed scale, no org override (enforce via CHECK, not a lookup table, so it can never be made configurable by data) |
| `status` | `text` NOT NULL DEFAULT `'investigating'`, `CHECK (status IN ('investigating','identified','monitoring','resolved'))` | |
| `affected_component` | `text` NOT NULL | Free text / combobox value, not a normalized FK (spec doesn't require a component catalog) |
| `source` | `text` NOT NULL DEFAULT `'manual'`, `CHECK (source IN ('manual','api'))` | Drives the "via API" badge in the UI |
| `declared_by_user_id` | `uuid` NULL, FK → `users.id` | Nullable: API-created incidents may have no authenticated declaring user |
| `incident_commander_id` | `uuid` NULL, FK → `users.id` | Must be an org member; app-layer check restricts to Responder/Org Admin role |
| `resolved_at` | `timestamptz` NULL | Set when status → resolved |
| `created_at` | `timestamptz` NOT NULL DEFAULT `now()` | |
| `updated_at` | `timestamptz` NOT NULL DEFAULT `now()` | Updated via trigger or app layer on every write |

Indexes:
- `idx_incidents_org_id` on (`org_id`)
- `idx_incidents_org_status` on (`org_id`, `status`) — supports dashboard "Active" filter
- `idx_incidents_org_severity` on (`org_id`, `severity`)
- `idx_incidents_org_created_at` on (`org_id`, `created_at` DESC) — default sort

### `incident_responders`

Join table for the many-to-many "responders added to an incident" relationship (separate from the single `incident_commander_id` FK above, since any number of responders can be added).

| Column | Type | Notes |
|---|---|---|
| `id` | `uuid` PK | |
| `incident_id` | `uuid` NOT NULL, FK → `incidents.id` ON DELETE CASCADE | |
| `org_id` | `uuid` NOT NULL | Denormalized for tenant-scoped queries/RLS without a join |
| `user_id` | `uuid` NOT NULL, FK → `users.id` | Must be a member of `org_id` (app-layer check) |
| `assigned_by_user_id` | `uuid` NOT NULL, FK → `users.id` | |
| `assigned_at` | `timestamptz` NOT NULL DEFAULT `now()` | |

Constraints: `UNIQUE (incident_id, user_id)` — a member is added as a responder at most once.
Index: `idx_incident_responders_incident_id` on (`incident_id`).

### Notes on multi-tenancy & dependent schema

- `organizations`, `users`, and org-membership/role tables are assumed to be defined by the **tenancy-model** and **roles-permissions** modules. This module only references `org_id` (FK to `organizations`) and `user_id` (FK to `users`), and relies on those modules to expose a permission check such as `has_role(user_id, org_id, role)` and a membership lookup (`is_org_member(user_id, org_id)`).
- Consider PostgreSQL Row-Level Security (`org_id = current_setting('app.current_org_id')`) as a defense-in-depth layer in addition to app-level `WHERE org_id = :org_id` filtering on every query, to satisfy INC-27 (incidents never visible cross-org) even against a buggy query.

## 3. Backend Implementation (FastAPI)

All endpoints are under `/api/orgs/{org_id}/incidents` except the generic inbound webhook. All require a valid JWT (except the webhook, which uses its own auth — see below) and resolve `org_id` from the authenticated user's active-org context; every query filters `WHERE org_id = :org_id`.

### Endpoints

| Method | Path | Auth | Request | Response | Notes |
|---|---|---|---|---|---|
| `GET` | `/api/orgs/{org_id}/incidents` | any role | query params: `status` (`active`\|`all`\|`resolved`), `severity[]` | `200` list of incident summaries | `active` = status != resolved |
| `POST` | `/api/orgs/{org_id}/incidents` | Responder or Org Admin | `{title, severity, affected_component, description}` | `201` incident (status=investigating, source=manual) | Server sets `status='investigating'`, `source='manual'`, `declared_by_user_id=current_user` |
| `GET` | `/api/orgs/{org_id}/incidents/{id}` | any role, org-scoped | — | `200` incident detail incl. commander/responders | `404` if not found or wrong org (never reveal cross-org existence — INC-27) |
| `PATCH` | `/api/orgs/{org_id}/incidents/{id}` | Responder or Org Admin | `{title?, severity?, description?, affected_component?}` | `200` updated incident | Title/severity/description editable anytime (INC-06); each severity change appends a timeline entry (delegated event — see Timeline module) |
| `POST` | `/api/orgs/{org_id}/incidents/{id}/transition` | Responder or Org Admin | `{to_status}` | `200` updated incident | Validates fixed-order transition (see logic below); emits timeline + WebSocket event |
| `POST` | `/api/orgs/{org_id}/incidents/{id}/commander` | Responder or Org Admin | `{user_id}` | `200` updated incident | `user_id` must hold Responder role (or Org Admin, per design doc) in org |
| `DELETE` | `/api/orgs/{org_id}/incidents/{id}/commander` | Responder or Org Admin | — | `200` | Unassigns commander |
| `POST` | `/api/orgs/{org_id}/incidents/{id}/responders` | Responder or Org Admin | `{user_id}` | `201` | Adds to `incident_responders`; idempotent (409 or no-op if already present) |
| `DELETE` | `/api/orgs/{org_id}/incidents/{id}/responders/{user_id}` | Responder or Org Admin | — | `204` | |
| `POST` | `/api/incidents` | **generic webhook**, no user session | `{org_id or org_token, title, severity, affected_component, description}` | `201` incident (`source='api'`) | See below |

### Inbound webhook (`POST /api/incidents`)

- Generic, not vendor-specific (INC-25/26): payload is `{api_key, title, severity, affected_component, description}` (or org resolved via a per-org API key/bearer token rather than a session JWT — org API keys are assumed to be issued by the tenancy-model/org-settings module; this module just validates the key resolves to exactly one `org_id` and stamps `source='api'`).
- Same validation as manual creation: all four fields required, `severity` must be one of `SEV1..SEV4` (400 otherwise — mirrors INC-05).
- Always creates in `investigating` status (INC-23), same lifecycle as manual (INC-24).
- Does **not** require role checks (no authenticated user) but does require a valid org-scoped API key — reject with `401` if missing/invalid.
- On success, triggers the same timeline-entry + WebSocket broadcast as manual creation (delegated to Timeline & Communication module's event hook).

### Business logic

**Status transition validation** (INC-09–11, INC-13):
```
ORDER = ["investigating", "identified", "monitoring", "resolved"]
def validate_transition(current: str, target: str):
    if ORDER.index(target) != ORDER.index(current) + 1:
        raise HTTPException(409, "Invalid transition: status can only advance one step at a time")
```
- Only forward, single-step transitions are allowed — no skip-ahead (Investigating → Resolved directly is rejected, INC-13), no backward moves (not required by spec, and the design's Stepper UI never exposes it).
- Transitioning to `resolved` sets `resolved_at = now()` and is the trigger point the Postmortem module listens for (INC-12) — this module just needs to make `resolved_at`/`status` queryable; it does not generate the postmortem itself.
- Every successful transition writes a timeline entry (`event_type='status_change'`, payload `{from, to}`) via a call into the Timeline & Communication module's entry-creation function, and broadcasts over that module's WebSocket channel — this module does not duplicate timeline storage, it is the primary *producer* of entries.

**Severity handling**: `CHECK` constraint is the authoritative enforcement of INC-05/INC-07 (no custom tiers possible at the DB layer); application layer also validates via a Pydantic enum (`SeverityEnum = Literal["SEV1","SEV2","SEV3","SEV4"]`) so invalid values 422 before hitting the DB.

**Commander/responder assignment**:
- Validate `user_id` is a member of `org_id` (via roles-permissions module's membership check) — reject `400` otherwise (INC-30).
- For commander assignment, validate the target user holds Responder (or Org Admin, per design) role in that org — reject `400`/`403` otherwise (INC-28).
- No automatic assignment anywhere in the creation path — fields are left NULL/empty until an explicit assignment call (INC-32).

**Auth/permission checks** (delegated to roles-permissions module's decorator/dependency, applied here):
- `POST .../incidents` (declare), `PATCH`, `/transition`, `/commander`, `/responders`: require role ∈ {Responder, Org Admin} (INC-15–17).
- `GET` endpoints: any authenticated org member (Org Admin, Responder, Viewer).
- All endpoints 404 (not 403) when the incident's `org_id` doesn't match the caller's active org, so as not to leak existence across tenants (INC-27).

### Error cases (from test cases)

| Case | Response |
|---|---|
| Missing Title/Severity/Affected component/Description on create (INC-18–21) | `422` with per-field validation errors (Pydantic model, `title`/`severity`/`affected_component`/`description` all required, non-empty strings) |
| Invalid severity value e.g. "SEV5"/"P1" (INC-05) | `422` — Pydantic `Literal` enum rejects before business logic runs |
| Non-sequential status transition (INC-13) | `409 Conflict` with message describing the expected next status |
| Viewer attempts declare/transition/assign (INC-17) | `403 Forbidden` |
| Cross-org incident access (INC-27) | `404 Not Found` |
| Assigning a non-member as commander/responder (INC-30) | `400 Bad Request` |
| Assigning a non-Responder/Admin as commander (INC-28) | `400 Bad Request` |
| Webhook with invalid/missing API key | `401 Unauthorized` |

## 4. Frontend Implementation (React + TypeScript + Tailwind + shadcn/ui)

References concrete markup/structure in `designs/screens/dashboard.html` and `designs/screens/incident-detail.html`.

### Pages/components

- **`IncidentDashboardPage`** (maps to `dashboard.html`): page header with org name (`page-head__eyebrow`/`title`), primary `Button` "Declare incident" (shadcn `Button`, hidden entirely for Viewer role, not just disabled — INC-17), filter bar (`Tabs` for Active/All/Resolved + `Select`/multi-select for severity), and a `Table` of incidents (columns: Severity `Badge`, Title link, Status `Badge`, Component, Commander `Avatar`, Age (live relative-time, re-rendered via `setInterval` or a `useNow()` hook), Tasks count).
  - Color mapping: SEV1=red, SEV2=orange, SEV3=yellow, SEV4=gray/blue; Investigating=amber, Identified=blue, Monitoring=teal, Resolved=green/gray — implement as a shared `severityBadgeVariant`/`statusBadgeVariant` map, consistent with `designs/design-system/styles.css` badge tokens.
  - `EmptyState` variants: "No active incidents" (healthy, Active filter) vs "No incidents match filters" (with "Clear filters" button) — distinct copy per design doc.
  - Loading: skeleton `Table` rows. Error: `Alert` with retry `Button`.
- **`DeclareIncidentDialog`** (shadcn `Dialog`, maps to the `#declare-modal` markup): form with `Input` (title), `Select` (severity, each option rendering a color-coded badge preview), `Input`/`Combobox` (affected component, seeded from a recent-components suggestion list), `Textarea` (description). Per-field inline error text under each required field (not a single top-level alert) — react-hook-form + zod schema mirroring the backend Pydantic validation. Submit button shows spinner + disables form; on success, `Dialog` closes, `Toast` "Incident declared", router navigates to `/incidents/:id`.
- **`IncidentDetailOverviewPanel`** (maps to `#incident-header`/`#panel-overview`): title (inline-editable for Responder/Admin via `contentEditable` or an inline `Input` swap, static `h1` for Viewer), severity `Select` with colored badge trigger, status rendered as a horizontal `Stepper`/segmented control — only the immediate next step is clickable (others rendered inert/greyed with a tooltip "Resolve after Monitoring" etc., per design, enforcing INC-13 in the UI layer in addition to the backend 409). Transitioning to `resolved` opens an `AlertDialog` confirmation ("Resolve this incident? This will make the postmortem available.") before calling the transition endpoint.
  - Commander: avatar + name, or "Unassigned" `Button` "Assign Commander" opening `AssignmentPopover`.
  - Responders: `AvatarStack` with `+N` overflow and "Add responder" trigger.
  - Viewer role: entire panel read-only — Badges instead of interactive `Select`/`Stepper`, no assignment buttons.
- **`AssignmentPopover`** (maps to `#assign-modal`): shadcn `Command` (searchable combobox) listing org members fetched from the roles-permissions/membership module's member-list endpoint, with avatar/name/role `Badge`; rows offer "Assign as Commander" (only enabled for Responder/Org-Admin-role members) and "Add as Responder" (toggle). Currently-assigned members shown checked at top. `EmptyState` when org has no other members.

### State management for live updates

- A single `IncidentsSocketProvider` (React context) opens one WebSocket connection per active org (`wss://.../ws/orgs/{org_id}/incidents`) when the dashboard mounts, and the detail page additionally subscribes to `wss://.../ws/incidents/{id}` (channel/connection design owned by the Timeline & Communication module — this module only needs to react to the message types it cares about: `incident.created`, `incident.status_changed`, `incident.severity_changed`, `incident.commander_assigned`, `incident.responder_added/removed`).
- Use a client cache (React Query / TanStack Query) keyed by `['incidents', orgId]` and `['incident', id]`; on each relevant WebSocket message, patch the cache (`queryClient.setQueryData`) rather than refetching, so the dashboard table/detail panel update live without a full reload — per the design doc's "no polling" and "subtle highlight flash" requirements for new/changed rows.
- Tear down the org-level subscription on org switch and the incident-level subscription on navigating away from the detail page (cleanup in `useEffect`).

### API/WebSocket integration points

- REST calls via a typed API client (`incidentsApi.declare()`, `.transition()`, `.assignCommander()`, `.addResponder()`, etc.) hitting the endpoints in section 3.
- WebSocket message handling lives in the shared provider described above; this module's components are pure consumers of the resulting cache state (they do not open their own sockets).

## 5. Key Edge Cases / Test Scenarios

- All four Declare Incident fields required; reject with per-field errors, not whole-form rejection (INC-18–21).
- Severity restricted to a closed `Select` of exactly 4 values both client- and server-side; no free-text path (INC-05, INC-07).
- New incidents always start in `investigating`, regardless of creation path (INC-08, INC-23).
- Status only advances one fixed step at a time; UI disables non-adjacent steps, backend enforces with 409 (INC-13, INC-14).
- Reaching `resolved` is a terminal, confirmed action; after resolution the Stepper/severity become read-only in the UI (reasonable inference per design doc) and `resolved_at` is set for the Postmortem module to key off of (INC-11, INC-12).
- Viewer role sees no "Declare Incident"/assignment controls at all — absence, not disabled state (INC-17, matches design doc's anti-pattern guidance).
- Cross-org incident access always resolves as Not Found, never a permission-denied leak of existence (INC-27).
- No automatic commander/responder assignment ever; fields explicitly show "Unassigned" until a deliberate action (INC-32).
- Commander candidates limited to org members holding Responder (or Org Admin) role; responder/commander candidates limited to org members only, no external invite flow inline (INC-28, INC-30).
- No on-call/rotation/escalation affordances anywhere in the assignment UI or API surface (INC-33–35) — product decision to simply not build these, not to build-and-hide them.
- Incident created via webhook is visually/functionally identical to manual declaration except for an optional "via API" source badge/tooltip (INC-25, INC-26).

## 6. Dependencies on Other Modules

- **Tenancy model**: assumes an `organizations` table and that every request resolves an authenticated user's active `org_id`; this module's tables FK to `organizations.id` and filter all queries by it.
- **Roles & permissions**: assumes a membership table (org ↔ user ↔ role) and exposes permission-check utilities (`has_role`, `is_org_member`) that this module's endpoints depend on for the Responder/Org-Admin-only actions and for validating commander/responder eligibility.
- **Authentication**: assumes JWT-based session handling issues the bearer token this module's endpoints require (except the generic webhook, which uses a separate org-scoped API key mechanism assumed to be issued by an org-settings/API-key feature, not designed here).
- **Incident Timeline & Communication** (downstream, not upstream): this module is the primary *producer* of timeline entries (incident creation, status transitions, severity changes, commander/responder assignment are all responder-action/status-change events) and of the incidents' live-update WebSocket payloads; it calls into that module's entry-creation/broadcast function rather than owning timeline storage itself. The Timeline module's plan should be read alongside this one for the full event contract.
- **Postmortem / Documentation** (downstream): triggered by this module's `resolved_at`/status transition to `resolved`, but postmortem generation and storage are out of scope here.
