# Roles & Permissions — Test Cases

Derived from `roles-permissions/roles-permissions-spec.md` (Section 3 of the IncidentIQ requirements).

## Role Assignment

| ID | Title | Preconditions | Steps | Expected Result | Priority |
|---|---|---|---|---|---|
| ROLE-01 | Exactly three roles are available for assignment | Org Admin logged in | 1. Open role assignment UI/API for an org member | Only Org Admin, Responder, Viewer are available as role options | High |
| ROLE-02 | Role is assigned per organization | User belongs to two organizations | 1. Assign user Role A in Org 1<br>2. Assign user a different Role B in Org 2 | User holds Role A in Org 1 and Role B in Org 2 independently | High |
| ROLE-03 | A user's role in one org does not grant permissions in another org | User is Org Admin in Org 1, not a member of Org 2 | 1. As the user, attempt an Org-Admin-only action scoped to Org 2 | Action is denied; role does not carry over across organizations | High |
| ROLE-04 | Only Org Admin can assign/change roles | Logged in as Org Admin | 1. Change a member's role within the organization | Role change succeeds | High |
| ROLE-05 | Non-Org-Admin cannot assign/change roles | Logged in as Responder or Viewer | 1. Attempt to change another member's role | Action is denied | High |
| ROLE-06 | Invalid/unsupported role value is rejected | Org Admin logged in | 1. Attempt to assign a role value other than Org Admin/Responder/Viewer (e.g. "SuperAdmin") | Assignment is rejected; no custom roles supported | Medium |

## Org Admin Permissions

| ID | Title | Preconditions | Steps | Expected Result | Priority |
|---|---|---|---|---|---|
| ROLE-07 | Org Admin can manage org settings | Logged in as Org Admin | 1. Navigate to org settings<br>2. Update a setting<br>3. Save | Change is saved successfully | High |
| ROLE-08 | Org Admin can invite new members | Logged in as Org Admin | 1. Invite a new member by email | Invitation is sent / member is added to the organization | High |
| ROLE-09 | Org Admin can remove members | Logged in as Org Admin; target member exists in org | 1. Remove an existing member from the organization | Member is removed from the organization | High |
| ROLE-10 | Org Admin can assign roles to members | Logged in as Org Admin | 1. Assign Responder role to a member<br>2. Assign Viewer role to another member | Roles are updated as specified | High |
| ROLE-11 | Org Admin can manage all incidents | Logged in as Org Admin; incidents exist in the org | 1. Open an incident not created/assigned to self<br>2. Update its status/severity/assignment | Update succeeds regardless of who declared/is assigned to the incident | High |
| ROLE-12 | Org Admin can perform Responder-level incident actions | Logged in as Org Admin | 1. Declare an incident<br>2. Post a timeline update<br>3. Create a task | All actions succeed (full control implies at least Responder-level incident actions) | Medium |

## Responder Permissions

| ID | Title | Preconditions | Steps | Expected Result | Priority |
|---|---|---|---|---|---|
| ROLE-13 | Responder can declare incidents | Logged in as Responder | 1. Use "Declare Incident" action with required fields | Incident is created | High |
| ROLE-14 | Responder can join an incident | Logged in as Responder; incident exists | 1. Join an existing incident as responder | Responder is added to the incident's responder list | High |
| ROLE-15 | Responder can manage an incident they are part of | Logged in as Responder; assigned to incident | 1. Update incident status/severity | Update succeeds | High |
| ROLE-16 | Responder can be assigned as Incident Commander | Logged in as Responder; incident exists | 1. Be selected and assigned as Incident Commander on an incident | Assignment succeeds; Responder is now IC for that incident | High |
| ROLE-17 | Responder can create and update tasks | Logged in as Responder; incident exists | 1. Create a task on an incident<br>2. Update the task | Task is created and updated successfully | High |
| ROLE-18 | Responder can post timeline updates | Logged in as Responder; incident exists | 1. Post a timeline update on an incident | Timeline entry is recorded | High |
| ROLE-19 | Responder can write postmortems | Logged in as Responder; incident is Resolved | 1. Open postmortem document<br>2. Write/edit content | Postmortem content is saved | High |
| ROLE-20 | Responder cannot manage org settings | Logged in as Responder | 1. Attempt to change org settings | Action is denied | High |
| ROLE-21 | Responder cannot invite or remove members | Logged in as Responder | 1. Attempt to invite a new member<br>2. Attempt to remove an existing member | Both actions are denied | High |
| ROLE-22 | Responder cannot assign roles | Logged in as Responder | 1. Attempt to change another member's role | Action is denied | High |

## Viewer Permissions

| ID | Title | Preconditions | Steps | Expected Result | Priority |
|---|---|---|---|---|---|
| ROLE-23 | Viewer can view incidents | Logged in as Viewer; incidents exist in org | 1. Open the incidents list and an individual incident | Incident details are visible (read-only) | High |
| ROLE-24 | Viewer can view timelines | Logged in as Viewer; incident with timeline entries exists | 1. Open an incident's timeline | Timeline entries are visible (read-only) | High |
| ROLE-25 | Viewer can view the organization's status page | Logged in as Viewer | 1. Navigate to the organization's status page | Status page is visible | High |
| ROLE-26 | Viewer cannot declare incidents | Logged in as Viewer | 1. Attempt to use "Declare Incident" action | Action is denied / not available | High |
| ROLE-27 | Viewer cannot update incident status or severity | Logged in as Viewer; incident exists | 1. Attempt to change incident status or severity | Action is denied | High |
| ROLE-28 | Viewer cannot create or update tasks | Logged in as Viewer; incident exists | 1. Attempt to create a task on an incident | Action is denied | High |
| ROLE-29 | Viewer cannot post timeline updates | Logged in as Viewer; incident exists | 1. Attempt to post a timeline update | Action is denied | High |
| ROLE-30 | Viewer cannot write postmortems | Logged in as Viewer; incident is Resolved | 1. Attempt to edit the postmortem document | Action is denied | High |
| ROLE-31 | Viewer cannot manage org settings, members, or roles | Logged in as Viewer | 1. Attempt to change org settings<br>2. Attempt to invite/remove a member<br>3. Attempt to assign a role | All actions are denied | High |
| ROLE-32 | Viewer has no create/update/management permissions anywhere | Logged in as Viewer | 1. Attempt any create, update, or management action across the product | All such actions are denied; only read access is permitted | Medium |
