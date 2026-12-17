# IncidentIQ — Implementation Tasks

Derived from `plans/`. Ordered by module dependency: **Authentication → Tenancy Model → Roles & Permissions → Incident Lifecycle → Incident Timeline & Communication → Task Tracking → Postmortem/Documentation**.

---

## 1. Authentication
Source: `plans/authentication-plan.md`

### Database Schema
- [x] Create `users` table (`id`, `email` UNIQUE case-insensitive, `password_hash`, `created_at`, `updated_at`)
- [x] Add `UNIQUE` index on `email` (doubles as login lookup index)

### Backend (FastAPI)
- [x] Implement password hashing via `passlib` (`bcrypt` scheme)
- [x] Implement JWT issuance (`create_access_token`) and validation (`get_current_user` dependency, `oauth2_scheme`)
- [x] `POST /api/auth/signup` — create user, auto-login (issue JWT), validate email/password server-side
- [x] `POST /api/auth/login` — verify credentials, return JWT; identical generic error for unknown email vs wrong password
- [x] `GET /api/auth/me` — return user + `organizations: [{org_id, name, role}]` (joins `memberships`)
- [x] Error handling: duplicate email on signup → `409`; missing/blank fields → `422`; invalid login → `401` generic message; missing/tampered/expired JWT → `401` uniformly
- [x] Ensure `password`/`password_hash` never appear in any response body or log
- [x] Confirm no social-login or SSO/SAML routes exist

### Frontend (React + TS + Tailwind + shadcn/ui)
- [x] Sign Up page (`routes/signup.tsx`) — email/password inputs, show/hide toggle, inline + server error handling
- [x] Log In page (`routes/login.tsx`) — generic credential-error alert, distinct network/5xx error alert, no "Forgot password" link
- [x] Org Selector page (`routes/org-selector.tsx`) — shown post-login when 2+ orgs
- [x] Session-Expired Modal (`components/session-expired-modal.tsx`) — global, non-dismissible, preserves `returnTo`
- [x] `AuthContext`/`useAuth()` hook — holds `{user, accessToken, status}`; prefer httpOnly cookie storage
- [x] API client 401 interceptor — opens Session-Expired modal if previously authenticated, else redirects to `/login`
- [x] Post-login/signup redirect logic based on `organizations.length` (0 → create org, 1 → dashboard, 2+ → org selector)
- [x] `RequireAuth` route guard wrapper
- [x] Wire JWT/session cookie as credential for WebSocket handshake; surface Session-Expired modal on socket auth rejection

### Key Edge Cases / Testing
- [ ] Valid signup → successful subsequent login (hash round-trip)
- [ ] Duplicate-email signup shows specific alert with "Log In" link
- [ ] Blank email/password blocked client-side and server-side (422)
- [ ] Wrong password vs unknown email produce identical response body/status
- [ ] DB inspection confirms `password_hash` is bcrypt digest, never raw password
- [ ] `GET /api/auth/me` organizations list matches `memberships` rows
- [ ] No token / tampered token / expired token all → 401 (including WebSocket upgrade)
- [x] Route/endpoint inventory confirms no social/SSO/SAML endpoints exist

---

## 2. Tenancy Model
Source: `plans/tenancy-model-plan.md`

### Database Schema
- [x] Create `organizations` table (`id`, `name`, `slug` UNIQUE, `created_at`, `updated_at`, `settings` JSONB)
- [x] Create `memberships` table (`id`, `org_id` FK, `user_id` FK, `role`, `created_at`) with `UNIQUE(org_id, user_id)`
- [x] Add `idx_memberships_user_id` and `idx_memberships_org_id` indexes
- [ ] Ensure every tenant-owned table (incidents, tasks, postmortems, etc.) includes `org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE` plus an `org_id`-leading index

### Backend (FastAPI)
- [x] `get_active_membership` dependency — resolves `(org_id, user.id)` from path param, 404 if no membership row (never 403)
- [x] Enforce `org_id` as mandatory path parameter on every tenant-scoped router (no ambient/implicit org context)
- [x] Enforce `org_id` as mandatory first filter in every service-layer query (shared query-building helper/base repository method), applied uniformly across CRUD
- [x] `POST /api/orgs` — create organization, caller becomes `org_admin` in same transaction
- [x] `GET /api/orgs` — list current user's organizations (for switcher + redirect logic)
- [x] `GET /api/orgs/{org_id}` — get org detail (404 if not a member)
- [x] `GET /api/orgs/{org_id}/members` — list org members (requires membership)

### Frontend (React + TS + Tailwind + shadcn/ui)
- [x] `OrgContext` (React context/store) — `activeOrgId`, `memberships`, `setActiveOrg()`
- [x] Organization Switcher component (`components/org-switcher.tsx`) — dropdown w/ role badges, "Create new organization" item, static label for single-org users
- [x] Create Organization page (`routes/orgs/new.tsx`)
- [x] Cross-tenant Not-Found state (`components/not-found-state.tsx`) — shared empty state for 404s
- [x] Org-switch flow — re-fetch dashboard data, tear down/reconnect WebSocket subscriptions scoped to new org
- [x] Route guards for `/orgs/:orgId/...` — confirm `orgId` present in `OrgContext.memberships` before firing API calls

### Key Edge Cases / Testing
- [ ] Independent org creation produces distinct rows, no shared state
- [ ] List/detail endpoints never leak cross-org rows (users, incidents, tasks, postmortems), including bulk/"all" views
- [ ] Guessed/enumerated foreign-org IDs return 404, not 403
- [ ] Multi-org membership is independent (adding/removing from one org doesn't affect others)
- [ ] User in Org A/B but not C: resolves A/B, 404 for C
- [ ] List operations scoped to active org only, verified on switch
- [ ] No operation runs with null/unresolved `org_id`; frontend shows loading state instead
- [ ] Scoping enforced across all CRUD verbs, not just GET

---

## 3. Roles & Permissions
Source: `plans/roles-permissions-plan.md`

### Database Schema
- [x] Extend `memberships.role` with `CHECK (role IN ('org_admin','responder','viewer'))`
- [x] Define `Role` Python enum mirroring the CHECK constraint (single source of truth)
- [x] (Optional) `invitations` table if async invite flow is chosen — **not implemented**: chose the simpler synchronous invite-by-email-if-user-exists flow instead (`POST .../members/invite` creates a `memberships` row directly if the email matches an existing user, 404 otherwise); no `invitations` table, no pending/invited state, no outbound email. See `BE/app/routers/memberships.py` module docstring.

### Backend (FastAPI)
- [x] `require_role(*allowed: Role)` dependency — composes on `get_active_membership`, raises 403 (not 404) on insufficient role
- [x] `GET /api/orgs/{org_id}/members` — any member (list w/ name/email/role/joined date)
- [x] `POST /api/orgs/{org_id}/members/invite` — org_admin only
- [x] `DELETE /api/orgs/{org_id}/members/{user_id}` — org_admin only; reject if target is sole remaining org_admin
- [x] `PATCH /api/orgs/{org_id}/members/{user_id}/role` — org_admin only; validate against enum; reject if demoting sole remaining org_admin
- [ ] Implement permission matrix across modules: `require_role(ORG_ADMIN)` for admin-only actions, `require_role(ORG_ADMIN, RESPONDER)` for incident-mutation actions — the `require_role` primitive is implemented and ready; applying it lives in the Incident Lifecycle/Task Tracking/Postmortem modules' own endpoints, which don't exist in this codebase yet (out of this module's scope — see those modules' plans)
- [ ] Org Admin bypasses assignee/participant checks that apply to Responder-level mutations — same as above: this is an incident-mutation-handler concern (Incident Lifecycle module), not implementable until that module's endpoints exist

### Frontend (React + TS + Tailwind + shadcn/ui)
- [x] Members & Roles settings screen (`routes/orgs/:orgId/settings/members.tsx`) — table, invite dialog, role select, remove action
- [x] Shared `RoleBadge` component (purple/blue/gray per role)
- [x] Last-Org-Admin guardrail — disable remove/demote control client-side when row is sole org_admin
- [x] `RoleGate` component — renders children only if role is in `allow` list (hide, not disable)
- [x] `useRequireRole(roles)` route-level hook for whole-page gating
- [x] Nav item gating for Members/org-settings (org_admin only)
- [x] `currentRole` derived from `OrgContext` active membership, re-evaluated on org switch

### Key Edge Cases / Testing
- [x] UI/API only ever expose exactly 3 roles, no hidden/extra value reachable
- [x] `memberships` uniqueness per `(org_id, user_id)`; role never cached across org switches
- [x] Only `require_role(ORG_ADMIN)`-gated endpoints can mutate roles
- [x] Invalid role rejected at UI, API (Pydantic enum), and DB (CHECK) layers
- [ ] Org Admin's incident-mutation checks skip "is assignee/IC" secondary check — no incident-mutation endpoints exist yet (Incident Lifecycle module); can't be verified until that module lands
- [ ] Viewer has no create/update permission anywhere (comprehensive check via shared gating primitives) — true within this module's own surface (member invite/remove/role-change all 403 for Viewer), but "anywhere" spans incident/task/postmortem mutation surfaces that don't exist in this codebase yet
- [ ] Last-remaining-Org-Admin blocked from removal/demotion (both endpoints) — guardrail logic is implemented in both `DELETE` and `PATCH .../role` handlers (`BE/app/routers/memberships.py::_sole_remaining_org_admin`); requires a live DB to exercise the actual count query end-to-end

---

## 4. Incident Lifecycle
Source: `plans/incident-lifecycle-plan.md`

### Database Schema
- [ ] Create `incidents` table (`id`, `org_id`, `title`, `description`, `severity` CHECK SEV1–4, `status` CHECK fixed sequence, `affected_component`, `source` CHECK manual/api, `declared_by_user_id`, `incident_commander_id`, `resolved_at`, `created_at`, `updated_at`)
- [ ] Add indexes: `idx_incidents_org_id`, `idx_incidents_org_status`, `idx_incidents_org_severity`, `idx_incidents_org_created_at`
- [ ] Create `incident_responders` join table (`id`, `incident_id`, `org_id`, `user_id`, `assigned_by_user_id`, `assigned_at`) with `UNIQUE(incident_id, user_id)` and `idx_incident_responders_incident_id`
- [ ] Consider Postgres Row-Level Security as defense-in-depth for `org_id` scoping

### Backend (FastAPI)
- [ ] `GET /api/orgs/{org_id}/incidents` — list, filter by status/severity
- [ ] `POST /api/orgs/{org_id}/incidents` — declare incident (Responder/Org Admin), defaults status=investigating, source=manual
- [ ] `GET /api/orgs/{org_id}/incidents/{id}` — detail incl. commander/responders; 404 cross-org
- [ ] `PATCH /api/orgs/{org_id}/incidents/{id}` — edit title/severity/description/component anytime
- [ ] `POST /api/orgs/{org_id}/incidents/{id}/transition` — validated fixed-order status transition; emits timeline + WS event; sets `resolved_at` on resolve
- [ ] `POST`/`DELETE /api/orgs/{org_id}/incidents/{id}/commander` — assign/unassign commander (must hold Responder/Org Admin role)
- [ ] `POST`/`DELETE /api/orgs/{org_id}/incidents/{id}/responders[/{user_id}]` — add/remove responder (idempotent add)
- [ ] `POST /api/incidents` — generic inbound webhook (org-scoped API key auth, no JWT), always creates in `investigating`, `source='api'`
- [ ] Implement `validate_transition` — single-step forward-only status transitions
- [ ] Call into Timeline module's `record_entry()` on every creation, transition, severity change, commander/responder assignment
- [ ] Validate commander/responder candidates are org members holding Responder/Org Admin role (commander) or any member (responder)
- [ ] Apply role checks: declare/PATCH/transition/commander/responders require Responder or Org Admin; GET requires any role; all 404 (not 403) on cross-org

### Frontend (React + TS + Tailwind + shadcn/ui)
- [ ] `IncidentDashboardPage` — filter bar, incident table w/ severity/status badges, age, task count; hide "Declare incident" for Viewer
- [ ] `DeclareIncidentDialog` — form w/ per-field inline errors (react-hook-form + zod)
- [ ] `IncidentDetailOverviewPanel` — inline-editable title/severity, status Stepper (only next step clickable), resolve confirmation dialog, commander/responders display
- [ ] `AssignmentPopover` — searchable member combobox for commander/responder assignment
- [ ] `IncidentsSocketProvider` — per-org and per-incident WebSocket subscriptions, patches React Query cache on events
- [ ] Shared `severityBadgeVariant`/`statusBadgeVariant` color maps
- [ ] Empty states: "No active incidents" vs "No incidents match filters"

### Key Edge Cases / Testing
- [ ] All four Declare Incident fields required, per-field errors
- [ ] Severity restricted to closed set of 4 values, client + server
- [ ] New incidents always start in `investigating` regardless of creation path
- [ ] Status advances one step at a time only; backend 409 on invalid transition
- [ ] Resolution is terminal/confirmed; `resolved_at` set for Postmortem module
- [ ] Viewer sees no declare/assignment controls (absence, not disabled)
- [ ] Cross-org incident access always 404
- [ ] No automatic commander/responder assignment; explicit action required
- [ ] Commander candidates limited to Responder/Org Admin role members
- [ ] No on-call/rotation/escalation affordances anywhere
- [ ] Webhook-created incidents visually identical except "via API" badge

---

## 5. Incident Timeline & Communication
Source: `plans/incident-timeline-communication-plan.md`

### Database Schema
- [ ] Create `incident_timeline_entries` table (`id`, `org_id`, `incident_id`, `entry_type` CHECK status_change/responder_action/manual_update, `author_user_id`, `payload` JSONB, `published_to_status_page` BOOLEAN default false, `occurred_at`, `created_at`)
- [ ] Add indexes: `idx_timeline_org_id`, `idx_timeline_incident_occurred_at`, partial `idx_timeline_published`
- [ ] Add CHECK constraints: manual_update must carry `payload.text`; `published_to_status_page` can only be true when `entry_type='manual_update'`

### Backend (FastAPI)
- [ ] `GET /api/orgs/{org_id}/incidents/{id}/timeline` — full chronological entry list (any authenticated org role)
- [ ] `POST /api/orgs/{org_id}/incidents/{id}/timeline/updates` — manual update (Responder/Org Admin only), `publish_to_status_page` defaults false
- [ ] `GET /api/status/{org_slug}` — public, unauthenticated status page data endpoint
- [ ] Internal `timeline_service.record_entry()` function — inserts row + broadcasts over WS; called by Incident Lifecycle module and this module's own update endpoint (no public "create status_change" route)
- [ ] WebSocket endpoint `WS /ws/orgs/{org_id}/incidents/{id}` — per-incident feed, JWT-validated at handshake, reject unauthorized (close code 4403)
- [ ] WebSocket endpoint `WS /ws/orgs/{org_id}/incidents` — per-org incident list feed
- [ ] In-process `ConnectionManager` registry (incident_id/org_id → sockets)
- [ ] Broadcast `timeline.entry_created` and `incident.updated` message types on `record_entry()`
- [ ] Proactively close sockets on org-membership revocation
- [ ] Enforce chronological ordering via server-set `occurred_at` (never client-supplied)
- [ ] Enforce attribution via JWT subject (never from request body)
- [ ] Enforce publish flag set once at creation, no PATCH to alter it after the fact

### Frontend (React + TS + Tailwind + shadcn/ui)
- [ ] `IncidentTimelineTab` — chronological feed, per-entry-type rendering (status_change/responder_action/manual_update), "Published" badge, Live connection indicator
- [ ] `PostUpdateComposer` — textarea + "Publish to status page" switch (default off) + submit button; hidden entirely for Viewer
- [ ] `PublicStatusPage` (`/status/:orgSlug`, unauthenticated route) — overall-status banner, incident cards w/ published updates only, past-incidents section, empty state
- [ ] `IncidentTimelineSocketProvider` — subscribes to per-incident WS channel, dedupes optimistic vs server entries
- [ ] "New updates ↓" floating button when user has scrolled up
- [ ] Reconnect-and-refetch reconciliation logic

### Key Edge Cases / Testing
- [ ] Status transitions produce exactly one timeline entry automatically, no manual duplicate-logging path
- [ ] Responder actions appear as attributed, timestamped entries
- [ ] Manual updates attributed to posting responder; Viewer cannot post (403)
- [ ] Entries always in strict chronological order across interleaved types
- [ ] Resolved incident's full timeline queryable by Postmortem module
- [ ] WebSocket pushes reach all clients with no polling in authenticated view
- [ ] Unauthorized WS connect attempts rejected at handshake; cross-tenant broadcasts structurally impossible
- [ ] Status page public, per-org, shows strictly published subset only
- [ ] Publish choice is per-update and immutable, not an incident-level toggle
- [ ] Unauthenticated users blocked from internal timeline route/API
- [ ] Dropped WS connections reconcile via refetch-on-reconnect

---

## 6. Task Tracking
Source: `plans/task-tracking-plan.md`

### Database Schema
- [ ] Create `tasks` table (`id`, `org_id`, `incident_id` FK CASCADE, `title` NOT NULL min length 1, `description`, `assignee_id` FK, `status` ENUM/CHECK to_do/in_progress/done default to_do, `due_at`, `created_by`, `created_at`, `updated_at`)
- [ ] Add indexes: `idx_tasks_incident_id`, `idx_tasks_org_id`, `idx_tasks_assignee_id`, composite `idx_tasks_incident_status`
- [ ] Confirm no `parent_task_id`/`labels`/`tags`/`template_id`/`recurrence` columns exist

### Backend (FastAPI)
- [ ] `GET /api/incidents/{incident_id}/tasks` — list w/ optional status filter; any authenticated org member
- [ ] `POST /api/incidents/{incident_id}/tasks` — create (Org Admin any incident; Responder only if participant; Viewer 403); validate title, assignee org membership, status enum
- [ ] `PATCH /api/incidents/{incident_id}/tasks/{task_id}` — same permission model; unrestricted status transitions; 404 if task doesn't belong to incident
- [ ] `DELETE /api/incidents/{incident_id}/tasks/{task_id}` — same permission model
- [ ] Shared `require_incident_write_access` dependency (Org Admin bypass, Responder-participant check, Viewer reject)
- [ ] Broadcast `task.created`/`task.updated`/`task.deleted` over the incident's existing WebSocket channel (reuse Timeline module's channel, no separate task channel)

### Frontend (React + TS + Tailwind + shadcn/ui)
- [ ] `IncidentTasksTab` — "Add task" button (hidden for Viewer/non-participant Responder), status filter tabs with counts
- [ ] `TaskRow` — inline-editable status badge/select, assignee avatar + reassignment combobox, overdue styling
- [ ] `TaskFormDialog` — create/edit form (title, description, assignee combobox pre-filtered to org members, status select, optional due-time picker)
- [ ] React Query (`['tasks', incidentId]`) w/ optimistic updates + WS cache patching via `useIncidentChannel`

### Key Edge Cases / Testing
- [ ] Task only reachable via parent incident's tab; no standalone task route
- [ ] Tasks never appear in a cross-incident aggregated view
- [ ] Assignee picker pre-filtered to org members (structurally unselectable otherwise)
- [ ] Status is a closed set in UI and schema; invalid values rejected at Pydantic/DB layer
- [ ] Direct status jumps (e.g. To Do → Done) are valid, no ordering enforcement
- [ ] Due time fully optional on create/update
- [ ] Overdue tasks get passive visual cue only, no backend job/notification
- [ ] Role matrix enforced server-side independent of UI (Org Admin/Responder/Viewer)
- [ ] No labels/tags/dependencies/subtask/recurring-task fields ever added

---

## 7. Postmortem / Documentation
Source: `plans/postmortem-documentation-plan.md`

### Database Schema
- [ ] Create `postmortems` table (`id`, `org_id`, `incident_id` UNIQUE FK CASCADE, `summary`, `root_cause`, `impact` default `''`, `timeline` JSONB default `[]`, `action_items` JSONB default `[]`, `generated_at`, `created_at`, `updated_at`, per-section `*_updated_by`/`*_updated_at`)
- [ ] Add `UNIQUE(incident_id)` constraint (enforces exactly one postmortem per incident)
- [ ] Add `idx_postmortems_org_id` index
- [ ] Confirm no approval/reviewer/publish-flag columns or tables exist

### Backend (FastAPI)
- [ ] `GET /api/incidents/{incident_id}/postmortem` — 404/`{available:false}` if incident not resolved (no role bypass); lazy-generate as safety net if row missing
- [ ] `postmortem_service.generate_draft(incident_id)` — internal hook on incident resolution; idempotent; builds seeded `timeline` JSONB from Timeline module's records; leaves 4 authored sections empty
- [ ] `PATCH /api/incidents/{incident_id}/postmortem` — partial per-section update (Org Admin: any incident; Responder: any resolved incident, not restricted to participation; Viewer: 403); stamps `*_updated_by`/`*_updated_at`
- [ ] Confirm no "approve"/"submit for review"/"publish" endpoint or field exists
- [ ] Broadcast `postmortem.timeline_stale` WS event on late timeline updates after draft generation (notify-only, no auto-merge)

### Frontend (React + TS + Tailwind + shadcn/ui)
- [ ] `IncidentPostmortemTab` — unavailable state (non-resolved, any role), generating state, document view (5 fixed sections in order)
- [ ] `PostmortemSection` — per-section textarea/read-only text, empty-state placeholder, "last edited by X" footer
- [ ] Action Items section — repeatable input rows + "Add action item" button
- [ ] Timeline section — editable/removable seeded entries + "Add note" control
- [ ] Per-section debounced autosave via React Query mutations (`['postmortem', incidentId]`)
- [ ] `postmortem.timeline_stale` banner listener on Timeline section
- [ ] Role-based editable vs read-only rendering (hide controls for Viewer)

### Key Edge Cases / Testing
- [ ] Unavailable state shown for non-resolved incidents, every role including Org Admin
- [ ] On resolution, Timeline pre-populated; authored sections start empty, never boilerplate-filled
- [ ] Exactly one postmortem per incident enforced at DB layer even on retried generation
- [ ] Draft content traces back to authoritative timeline, no manual re-entry
- [ ] Five sections and their order fixed, no customization surface anywhere
- [ ] No approve/publish action exists on screen or in API (verify absence)
- [ ] Viewer can read every section but every write path blocked (UI + direct API)
- [ ] Responder's postmortem-write permission is NOT restricted to incidents they responded to (confirm this intentional asymmetry vs Task Tracking)
