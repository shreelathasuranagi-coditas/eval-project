# Postmortem / Documentation — Design

## Purpose & Scope

Once an incident reaches Resolved, IncidentIQ makes available exactly one structured postmortem document per incident, with its Timeline section auto-seeded from the incident's recorded events (key timestamps, status transitions, responders involved) and four author-written sections — Summary, Root Cause, Impact, and Follow-up Action Items — that the team fills in afterward. The design goal is to make "starting" a postmortem feel effortless (the system has already done the data-gathering) while keeping the authored sections clearly distinct from the auto-seeded content, with no customization of the fixed five-section structure and no approval workflow — this is a lightweight drafting/editing surface, not a document-review pipeline.

## Key Screens/Views

1. **Postmortem tab — unavailable state** — shown while the incident is not yet Resolved.
2. **Postmortem Document (draft/edit view)** — the main structured editor, available once Resolved.
3. **Postmortem Document (read-only view)** — what Viewers (and anyone after it's considered "done," though there's no formal lock in scope) see.

## Screen Details

### 1. Postmortem Tab — Unavailable State

**Layout:** A tab on the incident detail page (alongside Overview, Timeline, Tasks), present for every incident but gated by status.

**Components:** `EmptyState` with a muted document icon, heading "Postmortem not yet available," body text "The postmortem becomes available once this incident is Resolved," and (for Responders/Admins) a secondary hint pointing at the current status with a link back to the Overview tab's status stepper.

**States:**
- Investigating/Identified/Monitoring: always shows this unavailable state, for every role — there is no early-draft or preview capability before Resolved (PM-02).
- Resolved (transition just happened): tab automatically becomes interactive; if the draft generation takes any processing time, show a brief loading/`Spinner` state with "Generating postmortem draft…" rather than a jarring empty tab.

### 2. Postmortem Document (Draft/Edit View)

**Layout:** A single scrollable document-style page (not a multi-step wizard) with five clearly labeled sections in fixed order: Summary, Root Cause, Impact, Timeline, Follow-up Action Items for Prevention. A sticky section-jump sidebar/`Tabs`-as-anchor-links on wide viewports helps navigate a potentially long document. Each section header includes a small state indicator distinguishing "Auto-generated" (Timeline) from "Needs input" (the other four, when empty).

**Components:**
- Section `Card`/block per section, each with a heading, an optional "Auto-seeded" `Badge` (Timeline only), and an editable rich-text or structured `Textarea` body.
- **Summary / Root Cause / Impact / Follow-up Action Items:** free-text `Textarea` (or a lightweight rich-text editor) per section; Follow-up Action Items may render as a simple repeatable list (`Input` rows with an "Add action item" Button) rather than a single blob, since these are discrete action items analogous to tasks — reasonable UX enhancement even though the spec describes it as a text section.
- **Timeline section:** renders as a read-styled list seeded directly from the incident's timeline module (status transitions with timestamps, key responder actions, commander/responders involved) with each seeded line individually editable/removable, plus an "Add note" affordance for the team to insert narrative context the raw event log didn't capture.
- Autosave indicator ("Saved" / "Saving…" checkmark or small text near the top) rather than a single "Save" button for the whole document, since this is meant to be edited collaboratively and incrementally.
- No "Submit for approval" or "Publish" actions anywhere on this screen — explicitly absent per scope (PM-19/20); the only actions are edit-in-place and autosave.

**States:**
- Freshly generated (PM-16): Timeline section populated, the other four sections render in an explicit empty/"pending" visual state (e.g., dashed-border placeholder text "No summary written yet — add one") rather than blank space, so it's clear these are intentionally awaiting authorship, not broken.
- Saving: small inline spinner/checkmark near the edited section; no full-page blocking.
- Save error: inline `Alert` within the specific section ("Couldn't save — retrying…" or "Couldn't save, check connection") with the user's unsaved text preserved client-side so nothing is lost.
- Permission-restricted (Viewer): same document layout, but every section renders as plain read text with no editable `Textarea`/inputs anywhere — visually identical content, zero interactive affordances (PM-23).
- Fixed-structure enforcement (PM-17/18): no "Add section," rename, or reorder controls exist anywhere on the page — the five sections and their order are hard-coded in the layout, not configurable.

### 3. Postmortem Document (Read-Only View)

Functionally the same screen as above with edit affordances stripped, used for Viewers and for anyone simply wanting to read a completed postmortem without accidentally triggering autosave/edit mode. No separate route — same page, permission-gated rendering mode.

## Role-Based UI Differences

- **Org Admin:** Can view and edit all sections of any incident's postmortem across the org, including incidents they weren't personally part of (PM-21).
- **Responder:** Can view and edit all sections of postmortems for incidents that are Resolved (PM-22) — the spec does not restrict this to only incidents the Responder was part of, consistent with "write postmortems" being a general Responder permission.
- **Viewer:** Read-only for every section, including the auto-seeded Timeline — can read but never submit edits, enforced both by hiding editable controls and by rejecting any direct write attempt server-side (PM-23/24).

## Key User Flows

**Postmortem becomes available:**
1. Incident transitions to Resolved (via the Incident Lifecycle module's status Stepper).
2. The Postmortem tab, previously showing the "unavailable" EmptyState, automatically unlocks.
3. On first open, the Timeline section is already populated from the incident's recorded events; Summary/Root Cause/Impact/Follow-up show their empty/pending placeholders.

**Writing the narrative sections:**
1. A Responder or Org Admin opens the postmortem and clicks into the Summary section's placeholder text.
2. Types a human-written overview; content autosaves as they type (debounced) or on blur.
3. Repeats for Root Cause and Impact.
4. Adds one or more Follow-up Action Items in the dedicated list-style section.

**Refining the auto-seeded timeline:**
1. Team reviews the auto-populated Timeline section (status transitions, timestamps, responders).
2. Edits/annotates individual seeded entries for clarity, or adds narrative notes between them, without needing to re-enter data the system already captured.

## Edge Cases / States

- Attempting to view a postmortem before Resolved (PM-02): always shows the unavailable EmptyState for every role, including Org Admin — there is no "preview early draft" capability.
- Attempting to generate a second postmortem for an already-resolved incident (PM-03): not exposed as a user action at all — there's no "Generate" or "New postmortem" button; the single document simply exists once the incident is Resolved, so duplication isn't something the UI could trigger.
- Viewing postmortems across multiple resolved incidents (PM-04): each incident's Postmortem tab is scoped strictly to that incident — no cross-incident postmortem list exists, consistent with the module having no index/browse view of its own (it's always entered via a specific incident).
- Attempting to customize structure (add/remove/rename/reorder sections, PM-18): no such controls exist anywhere, including in Org Settings — the fixed five-section layout is not configurable UI, not merely permission-gated.
- Looking for an approval or publish-to-status-page action (PM-19/20): absent by design; the document's only lifecycle states are "has empty sections" vs. "has content," with no formal "finalized" status to avoid implying a workflow that doesn't exist.
- Viewer attempting a direct write (PM-24): any bypass attempt is rejected server-side; the UI's job is simply to never present the affordance, keeping this a defense-in-depth backend concern rather than a visual design concern.

## Real-Time/WebSocket Considerations

The spec does not call out live collaborative editing as a requirement, so this is a secondary design consideration, not a core one. Still, because postmortems are drafted by a team (not a single author) shortly after a shared incident, the design should:
- At minimum, use the same real-time channel that powers the Timeline module to notify an open postmortem view if the underlying incident's timeline changes (e.g., a late-arriving manual update posted just before resolution) — the Timeline section should offer a lightweight "New timeline activity available — refresh seed data" affordance rather than silently going stale, since it draws from the same source of truth.
- For the authored sections (Summary/Root Cause/Impact/Follow-up), a simple "last edited by [name], [time]" footer per section is a reasonable low-cost addition to reduce accidental overwrite conflicts between teammates editing concurrently, without requiring full operational-transform-style live co-editing (which is not in scope).
