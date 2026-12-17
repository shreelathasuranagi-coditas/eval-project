# Postmortem / Documentation — Implementation Plan

Source: `specifications/postmortem-documentation/postmortem-documentation-spec.md`, `postmortem-documentation-test-cases.md`, `designs/postmortem-documentation/postmortem-documentation-design.md`, `designs/screens/incident-detail.html`, `requirement.md`.

## 1. Overview

The Postmortem module makes exactly one structured postmortem document available per incident once that incident reaches `Resolved` status. On resolution, a draft is auto-generated from the incident's recorded timeline — seeding only the Timeline section with key timestamps, status transitions, and responders involved — while four author-written sections (Summary, Root Cause, Impact, Follow-up Action Items for Prevention) start empty and are filled in by the team. The section structure is fixed (not customizable per org), and there is no approval workflow or status-page publishing — this is a lightweight, autosaving drafting/editing surface, not a document pipeline.

## 2. Data Model / Database Schema

### `postmortems` table

| Column | Type | Constraints / Notes |
|---|---|---|
| `id` | `UUID` | PK, default `gen_random_uuid()` |
| `org_id` | `UUID` | NOT NULL, FK → `organizations.id`; denormalized from parent incident |
| `incident_id` | `UUID` | NOT NULL, UNIQUE, FK → `incidents.id` — the `UNIQUE` constraint enforces exactly one postmortem per incident at the DB level (PM-03) |
| `summary` | `TEXT` | NOT NULL DEFAULT `''` — author-written, empty until edited (PM-16) |
| `root_cause` | `TEXT` | NOT NULL DEFAULT `''` |
| `impact` | `TEXT` | NOT NULL DEFAULT `''` |
| `timeline` | `JSONB` | NOT NULL DEFAULT `'[]'` — auto-seeded array of timeline entries (see shape below); editable/removable per entry after seeding |
| `action_items` | `JSONB` | NOT NULL DEFAULT `'[]'` — array of `{ id, text, created_at }`; rendered as a repeatable list per the design doc rather than a single text blob |
| `generated_at` | `TIMESTAMPTZ` | NOT NULL — when the draft was auto-generated (set once, at incident resolution) |
| `created_at` | `TIMESTAMPTZ` | NOT NULL, default `now()` |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL, default `now()`, bumped on every autosave |
| `summary_updated_by` / `root_cause_updated_by` / `impact_updated_by` | `UUID`, nullable, FK → users | supports the design's low-cost "last edited by X, time" footer per authored section without full edit-history tracking |
| `summary_updated_at` / `root_cause_updated_at` / `impact_updated_at` | `TIMESTAMPTZ`, nullable | companion timestamps for the above |

**`timeline` JSONB entry shape** (array elements):
```json
{
  "id": "uuid",
  "source": "status_transition" | "responder_action" | "manual_update" | "team_note",
  "timestamp": "ISO-8601",
  "label": "Investigating → Identified",
  "actor": { "id": "uuid", "name": "..." } | null,
  "seeded": true,
  "edited": false
}
```
- `seeded: true` entries originate from the auto-generation pass; `seeded: false` entries are notes the team added afterward ("Add note" affordance). `edited: true` marks a seeded entry the team has modified in place, so the UI can distinguish raw-captured vs. team-annotated content if needed.

**Constraints:**
- `FOREIGN KEY (incident_id) REFERENCES incidents(id) ON DELETE CASCADE`.
- `UNIQUE (incident_id)` — hard guarantee of PM-03/PM-04 (one document per incident, no duplicates).
- No columns or tables for approval state, reviewer, publish flag, or status-page linkage — intentionally absent per PM-18/19/20 (no customizable structure, no approval workflow, no publishing).
- Fixed five logical sections (`summary`, `root_cause`, `impact`, `timeline`, `action_items`) are modeled as fixed columns, not a dynamic `sections` JSONB keyed by name — this structurally prevents adding/renaming/reordering sections (PM-17/18), since there is no generic "section" entity to manipulate.

**Indexes:**
- `idx_postmortems_incident_id` — already covered by the `UNIQUE` constraint's implicit index; primary lookup path.
- `idx_postmortems_org_id` — tenant-scoped admin queries.

## 3. Backend Implementation (FastAPI)

### Endpoints

- **`GET /api/incidents/{incident_id}/postmortem`**
  - Business logic:
    1. Load incident, verify `incident.org_id == current_user.org_id` (403/404 otherwise, tenant isolation).
    2. If `incident.status != "resolved"`: return `404 Not Found` (or a typed `{ available: false, status: incident.status }` body) — the postmortem does not exist as a resource before resolution (PM-01, PM-02). No role, including Org Admin, bypasses this (PM-02 applies "for every role").
    3. If resolved and no `postmortems` row exists yet: this should not normally happen (see auto-create on resolution below), but as a safety net, lazily generate the draft here if missing, rather than 404ing a resolved incident.
    4. Return the full postmortem object including `timeline`, `action_items`, and per-section `updated_by/updated_at` metadata.
  - Auth: any authenticated org member (Org Admin, Responder, Viewer) — read access for all three roles (PM-23).

- **Draft auto-generation (triggered by incident resolution, not a standalone user-facing endpoint)**
  - Hook: when the incident-lifecycle module transitions an incident's status to `resolved` (e.g., via an internal event/callback or a direct call from the incident status-update handler into a `postmortem_service.generate_draft(incident_id)` function), this module:
    1. Checks no `postmortems` row exists for `incident_id` (idempotency — guards PM-03 even if resolution fires twice).
    2. Reads the incident's timeline records (owned by incident-timeline-communication module: status-change events, responder actions, manually posted updates, each timestamped and attributed) plus the incident's responder/participant list (including who is Incident Commander).
    3. Builds the `timeline` JSONB array: one entry per status transition (`Investigating → Identified`, etc., with timestamps) plus key responder-action/manual-update entries, each marked `seeded: true`.
    4. Builds an implicit "responders involved" set (surfaced within the Timeline entries' `actor` fields and optionally summarized) from the incident's responder/commander assignments and the distinct set of users who posted timeline updates (PM-08).
    5. Inserts the `postmortems` row with `summary='' `, `root_cause=''`, `impact=''`, `action_items=[]`, `generated_at=now()` — explicitly leaving the four authored sections empty (PM-16).
  - This generation path is internal/synchronous-on-resolution (or a fast background task immediately following resolution) — there is no separate `POST /postmortem/generate` endpoint exposed to clients, since the design explicitly has no user-triggered "Generate" action (reinforces PM-03's "not exposed as a user action").

- **`PATCH /api/incidents/{incident_id}/postmortem`**
  - Request: partial `{ summary?, root_cause?, impact?, timeline?, action_items? }`.
  - Business logic:
    1. Incident/org scoping check as above; `404` if incident not resolved or postmortem row missing.
    2. Permission check: Org Admin → any incident's postmortem; Responder → any resolved incident's postmortem (spec does not restrict to incidents the Responder was part of, per the design doc's explicit note); Viewer → `403` (PM-23/24).
    3. Apply only the provided fields (partial update, supports autosave-per-section semantics from the frontend rather than whole-document saves).
    4. For `summary`/`root_cause`/`impact`, stamp the corresponding `*_updated_by`/`*_updated_at` with the current user/time.
    5. For `timeline`/`action_items`, replace or patch the JSONB array as provided (field-level validation: each timeline entry must retain its `id`; each action item must have non-empty `text`).
    6. Update `updated_at`.
  - Response: `200` with the updated postmortem object.
  - No endpoint or field exists for "approve", "submit for review", or "publish to status page" (PM-19, PM-20) — deliberately not implemented.

### Error cases (from test cases)

| Case | Handling |
|---|---|
| Postmortem requested before incident resolved (PM-02) | `404`/`{available:false}` for every role, no exception for Org Admin |
| Duplicate generation attempt (PM-03) | Idempotent generation guarded by `UNIQUE(incident_id)` + existence check — insert is a no-op / returns existing row if one already exists |
| Viewer attempts PATCH (PM-23/24) | `403 Forbidden`, enforced server-side regardless of UI, including direct API calls bypassing the form |
| Attempt to add/rename/remove/reorder a section (PM-18) | No endpoint or field accepts arbitrary section definitions; schema has fixed columns, so this is structurally impossible, not just rejected |
| Attempt to "approve" or "publish" (PM-19/20) | No such route exists; any such request is a plain `404` |
| Cross-org access (tenancy) | `403`/`404`, consistent with other modules' isolation pattern |

### Real-time considerations

- Per the design doc, live collaborative editing is explicitly out of scope; the only WebSocket touchpoint is a lightweight notification: if the incident's timeline receives a late update after the postmortem draft was generated (e.g., a manual note posted just before resolution), broadcast a `postmortem.timeline_stale` event on the incident's existing WebSocket channel so an open postmortem view can show a "New timeline activity available — refresh seed data" affordance, rather than silently diverging from the source timeline. This is a notify-only signal, not an auto-merge.

## 4. Frontend Implementation (React + TypeScript + Tailwind + shadcn/ui)

### Components

- **`IncidentPostmortemTab`** (`src/features/postmortem/IncidentPostmortemTab.tsx`) — mounted in the incident detail page's tab set (`#panel-postmortem` in `designs/screens/incident-detail.html`), conditionally rendering:
  - **Unavailable state**: `EmptyState` (muted document icon, "Postmortem not yet available", body referencing the incident's current status) whenever `incident.status !== 'resolved'`, for every role (PM-02).
  - **Generating state**: brief `Spinner` + "Generating postmortem draft…" immediately after a resolution transition, while the backend generation call completes.
  - **Document view**: the five fixed sections in order — Summary, Root Cause, Impact, Timeline, Follow-up Action Items — each as a `PostmortemSection` block.
- **`PostmortemSection`** — heading + optional "Auto-seeded" `Badge` (Timeline only) + body:
  - Summary/Root Cause/Impact: `Textarea` (editable for Org Admin/Responder) or read-only styled text (Viewer), with empty-state placeholder text ("No summary written yet — add one") styled as dashed-border pending state per the design doc, and a small "last edited by X, time" footer sourced from `*_updated_by/_updated_at`.
  - Follow-up Action Items: repeatable list of `Input` rows + "Add action item" `Button` (maps to `action_items` JSONB array), not a single textarea.
  - Timeline: read-styled list of seeded entries (status transitions with timestamps, responder/commander attributions), each individually editable/removable inline, plus an "Add note" control that appends a `seeded:false` entry for narrative context.
- No "Submit for approval" / "Publish" button exists anywhere in this tab (PM-19/20) — the only controls are inline edit affordances and an autosave indicator ("Saved"/"Saving…") near the top of the document, not a page-level Save button.
- A sticky section-jump sidebar (anchor links to each section) on wide viewports for navigating the single scrollable document, per the design doc.

### State management

- React Query (`['postmortem', incidentId]`) for the GET; `useMutation` per section with debounced autosave (on-type debounce or on-blur) calling `PATCH /api/incidents/{id}/postmortem` with just the changed field(s) — avoids whole-document overwrite races between teammates editing different sections concurrently.
- Each section manages its own local "dirty"/"saving"/"saved"/"error" state so one section's save failure (inline `Alert`, unsaved text preserved client-side) doesn't block others, matching the design doc's per-section save/error model.
- WebSocket listener for `postmortem.timeline_stale` toggles a dismissible "New timeline activity available — refresh seed data" banner on the Timeline section only.

### API integration points

- `GET /api/incidents/{id}/postmortem` on tab mount (and re-fetched on incident status change to `resolved` if the tab was open during the transition).
- `PATCH /api/incidents/{id}/postmortem` per-section on edit/autosave, and for action-item add/remove/edit and timeline entry edit/remove/add-note.
- Role/permission state (Org Admin / Responder / Viewer) read from the existing auth/session context to toggle editable vs. read-only rendering, with the same "hide the control, don't just disable it" convention used elsewhere, backed by server-side 403 enforcement as defense in depth (PM-24).

### Forms

- No modal-based creation form exists for postmortems (there is nothing to "create" from the user's perspective — the document simply appears on resolution); all interaction is in-place editing of an already-existing document.
- Action item rows: simple `Input` + inline delete icon per row, "Add action item" appends a new empty row.
- Timeline entries: inline-editable text per seeded line (to annotate/correct auto-captured wording), with a remove affordance per entry and a separate "Add note" button for freeform additions.

## 5. Key Edge Cases / Test Scenarios

- Postmortem view must show the unavailable state for `Investigating`/`Identified`/`Monitoring` incidents for every role, including Org Admin — there is no early-preview capability (PM-02).
- Immediately on resolution, the Timeline section is pre-populated; Summary/Root Cause/Impact/Follow-up render as empty/pending placeholders, never auto-filled with placeholder or boilerplate text (PM-16).
- Exactly one postmortem per incident: enforced by `UNIQUE(incident_id)` at the DB layer so even a retried/duplicate generation trigger cannot create a second row (PM-03); each incident's postmortem is fully independent of any other incident's (PM-04).
- Draft content must trace back to the authoritative timeline already captured in real time during the incident — no manual reconstruction or re-entry step for timestamps/transitions/responders (PM-05–PM-10).
- The five sections and their order are fixed in the schema and the UI layout; no customization surface (add/rename/remove/reorder) exists anywhere, including in org settings (PM-17, PM-18).
- No "approve"/"submit for approval" or "publish to status page" action exists on this screen or in the API (PM-19, PM-20) — verify absence, not just that it's disabled.
- Viewer can read every section (including the auto-seeded Timeline) but every write path — UI control and direct API call alike — is blocked (PM-23, PM-24).
- Responder's postmortem-write permission is not restricted to incidents they personally responded to (unlike Task Tracking's Responder restriction) — confirm this asymmetry is intentional per spec Section 7/3 and test accordingly (PM-22).

## 6. Dependencies on Other Modules

- **incidents / incident-lifecycle:** requires `incidents.status` reaching a well-defined `resolved` state as the trigger for draft generation, and a hook/event point in the status-transition logic where this module's `generate_draft(incident_id)` can be invoked synchronously or near-synchronously. Assumes incident-lifecycle exposes the incident's Incident Commander and responder/participant assignments needed to populate "responders involved."
- **incident-timeline-communication:** the auto-generation reads that module's timeline records (status-change events, responder actions, manually posted updates — each timestamped and attributed) as its sole data source for seeding the `timeline` JSONB; also reuses its per-incident WebSocket channel for the optional `postmortem.timeline_stale` notification rather than introducing a separate real-time channel.
- **tenancy-model:** `org_id` scoping and isolation pattern inherited directly; `postmortems.org_id` denormalized from the parent incident like other tenant-owned tables.
- **roles-permissions / authentication:** assumes the JWT-authenticated request carries org role; permission matrix (Org Admin: all incidents' postmortems; Responder: any resolved incident's postmortem; Viewer: read-only) is enforced using the shared role-check utilities defined by that module, not reimplemented here.
