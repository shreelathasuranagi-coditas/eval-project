# Incident Lifecycle — Design

## Purpose & Scope

This module is the operational core of IncidentIQ: classifying incidents on a fixed SEV1–SEV4 scale, moving them through a fixed Investigating → Identified → Monitoring → Resolved sequence, creating them (manually or via the generic inbound API), and manually staffing them with an Incident Commander and responders from the org's member list. The design priority is speed and clarity under pressure — a responder declaring or updating an incident is often doing so while something is actively broken, so the "Declare Incident" action and the status/severity controls must be fast, unambiguous, and resistant to mistakes (e.g., accidental status skips).

## Key Screens/Views

1. **Incident List (Dashboard)** — the org's live roster of incidents, filterable by status/severity.
2. **Declare Incident** — modal/form to create a new incident.
3. **Incident Detail — Overview panel** — header area of the incident page showing status, severity, affected component, and commander/responder assignment (timeline/tasks/postmortem live alongside this in their own tabs, covered in their own design docs).
4. **Responder/Commander Assignment** — picker for adding org members to an incident.

## Screen Details

### 1. Incident List (Dashboard)

**Layout:** Primary landing page after selecting an org. Page header with org name, a prominent "Declare Incident" primary `Button` top-right, filter bar below (Status `Select`/`Tabs`, Severity multi-select `Combobox`), and a `Table` or card-grid list of incidents below.

**Components:**
- `Table` columns: Severity `Badge` (color-coded: SEV1 red, SEV2 orange, SEV3 yellow, SEV4 gray/blue), Title (link), Status `Badge` (Investigating = amber, Identified = blue, Monitoring = teal, Resolved = green/gray), Affected component `Badge`/text, Incident Commander avatar, Age/duration (live-updating relative time, e.g. "12m ago"), overflow menu.
- `Tabs` or `Select` for quick status filter ("Active" default = non-Resolved, vs "All," vs "Resolved").
- Sort toggle (newest first by default; most-severe-first as an option).
- `EmptyState`: "No active incidents — your systems are healthy" with a subtle positive illustration when the Active filter yields zero rows; distinct from "No incidents match filters" when a filter combination yields zero rows (the latter should offer a "Clear filters" action).
- Loading: skeleton rows matching the table shape.
- Error: `Alert` banner "Couldn't load incidents — retry" with a retry Button, in place of the table.

### 2. Declare Incident

**Layout:** `Dialog`/modal (not a full page navigation, to keep declaration fast) triggered from the dashboard's primary Button. Form fields top-to-bottom: Title (`Input`), Severity (`Select`, SEV1–SEV4 with color-coded badge previews in the dropdown options so the severity's weight is visually obvious while choosing), Affected service/component (`Input`, possibly a `Combobox` seeded with previously-used component names for consistency), Description (`Textarea`).

**Components:**
- `Dialog` with header "Declare Incident"
- `Input`/`Select`/`Textarea` form fields, each with required-field asterisk and inline validation
- Primary `Button` "Declare Incident" (destructive-adjacent emphasis color, e.g. a strong red/orange tone, since this is a significant, attention-worthy action), secondary `Button` "Cancel"
- Field-level inline errors for each of the four required fields

**States:**
- Validation errors: all four fields required (Title, Severity, Affected component, Description) — submit blocked with inline messages under each empty field (INC-18–21), not a single top-level alert, so the user can fix in place quickly.
- Submitting: Button spinner + disabled form.
- Success: `Dialog` closes, `Toast` confirms "Incident declared," client navigates straight to the new incident's detail page (status Investigating, no commander/responders yet).
- Permission-restricted: Viewers never see the "Declare Incident" button at all (hidden, not disabled) — per INC-17/ROLE-26.

### 3. Incident Detail — Overview Panel

**Layout:** Top of the incident detail page, above the Timeline/Tasks/Postmortem tabs. Left side: Title (large, editable inline for Responders/Admins), Severity `Badge` + `Select` to change it, Status `Badge` + a stepper-style control to advance status. Right side: Incident Commander avatar+name (or "Unassigned" placeholder `Button` "Assign Commander"), Responders avatar stack with an "Add responder" `Button`.

**Components:**
- Status control rendered as a horizontal `Stepper`/segmented control showing all four statuses (Investigating → Identified → Monitoring → Resolved) with the current one highlighted — clicking a *later* step advances status; the design should visually de-emphasize (not render as clickable) any step that isn't the immediate next one, since status only moves forward one step at a time per the fixed sequence (no skip-ahead, INC-13).
- Severity `Select` with color-coded badge trigger, changeable at any time, not just at creation (INC-06).
- Avatar group (`AvatarStack`) for responders with a `+N` overflow indicator and "Add responder" trigger opening the Assignment picker.
- "Resolved" status reachable only from "Monitoring," and reaching it triggers a confirmation `AlertDialog` ("Resolve this incident? This will make the postmortem available.") since it's a terminal, consequential action.

**States:**
- Unassigned commander/responders on a fresh incident: explicit "Unassigned" placeholder, never silently blank (INC-32) — reinforces that assignment is manual and deliberate.
- Permission-restricted: Viewers see all of the above as read-only (no `Select`/`Stepper` interactivity, status/severity rendered as plain Badges, no "Add responder" button) — per ROLE-27.
- Resolved incident: status stepper becomes fully read-only/locked (no further transitions possible), severity edit may be disabled too (reasonable UX inference — a closed incident's classification is historical record), and a "View Postmortem" Button/tab becomes prominent.

### 4. Responder/Commander Assignment

**Layout:** `Popover` or small `Dialog` opened from the Overview panel, showing a searchable list of the org's members.

**Components:**
- `Command`/searchable `Combobox` listing org members (avatar, name, their org role Badge)
- Each row has an action to "Assign as Commander" or "Add as Responder" (a member can be both)
- Currently-assigned members shown checked/highlighted at the top of the list
- Only members with the **Responder** role are eligible for Incident Commander (per INC-28); the picker should visually distinguish/filter so Viewers and Org-Admins-without-Responder-capability aren't offered as IC candidates where the product chooses to enforce that strictly — if Org Admins are also eligible (since they have "manage all incidents"), both role badges can appear, filtered only to exclude Viewers.

**States:**
- Empty org (no other members yet): `EmptyState` "No other members in this organization yet — invite teammates from Organization Settings."
- Loading member list: skeleton rows in the `Command` list.

## Role-Based UI Differences

- **Org Admin:** Sees "Declare Incident," can change status/severity and assign commander/responders on *any* incident in the org, including ones they aren't personally assigned to.
- **Responder:** Sees "Declare Incident," can change status/severity and manage assignment on incidents they are part of (join/manage); can be selected as Incident Commander.
- **Viewer:** Entire Overview panel is read-only — status/severity shown as static Badges, no Stepper/Select interactivity, no "Declare Incident" button anywhere in the nav/dashboard, no "Add responder" control. Viewer can still see who the current Commander/responders are.

## Key User Flows

**Declaring an incident:**
1. Responder/Admin clicks "Declare Incident" from the dashboard.
2. Fills Title, Severity, Affected component, Description.
3. Submits → incident created in Investigating status, scoped to the user's org, unassigned.
4. Redirected to the new incident's detail page to immediately assign a commander/responders.

**Advancing incident status:**
1. On the incident detail page, a Responder/Admin clicks the next step in the status Stepper (e.g., Investigating → Identified).
2. If moving to Resolved, a confirmation dialog appears, explaining the postmortem will become available.
3. Status updates, a corresponding timeline entry is automatically created (see Timeline module), and the Stepper highlight moves forward.

**Assigning an Incident Commander:**
1. From the Overview panel, click "Assign Commander" (or the existing commander avatar to reassign).
2. Search/select a Responder-role org member from the picker.
3. Confirm; the Commander avatar updates, and a responder-action timeline entry is recorded.

**Incident created via inbound API:**
1. External tool calls `POST /api/incidents` with the generic payload.
2. Incident appears on the dashboard in Investigating status, unassigned, exactly as if declared manually — the dashboard should carry no visual distinction forcing users to know an incident's origin, though a small "via API" source indicator/tooltip is a reasonable, low-cost addition for responder context.

## Edge Cases / States

- Attempting to submit Declare Incident with any required field missing: per-field inline errors, not a blocking full-page reload (INC-18–21).
- Attempting an invalid/custom severity (INC-05): the Severity field is a closed `Select` with exactly four options — there's no free-text path that could produce an invalid value.
- Attempting to skip a status (e.g., Investigating straight to Resolved, INC-13): the Stepper UI only makes the *immediate next* status clickable; non-adjacent future steps are rendered inert/greyed to prevent the action from being attempted in the first place, with a tooltip like "Resolve after Monitoring."
- Viewer attempting to declare/update (INC-17, ROLE-27): action controls are absent entirely, not disabled-with-denial-toast, to avoid implying a feature that will fail.
- Cross-org incident visibility (INC-27): the dashboard and all incident URLs are always scoped to the active org (see Tenancy Model design); an Org B incident ID visited from Org A context resolves to the generic Not Found state.
- No on-call/escalation features anywhere (INC-33–35): the Assignment picker and dashboard must not include any scheduling, rotation, or "page this person" affordances — assignment is explicitly manual-only, and the UI should not gesture toward automation that doesn't exist.

## Real-Time/WebSocket Considerations

- The dashboard's incident list should update live via WebSocket as other users create incidents, change status/severity, or (re)assign commander/responders — new/updated rows should animate in subtly (e.g., a brief highlight flash) rather than silently reordering, so responders notice state changes without a jarring full-table re-render.
- The incident detail Overview panel (status Badge/Stepper, severity Badge, commander/responder avatars) must reflect live pushes from other connected clients immediately — e.g., if another responder advances the status while you're viewing, your Stepper should visually update without a refresh, consistent with the Timeline module's "no polling" requirement.
- Because real-time scoping follows org/incident authorization (per the Timeline & Communication spec), the dashboard only subscribes to the currently active org's incident channel, and detail pages subscribe specifically to their own incident's channel — switching orgs (Tenancy Model) or navigating away from an incident should tear down the corresponding subscription.
