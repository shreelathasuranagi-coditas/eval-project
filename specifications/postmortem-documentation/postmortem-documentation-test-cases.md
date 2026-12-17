# Postmortem / Documentation — Test Cases

Derived from `postmortem-documentation-spec.md` (Section 7 of the IncidentIQ requirements, read with Sections 3, 4.2, and 5).

## Availability / Trigger

| ID | Title | Preconditions | Steps | Expected Result | Priority |
|---|---|---|---|---|---|
| PM-01 | Postmortem becomes available when incident is Resolved | Incident exists in status `Monitoring` | 1. Transition incident to `Resolved` status<br>2. Navigate to the incident's postmortem view | A structured postmortem document is available for the incident immediately upon reaching `Resolved` status | High |
| PM-02 | Postmortem document is not available before resolution | Incident exists in status `Investigating`, `Identified`, or `Monitoring` | 1. Navigate to the incident's postmortem view while incident is not yet `Resolved` | System does not present a structured postmortem document; postmortem is unavailable until resolution | High |
| PM-03 | Exactly one postmortem document per incident | Incident is `Resolved` and postmortem document exists | 1. Attempt to create/generate a second postmortem document for the same incident | System allows only one postmortem document per incident (no duplicate document is created) | Medium |
| PM-04 | Each incident has its own independent postmortem | Two separate incidents, both `Resolved` | 1. Open postmortem for Incident A<br>2. Open postmortem for Incident B | Each incident shows its own distinct postmortem document scoped only to that incident | Medium |

## Auto-Generated Draft

| ID | Title | Preconditions | Steps | Expected Result | Priority |
|---|---|---|---|---|---|
| PM-05 | Draft auto-generates on resolution from timeline | Incident has a recorded timeline with timestamps, status transitions, and responder activity | 1. Transition incident to `Resolved` | A draft postmortem is automatically generated, sourced from the incident's recorded timeline, with no manual data entry required | High |
| PM-06 | Draft includes key timestamps | Incident timeline contains key timestamped events | 1. Resolve the incident<br>2. Inspect the auto-generated draft | Draft includes the key timestamps pulled from the timeline | High |
| PM-07 | Draft includes full status transition sequence | Incident passed through Investigating → Identified → Monitoring → Resolved | 1. Resolve the incident<br>2. Inspect the auto-generated draft's timeline content | Draft includes the sequence of status changes (Investigating → Identified → Monitoring → Resolved) as recorded in the timeline | High |
| PM-08 | Draft includes responders involved | Incident had an Incident Commander and one or more responders assigned/active, with timeline updates posted | 1. Resolve the incident<br>2. Inspect the auto-generated draft | Draft lists the responders involved, including the Incident Commander, based on assignment/activity and timeline posts | High |
| PM-09 | Draft reflects timeline captured in real time (no reconstruction) | Incident timeline was populated via WebSocket-pushed updates during the incident | 1. Resolve the incident<br>2. Compare generated draft content to the incident's timeline record | Draft content matches the authoritative, already-captured timeline; no manual reconstruction of history is required | Medium |
| PM-10 | Team does not need to manually re-enter captured data | Incident resolved with a draft generated | 1. Open the newly generated draft | Key timestamps, status transitions, and responders are pre-populated; team is not required to re-enter this data manually | Medium |

## Editable Sections

| ID | Title | Preconditions | Steps | Expected Result | Priority |
|---|---|---|---|---|---|
| PM-11 | Summary section is editable | Postmortem draft exists, user has write permission | 1. Open postmortem<br>2. Edit the Summary section with a human-written overview<br>3. Save | Summary section content is updated and persisted | High |
| PM-12 | Root cause section is editable | Postmortem draft exists, user has write permission | 1. Open postmortem<br>2. Edit the Root cause section<br>3. Save | Root cause section content is updated and persisted | High |
| PM-13 | Impact section is editable | Postmortem draft exists, user has write permission | 1. Open postmortem<br>2. Edit the Impact section<br>3. Save | Impact section content is updated and persisted | High |
| PM-14 | Timeline section is seeded and editable | Postmortem draft generated with auto-seeded timeline content | 1. Open postmortem<br>2. Verify Timeline section is pre-populated from the auto-generated draft<br>3. Edit/add to the Timeline section<br>4. Save | Timeline section starts seeded with key timestamps/status transitions/responders and can be edited by the team; edits persist | High |
| PM-15 | Follow-up action items for prevention section is editable | Postmortem draft exists, user has write permission | 1. Open postmortem<br>2. Add follow-up action items for prevention<br>3. Save | Follow-up action items section content is updated and persisted | High |
| PM-16 | Summary, Root Cause, Impact, Follow-up are not auto-populated | Postmortem draft just generated, before any manual edits | 1. Resolve incident<br>2. Inspect newly generated draft | Summary, Root cause, Impact, and Follow-up action items sections are empty/author-pending (only Timeline is auto-seeded) | Medium |
| PM-17 | Postmortem document has exactly five fixed sections | Postmortem draft generated | 1. Open the postmortem document | Document contains exactly these sections: Summary, Root cause, Impact, Timeline, Follow-up action items for prevention — no others | Medium |
| PM-18 (Negative) | Postmortem section structure cannot be customized per organization | Org Admin logged in, postmortem document open | 1. Attempt to add a new custom section, rename, remove, or reorder the fixed sections at an org level | System does not allow customization of the postmortem's section structure; the fixed structure (Summary, Root cause, Impact, Timeline, Follow-up action items) remains unchanged | Medium |
| PM-19 (Negative) | No approval workflow for postmortems | Postmortem drafted/edited | 1. Look for an "approve" / "submit for approval" action on the postmortem | No approval chain or approval workflow exists for postmortems; only drafting/editing is supported | Low |
| PM-20 (Negative) | No publishing to a public status page | Postmortem exists and has been edited | 1. Look for a "publish to status page" action on the postmortem | No capability to publish the postmortem to a public status page is present | Low |

## Role Permissions

| ID | Title | Preconditions | Steps | Expected Result | Priority |
|---|---|---|---|---|---|
| PM-21 | Org Admin has full control over postmortems | Logged in as Org Admin; incident resolved with postmortem | 1. Open any incident's postmortem, including incidents the admin was not directly responding to<br>2. Edit all sections | Org Admin can view and edit all sections of any incident's postmortem in the org | High |
| PM-22 | Responder can write postmortems | Logged in as Responder on an incident that is `Resolved` | 1. Open the incident's postmortem<br>2. Edit Summary, Root cause, Impact, Timeline, Follow-up sections<br>3. Save | Responder successfully writes/edits the postmortem sections | High |
| PM-23 | Viewer has read-only access to postmortems | Logged in as Viewer; incident resolved with postmortem | 1. Open the incident's postmortem<br>2. Attempt to edit any section (Summary, Root cause, Impact, Timeline, Follow-up) | Viewer can read the postmortem content but all write/edit actions are blocked/disabled | High |
| PM-24 (Negative) | Viewer cannot create or alter postmortem content via direct action | Logged in as Viewer | 1. Attempt to directly submit a change to a postmortem section (e.g., via API or UI form bypass) | Request is rejected/denied due to insufficient (read-only) permissions | High |
