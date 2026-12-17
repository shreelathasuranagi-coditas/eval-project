# Tenancy Model — Test Cases

Derived from `tenancy-model-spec.md` (Section 2 "Tenancy Model" of the IncidentIQ requirements document).

## Multi-Tenant SaaS Model

| ID | Title | Preconditions | Steps | Expected Result | Priority |
|---|---|---|---|---|---|
| TEN-01 | Independent organization sign-up | No existing organization named "Org A" | 1. Sign up a new organization "Org A" | Organization is created as a new, independent tenant within the shared application | High |
| TEN-02 | Multiple organizations coexist independently | Org A already exists | 1. Sign up a second organization "Org B" | Org B is created successfully and operates independently of Org A on the same shared application instance | High |
| TEN-03 | Each organization is a distinct tenant | Org A and Org B exist | 1. Inspect tenant records for both organizations | Each organization is represented as a distinct, separately identifiable tenant | Medium |

## Per-Organization Data Isolation

| ID | Title | Preconditions | Steps | Expected Result | Priority |
|---|---|---|---|---|---|
| TEN-04 | Users isolated between organizations | Org A has users; Org B has users | 1. Authenticate as an Org A user<br>2. Attempt to list/view Org B's user/member records | Request is denied or returns no data; Org B's users are not visible to Org A | High |
| TEN-05 | Incidents isolated between organizations | Org A has declared incidents; Org B has declared incidents | 1. Authenticate as an Org A user<br>2. Attempt to view/access an Org B incident (by direct ID or listing) | Access is denied; Org B's incidents are not visible or reachable from Org A context | High |
| TEN-06 | Tasks isolated between organizations | Org A has resolution tasks; Org B has resolution tasks | 1. Authenticate as an Org A user<br>2. Attempt to view/access Org B's resolution tasks | Access is denied; Org B's tasks are not visible from Org A context | High |
| TEN-07 | Postmortems isolated between organizations | Org A has postmortem documents; Org B has postmortem documents | 1. Authenticate as an Org A user<br>2. Attempt to view/access Org B's postmortem documents | Access is denied; Org B's postmortems are not visible from Org A context | High |
| TEN-08 | No cross-org interaction of any kind (negative, comprehensive) | Org A and Org B each have users, incidents, tasks, and postmortems | 1. As an Org A user, attempt to view, modify, or delete any Org B entity across all four data categories | All attempts are rejected; Org A cannot view, access, or otherwise interact with any Org B data | High |
| TEN-09 | Data isolation holds even with guessed/enumerated IDs | Org A user authenticated; a valid Org B incident/task/postmortem ID is known or guessed | 1. Directly request the Org B resource by its ID while authenticated as Org A | Request fails (not found/forbidden); isolation is enforced at the access layer, not just via UI navigation | High |

## User-Organization Relationship

| ID | Title | Preconditions | Steps | Expected Result | Priority |
|---|---|---|---|---|---|
| TEN-10 | User can belong to a single organization | New user account created | 1. Associate the user with Org A only | User is successfully associated with Org A | Medium |
| TEN-11 | Same user can belong to multiple organizations | User account exists, already a member of Org A | 1. Associate the same user account with Org B as well | User is now associated with both Org A and Org B (many-to-many relationship), without being removed from Org A | High |
| TEN-12 | User not permanently bound to a single organization | User is a member of Org A only | 1. Add the user to Org B<br>2. Remove the user from Org A | User remains a valid member of Org B; membership is not permanently fixed to the original organization | Medium |
| TEN-13 | Multi-org user accesses only the data of organizations they belong to | User is a member of Org A and Org B, but not Org C | 1. User requests data scoped to Org A<br>2. User requests data scoped to Org B<br>3. User requests data scoped to Org C | Requests for Org A and Org B succeed (within role permissions); request for Org C is denied | High |

## Org-Scoped Access (org_id)

| ID | Title | Preconditions | Steps | Expected Result | Priority |
|---|---|---|---|---|---|
| TEN-14 | Data access requires valid org_id context | User authenticated and a member of Org A | 1. Perform a data access operation (e.g., list incidents) with Org A's org_id specified | Operation succeeds and returns only data scoped to Org A's org_id | High |
| TEN-15 | Data access constrained to the request's organization context | User is a member of Org A and Org B | 1. Perform a data access operation while in Org A context (org_id = A)<br>2. Perform the same type of operation while in Org B context (org_id = B) | Each operation returns only data belonging to the respective org_id; no data from the other org appears | High |
| TEN-16 | Operation with mismatched/foreign org_id is rejected | User is a member of Org A only; Org B's org_id is known | 1. Attempt a data access operation specifying Org B's org_id while authenticated as an Org A-only user | Operation is rejected; user cannot access data under an org_id they are not a member of | High |
| TEN-17 | Missing org_id on a data access operation | User authenticated, belongs to one or more organizations | 1. Attempt a data access operation without specifying/resolving any org_id | Operation does not return unscoped/global data; it is rejected or requires an explicit/resolvable org_id context | Medium |
| TEN-18 | Isolation consistently enforced across all system operations | User belongs to Org A; Org B data exists | 1. Exercise multiple distinct operations (read, create, update, delete) across users, incidents, tasks, and postmortems using Org A's org_id | All operations remain correctly scoped to Org A across every operation type; none leak or affect Org B data | High |
