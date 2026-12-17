# Task Tracking — Design

## Purpose & Scope

Task Tracking gives responders a lightweight, per-incident action-item list — title, assignee (an org member), a three-state status (To Do / In Progress / Done), and an optional due time — deliberately not a general project-management board. The design should feel like a quick, low-ceremony checklist embedded in the incident's workflow, not a separate heavyweight tool: fast to add a task mid-incident, fast to scan who owns what, and visually consistent with the incident's severity/urgency context. There is intentionally no cross-incident view, so every screen here lives inside a single incident's context.

## Key Screens/Views

1. **Incident Tasks tab** — the task list for a single incident, embedded in the incident detail page.
2. **Add/Edit Task** — inline row-editor or small modal for creating/editing a task.
3. **Task row states** — the compact per-task display used in the list (covered as part of the Tasks tab, not a separate page).

## Screen Details

### 1. Incident Tasks Tab

**Layout:** A tab on the incident detail page (alongside Overview, Timeline, Postmortem). Header row with an "Add task" `Button` top-right and a lightweight status filter (`Tabs`: All / To Do / In Progress / Done, with counts). Below, a flat `Table` or stacked-card list — no grouping/swimlanes, consistent with the "no Kanban board" scope decision.

**Components:**
- `Table` columns (or card fields): Status (`Select`/`Badge` showing To Do = gray, In Progress = blue, Done = green, directly editable inline for Responders/Admins), Title/description (text, click to expand/edit), Assignee (`Avatar` + name, click to reassign via a member `Combobox`), Due time (formatted relative/absolute date-time, with an overdue indicator if past due and status isn't Done), row overflow `Menu` (edit/delete, if delete is supported).
- Inline status change: clicking the status Badge opens a small `Select` with exactly the three valid values — no free-text status entry possible, ruling out invalid values structurally (TASK-21).
- Overdue due-time rendered in a warning color (e.g., amber/red text) next to the date when the due time has passed and status ≠ Done — a lightweight, non-blocking visual cue since there's no automated escalation.

**States:**
- Empty (no tasks yet): `EmptyState` "No tasks yet — add the first resolution step" with the "Add task" action surfaced prominently in the empty state itself, not just the header.
- Loading: skeleton rows.
- Filtered-empty (e.g., "Done" filter selected, no completed tasks): distinct lighter-weight "No tasks in this status yet" message, with a "Clear filter" link, distinguishing it from the true-empty state above.
- Permission-restricted (Viewer): entire list renders read-only — status shown as a static Badge (no Select), assignee shown as plain text/avatar (no reassignment control), no "Add task" button anywhere on the tab (TASK-27–29).
- Error: `Alert` "Couldn't load tasks" with retry, in place of the table.

### 2. Add/Edit Task

**Layout:** A `Dialog` (preferred for the required-fields form) or an inline expanding row at the top of the list for "quick add." Fields: Title/description (`Textarea` or `Input`), Assignee (`Combobox` searchable, scoped to the incident's org members only), Status (`Select`, defaults to "To Do" on creation), Due time (optional `DateTimePicker`).

**Components:** `Dialog`, `Input`/`Textarea`, `Combobox` (assignee), `Select` (status), `DateTimePicker` (optional, with a visible "No due time" default/clear option), primary `Button` "Add task"/"Save," secondary "Cancel."

**States:**
- Validation: Title and Assignee required — inline errors under each if left blank on submit (TASK-10, 11); Status always has a valid default so it can't be blank; Due time has no validation beyond being a valid date (optional field, TASK-14).
- Assignee picker only lists members of the incident's own organization — a user from another org is structurally unselectable (TASK-12), not merely blocked after selection.
- Submitting: Button spinner, fields disabled.
- Success: `Dialog` closes, new/edited row appears in the list (and pushed live to other viewers, see Real-Time section).
- Error: `Alert` within the Dialog (e.g., "Couldn't save task — try again"), form state preserved.

## Role-Based UI Differences

- **Org Admin:** Can add/edit/reassign/change status of tasks on any incident in the org, including ones they're not personally part of (TASK-24).
- **Responder:** Can add/edit/reassign/change status of tasks on incidents they are part of (TASK-25). If a Responder is not part of a given incident, the product should still decide whether to show the Tasks tab read-only or fully hidden for that incident — per spec (TASK-26), their write actions on incidents they're not part of are rejected, so the safer design is to show the tab but render controls disabled/hidden for incidents the Responder hasn't joined, with a short note like "Join this incident to manage tasks."
- **Viewer:** Full read-only access to the task list (all fields visible: title, assignee, status, due time) with zero write controls anywhere (TASK-29).

## Key User Flows

**Adding a task mid-incident:**
1. Responder/Admin on the incident's Tasks tab clicks "Add task."
2. Enters title, selects an assignee from the org member list, optionally sets a due time (status defaults to To Do).
3. Submits; task appears in the list immediately, pushed live to every other client viewing this incident's Tasks tab.

**Updating task status as work progresses:**
1. Assignee (or any Responder/Admin on the incident) clicks the status Badge on their task.
2. Selects a new status directly from the three options (no requirement to pass through "In Progress" first — a direct To Do → Done move is valid per TASK-22).
3. Status updates inline, visible to all viewers in real time.

**Reassigning a task:**
1. Click the assignee avatar/name on a task row.
2. Search/select a different org member from the Combobox.
3. Assignment updates; the new assignee sees the task appear under their name wherever a "my tasks" view might later surface it (not in current scope, but the data model supports it).

## Edge Cases / States

- Task creation missing Title or Assignee (TASK-10/11): inline field errors, submit blocked.
- Assignee outside the incident's org (TASK-12): impossible to select via the scoped Combobox — not an error state the user ever encounters, since the picker itself is pre-filtered.
- Invalid status value attempted (TASK-21): impossible via the UI's closed `Select` — only To Do/In Progress/Done ever appear as options, with no "Blocked"/"Cancelled" or custom entries.
- Direct status jump skipping "In Progress" (TASK-22): explicitly allowed per spec — the status `Select` must not impose any ordering/workflow restriction the way the incident-level status Stepper does; all three options are always clickable regardless of current value.
- Task accessed without incident context (TASK-23): there is no task detail URL independent of its parent incident — tasks only ever render inside the Tasks tab of their incident, reinforcing that they have no life outside it.
- Cross-incident task leakage (TASK-03) and no global task board (TASK-04): the design must resist adding a "My Tasks" or "All Tasks" cross-incident view, since it's explicitly out of scope — task search/browsing stays confined to each incident's own tab.
- Overdue task with no automated escalation (TASK-30): the only treatment is the passive overdue color cue described above — no notification, badge-count alert, or auto-reassignment should be implied by the design.
- Viewer attempting create/update via any path (TASK-27/28): no write controls are rendered, consistent with the hide-don't-disable pattern established in the Roles & Permissions design.

## Real-Time/WebSocket Considerations

- New tasks, status changes, and reassignments on an incident's task list should push live to all clients currently viewing that incident's Tasks tab, consistent with the real-time model used for the Timeline module — a responder updating a task's status should see it reflected on a teammate's screen without either side refreshing.
- A live status change on a task currently being edited by another user (e.g., one person reassigning while another changes status) is a minor conflict surface — recommend optimistic local updates with a last-write-wins reconciliation reflected via the next push, rather than blocking the editor with a conflict dialog, since tasks are simple single-field edits and the cost of a rare overwrite is low relative to the UX cost of conflict resolution UI during a live incident.
- Task list pushes should be scoped to the specific incident's channel (not org-wide), matching the Timeline module's per-incident subscription model, and should be torn down when navigating away from the incident or switching organizations.
