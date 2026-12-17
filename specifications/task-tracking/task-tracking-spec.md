# Task Tracking

## Overview

The Task Tracking module lets responders capture and manage the concrete resolution tasks (action items) that need to happen in order to resolve a production incident. It is a lightweight, per-incident task list — not a general-purpose project management board. Every task belongs to exactly one incident, and task visibility/operations are scoped by organization (`org_id`), consistent with IncidentIQ's multi-tenant model.

This specification is derived strictly from Section 6 ("Task Tracking") of the IncidentIQ requirements document, read together with the relevant roles (Section 3) and tenancy model (Section 2) that govern who can act on tasks.

## Goals

- Give responders a simple way to track the discrete action items needed to resolve an incident.
- Keep tasks tightly scoped to the incident they belong to.
- Make task state (`To Do` / `In Progress` / `Done`) visible to everyone working the incident.

## Non-Goals (Out of Scope)

- A cross-incident task board or any aggregated/global view of tasks across incidents.
- General project-management features (epics, sprints, backlogs, dependencies, subtasks, labels/tags, swimlanes, Kanban boards spanning multiple incidents).
- Recurring tasks or task templates.

## 1. Task Ownership and Scope

| Aspect | Rule |
|---|---|
| Parent entity | Each task belongs to exactly one incident. |
| Association | Each incident has an associated list of resolution tasks (action items). |
| Scope | Tasks are scoped to a single incident — there is no cross-incident task board in this scope. |
| Tenancy | Tasks inherit the organization (`org_id`) of their parent incident; task data is isolated per organization like all other incident data. |

## 2. Task Fields

Each task has the following fields:

| Field | Type / Values | Required | Notes |
|---|---|---|---|
| Title / description | Free text | Required | Describes the resolution action item. |
| Assignee | An org member | Required | The person responsible for completing the task; must be a member of the organization the incident belongs to. |
| Status | `To Do`, `In Progress`, `Done` | Required | Tracks task progress through a fixed set of states. |
| Due time | Timestamp | Optional | An optional due time for the task. |

### 2.1 Status Values

Tasks move between exactly three statuses:

1. **To Do** — task has been created but not started.
2. **In Progress** — task is actively being worked on.
3. **Done** — task has been completed.

No additional statuses (e.g., "Blocked", "Cancelled") are defined in this scope.

## 3. Who Can Create / Update Tasks

Per the roles defined in Section 3 of the requirements:

| Role | Task permissions |
|---|---|
| **Org Admin** | Full control over all incidents, including their tasks (manages all incidents in the org). |
| **Responder** | Can create and update tasks on incidents they are part of. |
| **Viewer** | Read-only access to incidents (including, by extension, their task lists); cannot create or update tasks. |

## 4. Relationship to the Incident

- Tasks are a sub-resource of an incident: they exist only in the context of the incident they were created under.
- A task's assignee must be an org member, consistent with the manual, member-list-based assignment model used elsewhere for incident responders (Section 4.4) — there is no automated assignment or escalation.
- Tasks do not have their own independent lifecycle outside of the incident; they are part of the incident's resolution record.

## 5. Explicitly Out of Scope

Per Section 10 of the requirements, the following are explicitly excluded from Task Tracking in this phase:

- Cross-incident task boards or project-management features.
- On-call scheduling or automated escalation tied to tasks.
- Any vendor-specific integrations for task sync.

## Summary Table

| Capability | In Scope |
|---|---|
| Per-incident list of resolution tasks | Yes |
| Task title/description | Yes |
| Task assignee (org member) | Yes |
| Task status: To Do / In Progress / Done | Yes |
| Optional due time | Yes |
| Cross-incident task board | No |
| Task dependencies, subtasks, labels | No |
