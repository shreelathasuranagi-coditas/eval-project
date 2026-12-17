# Task Tracking — Test Cases

Derived from `task-tracking-spec.md` (Section 6 of the IncidentIQ requirements, read with Sections 2, 3, and 10).

## Task Ownership / Scope

| ID | Title | Preconditions | Steps | Expected Result | Priority |
|---|---|---|---|---|---|
| TASK-01 | Task belongs to exactly one incident | An incident exists | 1. Create a task under Incident A | Task is created and associated with Incident A only | High |
| TASK-02 | Incident has an associated list of resolution tasks | Incident exists with multiple tasks created | 1. Open Incident A<br>2. View its task list | All tasks created under Incident A are listed as part of that incident's resolution task list | High |
| TASK-03 | Tasks are scoped to a single incident, not shared across incidents | Two incidents, A and B, exist | 1. Create a task under Incident A<br>2. View Incident B's task list | The task created under Incident A does not appear in Incident B's task list | High |
| TASK-04 (Negative) | No cross-incident/global task board exists | Multiple incidents with tasks exist across the org | 1. Search the application for any cross-incident or aggregated/global task board view | No such view exists; tasks can only be viewed within the scope of their single parent incident | High |
| TASK-05 | Tasks inherit org_id (tenancy) from parent incident | Incident belongs to Org X | 1. Create a task under the incident belonging to Org X<br>2. Inspect the task's org scoping | Task is scoped to Org X, matching its parent incident's org_id | High |
| TASK-06 (Negative) | Task data isolated across organizations | Org X incident with tasks exists; user belongs to Org Y | 1. Log in as a member of Org Y<br>2. Attempt to view/access Org X's incident tasks | Access is denied; Org Y user cannot see or access Org X's task data | High |
| TASK-07 (Negative) | No recurring tasks or task templates | Task creation UI/API available | 1. Attempt to create a "recurring task" or instantiate a task from a "template" | No recurring task or template feature exists; only single, one-off tasks can be created | Medium |
| TASK-08 (Negative) | No general PM features (epics, sprints, backlogs, dependencies, subtasks, labels, swimlanes, multi-incident Kanban) | Task tracking UI/API available | 1. Search for epics, sprints, backlog, task dependencies, subtasks, labels/tags, swimlanes, or a Kanban board spanning multiple incidents | None of these project-management features exist in Task Tracking | Medium |

## Task Fields

| ID | Title | Preconditions | Steps | Expected Result | Priority |
|---|---|---|---|---|---|
| TASK-09 | Create task with all required fields | Incident exists, user has create permission | 1. Create a task with Title/description, Assignee (org member), and Status | Task is created successfully with the provided field values | High |
| TASK-10 | Title/description is required | Incident exists | 1. Attempt to create a task without a Title/description | Task creation is rejected / validation error for missing required field | High |
| TASK-11 | Assignee is required and must be an org member | Incident exists | 1. Attempt to create a task without specifying an Assignee | Task creation is rejected / validation error for missing required field | High |
| TASK-12 (Negative) | Assignee must belong to the incident's organization | Incident belongs to Org X; a user exists who is a member of Org Y only | 1. Attempt to assign the task to the Org Y user | Assignment is rejected because the assignee is not a member of Org X | High |
| TASK-13 | Status is required and defaults to a valid value | Task creation in progress | 1. Create a task, observing the Status field | Status is set to one of `To Do`, `In Progress`, `Done`; task cannot be saved without a status | High |
| TASK-14 | Due time is optional | Incident exists | 1. Create a task without specifying a Due time | Task is created successfully with no Due time set | Medium |
| TASK-15 | Due time can be set as a timestamp | Incident exists | 1. Create a task with a specific Due time timestamp | Task is created with the given Due time stored correctly | Medium |
| TASK-16 (Negative) | No fields beyond the specified set are required (e.g., no labels/tags) | Task creation form/API | 1. Inspect available task fields | Only Title/description, Assignee, Status, and Due time are present; no labels, tags, or dependency fields exist | Low |

## Status Transitions

| ID | Title | Preconditions | Steps | Expected Result | Priority |
|---|---|---|---|---|---|
| TASK-17 | Task created in To Do status | New task being created | 1. Create a task and set Status to `To Do` | Task is saved with status `To Do` | High |
| TASK-18 | Task transitions To Do → In Progress | Task exists with status `To Do` | 1. Update task status to `In Progress` | Task status is updated to `In Progress` | High |
| TASK-19 | Task transitions In Progress → Done | Task exists with status `In Progress` | 1. Update task status to `Done` | Task status is updated to `Done` | High |
| TASK-20 | Task status visible to everyone working the incident | Task exists on Incident A with responders assigned to the incident | 1. Log in as a different responder on the same incident<br>2. View the task list | Current task status (`To Do`/`In Progress`/`Done`) is visible to all responders on the incident | High |
| TASK-21 (Negative) | Invalid/undefined status values are rejected | Task exists | 1. Attempt to set task status to `Blocked` or `Cancelled` (or any value outside the fixed set) | Status update is rejected; only `To Do`, `In Progress`, `Done` are valid values | High |
| TASK-22 | Status can move directly between any of the three defined statuses | Task exists with status `To Do` | 1. Update status directly from `To Do` to `Done` (skipping `In Progress`) | Status update succeeds, since no specific workflow/ordering restriction beyond the three fixed states is specified | Medium |
| TASK-23 | Task has no independent lifecycle outside the incident | Incident with a task in status `In Progress` | 1. Attempt to query/view the task independent of its parent incident (e.g., without incident context) | Task cannot be accessed/exist outside the context of its parent incident; it remains part of the incident's resolution record | Medium |

## Role Permissions

| ID | Title | Preconditions | Steps | Expected Result | Priority |
|---|---|---|---|---|---|
| TASK-24 | Org Admin has full control over all incidents' tasks | Logged in as Org Admin; multiple incidents with tasks exist in the org | 1. Create a task on any incident in the org<br>2. Update a task's status/assignee/fields on any incident | Org Admin can create and update tasks on any incident within the org | High |
| TASK-25 | Responder can create and update tasks on incidents they are part of | Logged in as Responder, assigned/part of Incident A | 1. Create a task on Incident A<br>2. Update the task's status or assignee | Responder successfully creates and updates tasks on Incident A | High |
| TASK-26 (Negative) | Responder cannot create/update tasks on incidents they are not part of | Logged in as Responder, not part of Incident B | 1. Attempt to create or update a task on Incident B | Action is rejected/blocked since the responder is not part of that incident | Medium |
| TASK-27 (Negative) | Viewer cannot create tasks | Logged in as Viewer on an incident | 1. Attempt to create a new task on the incident | Action is rejected; Viewer has read-only access | High |
| TASK-28 (Negative) | Viewer cannot update tasks | Logged in as Viewer on an incident with existing tasks | 1. Attempt to update a task's status, assignee, or other fields | Action is rejected; Viewer has read-only access | High |
| TASK-29 | Viewer can read the task list | Logged in as Viewer on an incident with existing tasks | 1. Open the incident's task list | Viewer can view all task fields (title, assignee, status, due time) in read-only mode | High |
| TASK-30 (Negative) | No automated assignment or escalation of tasks | Task exists unassigned or overdue | 1. Leave a task unassigned or let its Due time pass<br>2. Observe system behavior | No automatic assignment or escalation occurs; assignment remains manual, member-list-based | Medium |
| TASK-31 (Negative) | No vendor-specific task sync integrations | Task tracking settings/integrations area | 1. Search for any third-party/vendor task-sync integration options | No such integrations exist for Task Tracking | Low |
