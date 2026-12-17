# Task Tracking — Implementation Plan

Source: `specifications/task-tracking/task-tracking-spec.md`, `task-tracking-test-cases.md`, `designs/task-tracking/task-tracking-design.md`, `designs/screens/incident-detail.html`, `requirement.md`.

## 1. Overview

Task Tracking lets Responders and Org Admins capture and manage the concrete resolution action items for a single incident: a per-incident, flat (non-Kanban, non-cross-incident) list of tasks with a title/description, an assignee drawn from the org's member list, a fixed three-state status (`To Do` / `In Progress` / `Done`), and an optional due time. It is deliberately lightweight — no epics, sprints, subtasks, labels, dependencies, recurring tasks/templates, or cross-incident board — and lives entirely as a sub-resource of its parent incident, visible to everyone working that incident and updated live via WebSockets.

## 2. Data Model / Database Schema

### `tasks` table

| Column | Type | Constraints / Notes |
|---|---|---|
| `id` | `UUID` | PK, default `gen_random_uuid()` |
| `org_id` | `UUID` | NOT NULL, FK → `organizations.id`; denormalized from parent incident for fast tenant-scoped queries and RLS-style filtering (TASK-05) |
| `incident_id` | `UUID` | NOT NULL, FK → `incidents.id` (incidents table owned by incident-lifecycle module); tasks only ever exist in the context of one incident (TASK-01, TASK-23) |
| `title` | `TEXT` | NOT NULL, min length 1 (TASK-10) |
| `description` | `TEXT` | NULLABLE — supplementary free text beyond the title |
| `assignee_id` | `UUID` | NOT NULL, FK → org member / user table (membership table owned by tenancy-model/roles-permissions); must resolve to a member of `org_id` (TASK-11, TASK-12) |
| `status` | `TEXT` / Postgres `ENUM task_status` | NOT NULL, one of `to_do`, `in_progress`, `done`; DB-level CHECK or native enum so invalid values are structurally rejected (TASK-21); DEFAULT `'to_do'` (TASK-13, TASK-17) |
| `due_at` | `TIMESTAMPTZ` | NULLABLE (TASK-14, TASK-15) |
| `created_by` | `UUID` | NOT NULL, FK → users; who created the task (for audit/"last edited" style display) |
| `created_at` | `TIMESTAMPTZ` | NOT NULL, default `now()` |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL, default `now()`, updated on every write (trigger or application-level) |

**Constraints:**
- `FOREIGN KEY (incident_id) REFERENCES incidents(id) ON DELETE CASCADE` — a task cannot outlive its incident.
- `FOREIGN KEY (org_id) REFERENCES organizations(id)`.
- `CHECK (status IN ('to_do','in_progress','done'))` if not using a native enum.
- No independent `task_id`-only lookup route is exposed without `incident_id` in scope (enforced at the API layer, see below) — reinforces TASK-23.
- No `parent_task_id`, `labels`, `tags`, `template_id`, or `recurrence` columns — intentionally absent per TASK-07/08/16.

**Indexes:**
- `idx_tasks_incident_id` on `(incident_id)` — primary access pattern (list tasks for an incident).
- `idx_tasks_org_id` on `(org_id)` — tenant isolation checks / admin-level queries.
- `idx_tasks_assignee_id` on `(assignee_id)` — supports a future "my tasks" surfacing without requiring a cross-incident board today (per design doc note).
- Composite `idx_tasks_incident_status` on `(incident_id, status)` to serve the Tasks tab's status-filter tabs efficiently.

## 3. Backend Implementation (FastAPI)

All routes are nested under the incident resource and require a validated JWT with org membership matching the incident's `org_id`.

### Endpoints

- **`GET /api/incidents/{incident_id}/tasks`**
  - Query params: optional `status` filter (`to_do|in_progress|done`).
  - Response: `[{ id, incident_id, title, description, assignee: {id, name, avatar_url}, status, due_at, created_at, updated_at }]`.
  - Auth: any authenticated member of the incident's org (Org Admin, Responder, Viewer) — read access per TASK-29.
  - 403 if the requesting user's org does not match the incident's `org_id` (cross-tenant isolation, TASK-06).

- **`POST /api/incidents/{incident_id}/tasks`**
  - Request: `{ title: str, description?: str, assignee_id: UUID, status?: "to_do"|"in_progress"|"done", due_at?: datetime }`.
  - Business logic:
    1. Load incident, confirm `incident.org_id == current_user.org_id`, else 404/403.
    2. Permission check: Org Admin → allowed on any incident; Responder → allowed only if responder is a participant on this incident (incident membership from incident-lifecycle module), else 403 (TASK-26); Viewer → 403 (TASK-27).
    3. Validate `title` non-empty (422 if missing, TASK-10).
    4. Validate `assignee_id` resolves to a member of `incident.org_id` (422/400 "assignee must be an org member" if not found or wrong org, TASK-11/TASK-12).
    5. Default `status` to `to_do` if omitted; reject any value outside the enum (422, TASK-21).
    6. Insert row with `org_id` copied from the incident.
    7. Broadcast `task.created` event over the incident's WebSocket channel.
  - Response: `201` with the created task object.

- **`PATCH /api/incidents/{incident_id}/tasks/{task_id}`**
  - Request: partial `{ title?, description?, assignee_id?, status?, due_at? }`.
  - Business logic: same incident-scoping and permission checks as POST (Org Admin: any incident; Responder: must be a participant on the incident, TASK-25/26; Viewer: 403, TASK-28). Re-validate `assignee_id` org membership and `status` enum on change. Status transitions are unrestricted among the three values — no workflow ordering is enforced (TASK-22). Updates `updated_at`. Broadcasts `task.updated` over the incident's WebSocket channel.
  - 404 if `task_id` does not belong to `incident_id` (enforces TASK-23 — no cross-incident task lookup).
  - Response: `200` with updated task.

- **`DELETE /api/incidents/{incident_id}/tasks/{task_id}`** *(supported per design's row overflow menu, optional per spec but included for completeness of CRUD)*
  - Same permission model as PATCH. Broadcasts `task.deleted`. Response `204`.

### Error cases (from test cases)

| Case | Handling |
|---|---|
| Missing title (TASK-10) | `422 Unprocessable Entity`, field-level error |
| Missing/invalid assignee (TASK-11, TASK-12) | `422`/`400` with message distinguishing "required" vs "not an org member" |
| Invalid status string (TASK-21) | `422`, enum validation at the Pydantic schema layer before it ever reaches the DB |
| Cross-org access attempt (TASK-06) | `403 Forbidden`, no data leaked in response |
| Responder acting on incident they're not part of (TASK-26) | `403 Forbidden` |
| Viewer attempting write (TASK-27/28) | `403 Forbidden` on POST/PATCH/DELETE, independent of UI hiding controls |
| Task id not under given incident_id (TASK-23) | `404 Not Found` |

### WebSocket integration

- Reuse the incident's existing per-incident WebSocket channel/room (`incident:{incident_id}`) established by the incident-timeline-communication module rather than creating a separate task channel, per the design doc's guidance to match the Timeline module's per-incident subscription model.
- Message shape: `{ type: "task.created"|"task.updated"|"task.deleted", data: <task> }`.
- No org-wide broadcast; connections are scoped and torn down on navigation away from the incident, consistent with existing channel lifecycle management.

### Permission helper

A shared dependency (e.g. `require_incident_write_access(incident, user)`) reused by all three mutating endpoints, encapsulating: Org Admin bypass, Responder-must-be-participant check (via the incident's responder/participant list from incident-lifecycle), and Viewer rejection — avoids duplicating role logic per endpoint and keeps it consistent with the same checks used by the Timeline/incident modules.

## 4. Frontend Implementation (React + TypeScript + Tailwind + shadcn/ui)

### Components

- **`IncidentTasksTab`** (`src/features/tasks/IncidentTasksTab.tsx`) — top-level tab panel mounted inside the incident detail page's tab set (`Overview | Timeline | Tasks | Postmortem`), mirroring `designs/screens/incident-detail.html`'s `#panel-tasks`.
  - Header row: "Add task" `Button` (hidden entirely for Viewers and for Responders not on the incident — "hide don't disable" pattern from the design doc) + status filter `Tabs` (`All / To Do / In Progress / Done` with live counts).
  - Body: `TaskList` rendering `TaskRow` items, or `EmptyState` / filtered-empty `EmptyState` / loading skeleton / error `Alert` per the design doc's state matrix.
- **`TaskRow`** — status `Badge`→`Select` (editable inline for Admin/participating Responder, static `Badge` for Viewer/non-participant), title text, assignee `Avatar` + name (click opens reassignment `Combobox`, write-gated), due time with overdue styling (amber/red) when `due_at < now && status !== 'done'`.
- **`TaskFormDialog`** — shadcn `Dialog` used for both create and edit, with `Input`/`Textarea` (title/description), `Combobox` (assignee, pre-filtered to the incident's org members via the org members API), `Select` (status, default `To Do` on create), optional `DateTimePicker` (due time, with explicit "No due time" clear control).

### State management

- Server state via a data-fetching layer (e.g. React Query / TanStack Query) keyed by `['tasks', incidentId]`; `useQuery` for list, `useMutation` for create/update/delete with optimistic updates (per design doc: optimistic local update + last-write-wins reconciliation on the next WebSocket push, no conflict-resolution UI).
- WebSocket subscription hook (`useIncidentChannel(incidentId)`, shared with Timeline module) dispatches `task.created|updated|deleted` events to patch the React Query cache directly, keeping all open clients in sync without manual refresh.
- Local UI-only state (active filter tab, dialog open/closed, which row is being edited) kept in component state, not global store.

### API integration points

- `GET /api/incidents/{id}/tasks?status=` on tab mount and on filter change (or filter purely client-side once the full list is cached, per volume expectations of a per-incident list).
- `POST /api/incidents/{id}/tasks` on Add-task submit.
- `PATCH /api/incidents/{id}/tasks/{taskId}` on inline status change and on edit-dialog submit.
- `DELETE /api/incidents/{id}/tasks/{taskId}` from the row overflow menu.
- Assignee `Combobox` options sourced from the existing org-members endpoint (owned by tenancy-model/roles-permissions module), filtered to the incident's `org_id`.

### Forms

- Create/Edit task form validates client-side (title required, assignee required) mirroring server validation, surfacing inline field errors exactly as in `designs/screens/incident-detail.html`'s `#task-modal` (`is-error` class pattern, error text under the field) before submit; server-side 422s map back onto the same field errors as a fallback.
- Status `Select` in both the inline row and the form dialog only ever offers the three fixed values — no free-text entry possible.

## 5. Key Edge Cases / Test Scenarios

- A task is only ever reachable via its parent incident's tab; no standalone task route/URL exists (TASK-23).
- Tasks never appear outside their own incident's list — explicitly no "My Tasks"/"All Tasks" aggregated view is built, now or as a stretch goal (TASK-03, TASK-04).
- Assignee picker is pre-filtered to the incident's org members so an out-of-org assignee is structurally unselectable, not merely rejected after the fact (TASK-12).
- Status field is a closed set in both UI and schema — `Blocked`/`Cancelled`/arbitrary strings are rejected at the Pydantic/DB layer even if someone calls the API directly (TASK-21).
- Direct status jumps (e.g., `To Do` → `Done` skipping `In Progress`) are valid and must not be blocked by any ordering logic (TASK-22).
- Due time is fully optional on create and remains nullable on update; no validation beyond "must be a parsable datetime" (TASK-14, TASK-15).
- Overdue tasks get a passive visual cue only — no backend job, notification, or auto-escalation is implemented (TASK-30).
- Role matrix must be enforced server-side regardless of what the UI shows: Org Admin (any incident), Responder (only incidents they participate in), Viewer (read-only) — test both the UI hiding and the API 403 independently (TASK-24–28).
- No labels/tags/dependencies/subtask fields are ever added to the schema or API response, even as optional fields (TASK-16).
- No recurring task or "create from template" endpoint/action exists (TASK-07).

## 6. Dependencies on Other Modules

- **incidents / incident-lifecycle:** requires an `incidents` table with at minimum `id`, `org_id`, `status`, and an incident-participant/responder list to evaluate "Responder is part of this incident" for permission checks (TASK-25/26). Task rows FK to `incidents.id` and cascade-delete with it.
- **incident-timeline-communication:** reuses the existing per-incident WebSocket channel/room abstraction for broadcasting task events rather than introducing a parallel real-time mechanism.
- **tenancy-model:** `org_id` scoping pattern and cross-org isolation guarantees (TASK-05/06) are inherited directly from the shared tenancy convention used across all tenant-owned tables.
- **roles-permissions / authentication:** assumes a JWT-authenticated request carries the user's `user_id` and org role(s); the three-role permission matrix (Org Admin / Responder / Viewer) and the org-members list (for assignee validation and the assignee Combobox) are defined and exposed by this module, not re-implemented here.
