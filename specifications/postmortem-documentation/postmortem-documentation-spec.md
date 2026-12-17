# Postmortem / Documentation

## Overview

The Postmortem / Documentation module produces a structured, per-incident postmortem document once an incident reaches resolution. Rather than requiring the team to write a postmortem entirely from scratch, IncidentIQ auto-generates an initial draft from the incident's own recorded timeline, which the team then edits into a final, structured document.

This specification is derived strictly from Section 7 ("Postmortem / Documentation") of the IncidentIQ requirements document, read together with the incident timeline capabilities (Section 5) that feed the auto-generated draft and the roles (Section 3) that govern who may write postmortems.

## Goals

- Provide a structured postmortem document per incident, available on resolution.
- Reduce manual effort by auto-generating a first draft from data the system already has (the incident timeline).
- Allow the team to refine the auto-generated draft into a complete, human-readable postmortem.

## Non-Goals (Out of Scope)

- No customization of the postmortem's section structure per organization (the structure is fixed, per Section 10's note that status workflows and similar structures are not customizable per org in this scope).
- No postmortem workflow beyond drafting/editing (e.g., no approval chains, no publishing to the public status page is specified for postmortems).

## 1. Availability

| Aspect | Rule |
|---|---|
| Trigger | A structured postmortem document becomes available per incident **on resolution** (i.e., once the incident reaches the `Resolved` status, per Section 4.2). |
| Scope | One postmortem document per incident. |

## 2. Auto-Generated Draft

On resolution, the document auto-generates a draft sourced from the incident's recorded timeline (as described in Section 5). The auto-generated draft includes:

| Source Data | Description |
|---|---|
| Key timestamps | Important moments in the incident's lifecycle, pulled from the timeline. |
| Status transitions | The sequence of status changes (Investigating → Identified → Monitoring → Resolved), as recorded in the timeline. |
| Responders involved | The responders (including the Incident Commander) who participated, based on who was assigned/active on the incident and who posted timeline updates. |

This draft is generated automatically — the team does not need to manually re-enter data that the system already captured during the incident.

## 3. Editable Postmortem Sections

The team edits the auto-generated draft into a complete, structured postmortem. The document has the following sections:

| Section | Purpose |
|---|---|
| **Summary** | A concise, human-written overview of what happened. |
| **Root cause** | Explanation of the underlying cause of the incident. |
| **Impact** | Description of the effect of the incident (e.g., on users, systems, or the business). |
| **Timeline** | The chronological record of events — seeded from the auto-generated draft (key timestamps, status transitions, responders involved) and editable by the team. |
| **Follow-up action items for prevention** | Action items identified to prevent recurrence. |

All sections are editable — the auto-generation only seeds the Timeline section (and supporting context); Summary, Root Cause, Impact, and Follow-up Action Items are authored by the team.

## 4. Who Can Write Postmortems

Per the roles defined in Section 3 of the requirements:

| Role | Postmortem permissions |
|---|---|
| **Org Admin** | Full control, including over all incidents and their documentation. |
| **Responder** | Can write postmortems. |
| **Viewer** | Read-only access to incidents and timelines; by extension, can read but not write postmortems. |

## 5. Relationship to the Incident Timeline

- The postmortem's auto-generated content is directly sourced from the same chronological timeline described in Section 5 (status changes, responder actions, manually posted updates — timestamped and attributed).
- Because the timeline is already captured in real time during the incident (via WebSocket-pushed updates), the postmortem draft reflects the authoritative incident record rather than requiring reconstruction after the fact.

## Summary Table

| Capability | In Scope |
|---|---|
| Structured postmortem document per incident, available on resolution | Yes |
| Auto-generated draft from incident timeline | Yes |
| Draft includes key timestamps | Yes |
| Draft includes status transitions | Yes |
| Draft includes responders involved | Yes |
| Editable section: Summary | Yes |
| Editable section: Root cause | Yes |
| Editable section: Impact | Yes |
| Editable section: Timeline | Yes |
| Editable section: Follow-up action items for prevention | Yes |
| Per-org customizable postmortem structure | No |
