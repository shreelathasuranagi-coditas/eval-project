# Roles & Permissions — Implementation Plan

Source: `specifications/roles-permissions/roles-permissions-spec.md`, `roles-permissions-test-cases.md`, `designs/roles-permissions/roles-permissions-design.md`, `requirement.md` (Section 3), and `tenancy-model-plan.md` (the `memberships` table this module extends).

## 1. Overview

IncidentIQ enforces role-based access control scoped per organization, with exactly three fixed roles: **Org Admin** (full org + incident control, member/role management), **Responder** (declare/manage incidents, tasks, timeline updates, postmortems), and **Viewer** (read-only across incidents, timelines, and the status page). Roles are assigned per-`(org_id, user_id)` pair via the `memberships` table defined in the tenancy model, so the same user can hold different roles in different organizations simultaneously. This module implements role assignment (Members & Roles settings screen) and the permission-check layer every other module's endpoints depend on.

## 2. Data Model / Database Schema

This module does **not** introduce a new primary table — it builds entirely on `memberships` (defined in `plans/tenancy-model-plan.md`):

```
memberships
  id          UUID PK
  org_id      UUID NOT NULL FK -> organizations(id) ON DELETE CASCADE
  user_id     UUID NOT NULL FK -> users(id) ON DELETE CASCADE
  role        TEXT NOT NULL CHECK (role IN ('org_admin', 'responder', 'viewer'))
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
  UNIQUE (org_id, user_id)
```

- The `CHECK` constraint is the schema-level enforcement of ROLE-06 (no custom/unsupported role values can ever be persisted, even via a direct DB write or a bypassed API layer).
- A Python-side `Role` enum (`org_admin`, `responder`, `viewer`) mirrors the CHECK constraint and is the single source of truth referenced by Pydantic schemas and permission dependencies — no free-text role strings anywhere else in the codebase.
- No separate `roles` table is needed since roles are fixed/non-customizable per org (requirement.md Section 10: "no custom/configurable... per organization").
- Optional supporting table for invites if invite is treated as async/pending (design mentions "pending/invited state" as one option):

### `invitations` (optional, if invite flow is async rather than immediate)
| Column | Type | Constraints |
|---|---|---|
| `id` | `UUID` | PK |
| `org_id` | `UUID` | NOT NULL FK → `organizations(id)` |
| `email` | `TEXT` | NOT NULL |
| `role` | `TEXT` | NOT NULL CHECK same enum |
| `invited_by` | `UUID` | FK → `users(id)` |
| `status` | `TEXT` | CHECK `IN ('pending','accepted')`, default `'pending'` |
| `created_at` | `TIMESTAMPTZ` | NOT NULL default `now()` |
| `UNIQUE (org_id, email)` where `status = 'pending'` | | prevents duplicate pending invites |

(If the simpler path is taken — inviting an existing/new user creates a `memberships` row directly — this table can be omitted; call this out as an implementation choice, not a hard requirement, since the spec doesn't mandate an async invite flow.)

## 3. Backend Implementation (FastAPI)

### Permission dependencies (the enforcement core)
```python
class Role(str, Enum):
    ORG_ADMIN = "org_admin"
    RESPONDER = "responder"
    VIEWER = "viewer"

def require_role(*allowed: Role):
    def dependency(membership: Membership = Depends(get_active_membership)):
        if membership.role not in allowed:
            raise HTTPException(status_code=403, detail="Insufficient permissions")
        return membership
    return dependency
```
- `get_active_membership` comes from the tenancy-model plan (resolves `org_id` + confirms membership, 404 if none).
- `require_role(Role.ORG_ADMIN)`, `require_role(Role.ORG_ADMIN, Role.RESPONDER)`, etc. compose on top, raising **403** (not 404) once membership is confirmed but role is insufficient — distinct from the tenancy layer's 404-for-non-member, since by this point the user is a known member just lacking privilege (ROLE-03/05/20-22/26-31).

### Endpoints
| Method | Path | Required role | Purpose |
|---|---|---|---|
| `GET` | `/api/orgs/{org_id}/members` | any member | List members with name/email/role/joined date (ROLE-23 read access for Viewer too, since viewing responder/member identity is needed for incident context) |
| `POST` | `/api/orgs/{org_id}/members/invite` | `org_admin` | Body `{email, role}`; creates/invites a member (ROLE-08) |
| `DELETE` | `/api/orgs/{org_id}/members/{user_id}` | `org_admin` | Removes membership row (ROLE-09); **reject with 409/422** if target is the sole remaining `org_admin` (design's "last admin" guardrail) |
| `PATCH` | `/api/orgs/{org_id}/members/{user_id}/role` | `org_admin` | Body `{role}`; validated against `Role` enum — invalid value → 422 (ROLE-06, ROLE-04/10); reject with 409/422 if this would demote the sole remaining `org_admin` |

### Permission matrix enforced across other modules' endpoints (declared here, implemented in those modules)
| Action | Org Admin | Responder | Viewer |
|---|---|---|---|
| Manage org settings | yes | no | no |
| Invite/remove members, assign roles | yes | no | no |
| Declare incident | yes | yes | no |
| Manage/update any incident (status, severity, assignment) | yes (all) | yes (own/assigned) | no |
| Create/update tasks | yes | yes | no |
| Post timeline updates | yes | yes | no |
| Write/edit postmortems | yes | yes | no |
| View incidents/timelines/status page | yes | yes | yes |

- `require_role(Role.ORG_ADMIN)` guards org-settings and member/role endpoints.
- `require_role(Role.ORG_ADMIN, Role.RESPONDER)` guards incident-mutation endpoints (declare, update status/severity, tasks, timeline posts, postmortem edits) — ROLE-11/12 confirm Org Admin implicitly has Responder-level incident actions, so Admin is included in every Responder-gated check rather than being a separate disjoint permission set.
- Read-only endpoints (list/get incidents, timelines, status page) require only `get_active_membership` (any of the three roles, including Viewer) — no `require_role` restriction.
- "Org Admin can manage all incidents regardless of assignment" (ROLE-11) means incident-mutation endpoints must **not** additionally check "is this user the assignee/IC" when `role == org_admin`; that assignee check only applies to Responder-level enforcement, if the spec's "manage an incident they are part of" (ROLE-15) is read to require Responder to be joined/assigned. Implementation: `require_role(ORG_ADMIN, RESPONDER)` dependency, then inside the incident-update handler, if `role == RESPONDER`, additionally verify the user is in the incident's responder list or is IC before allowing the mutation; `org_admin` bypasses that secondary check.

### Error cases (from roles-permissions-test-cases.md)
- ROLE-03: a role held in Org 1 must never be read when resolving permissions for Org 2 — `get_active_membership` always re-queries `memberships` by the *target* `org_id`, never reuses a cached role from a different org context.
- ROLE-05/20-22: non-Org-Admin attempts at role/member/settings endpoints → 403 via `require_role(ORG_ADMIN)`.
- ROLE-06: invalid role string in the `PATCH .../role` body → Pydantic validation error (422) before it ever reaches the DB, backstopped by the CHECK constraint.
- ROLE-26-31: Viewer attempts at any mutation endpoint (declare incident, update status, create task, post timeline, edit postmortem, org settings, invite/remove/role-assign) → 403 via the appropriate `require_role`.

## 4. Frontend Implementation (React + TS + Tailwind + shadcn/ui)

### Members & Roles settings screen (`routes/orgs/:orgId/settings/members.tsx`)
Reference: `designs/screens/members.html`.
- Page header "Members" + "Invite member" primary `Button` (top-right), rendered only if `currentUserRole === 'org_admin'` (route itself redirects/hides nav entry for non-admins — "hide, don't disable" per design).
- `Table` columns: Avatar/Name, Email, Role, Joined date, overflow `Menu` (⋮ → "Remove member").
  - Role column: for Org Admin viewers, a shadcn `Select` (3 fixed options) inline-editable; for any other viewer of the page (shouldn't normally be reachable, but defensively) a static `RoleBadge`.
  - `RoleBadge` shared component: Org Admin = purple, Responder = blue, Viewer = gray — reused by the org switcher, member table, and incident responder/assignee pickers (owned here, imported by other modules' UI).
- "Invite member" `Dialog`: email `Input` + role `Select` (default **Viewer**, least-privileged per design) + "Send invite" `Button`. On submit: `POST /api/orgs/{orgId}/members/invite`.
- Remove action: overflow `Menu` → `AlertDialog` ("Remove [name] from [Org]? They will lose all access.") destructive confirm `Button` → `DELETE /api/orgs/{orgId}/members/{userId}`.
- Role-change: `Select` onChange → optimistic inline `Spinner` on that row → `PATCH .../role`; on failure, revert `Select` to prior value + error `Toast`.
- Last-Org-Admin guardrail: remove/demote control for a row is `disabled` with a tooltip ("An organization must have at least one Org Admin") when that row is the sole `org_admin` — computed client-side from the members list (count of `role === 'org_admin'`), backstopped by the 409 the backend would also return.

### Route guards / role-gating pattern (cross-cutting, consumed by every other module's UI)
- `RoleGate` component: `<RoleGate allow={['org_admin','responder']}>...</RoleGate>` — renders children only if `useOrgContext().currentRole` is in `allow`; renders nothing otherwise (hide, not disable), per design doc's explicit rule.
- `useRequireRole(roles: Role[])` route-level hook: for whole-page gating (e.g. the Members settings route itself) — redirects to dashboard (or renders the shared `EmptyState` "You don't have permission to view this page") if the active membership's role isn't included; primarily defense-in-depth since the nav item itself is hidden via `RoleGate`.
- Nav: "Members"/org-settings nav item only rendered via `RoleGate allow={['org_admin']}`.
- State management: role comes from `OrgContext` (tenancy-model plan) — `currentRole` is derived from the active membership each time the active org changes, so switching orgs immediately re-evaluates all `RoleGate`s against the new org's role (per tenancy design's "switching orgs must fully re-evaluate role-based UI").
- Form validation: Invite dialog's role `Select` only ever offers the three fixed values (no free-text entry possible from this UI), directly satisfying ROLE-06 at the UI layer.

## 5. Key Edge Cases / Test Scenarios

- ROLE-01: UI `Select`/API enum only ever expose exactly 3 roles — no hidden/extra role value reachable anywhere.
- ROLE-02/03: `memberships` uniqueness is per `(org_id, user_id)`; `currentRole` is always resolved against the active `org_id`, never cached across org switches.
- ROLE-04/05: only `require_role(ORG_ADMIN)`-gated endpoints can mutate roles; UI never renders the role `Select` as editable for a non-admin viewer of the page (which shouldn't be reachable anyway since the nav entry is hidden).
- ROLE-06: invalid role rejected at UI (fixed `Select` options), API (Pydantic enum), and DB (CHECK constraint) layers — three independent backstops.
- ROLE-11/12: Org Admin's incident-mutation checks must skip the "is assignee/IC" secondary check that applies to Responder.
- ROLE-16: "assigned as Incident Commander" is an incident-module concern (the IC field lives on the incident entity), but the permission check that only a Responder-or-above can be selected as IC belongs here — the assignee-picker component (owned by the incident module) should filter candidates to members with `role IN (org_admin, responder)` using this module's `RoleBadge`/members data.
- ROLE-32: comprehensive "Viewer has no create/update permission anywhere" is validated by consistently using the two shared gating primitives (`RoleGate`, `require_role`) rather than ad hoc per-feature checks, so no mutation surface is missed.
- Last-remaining-Org-Admin: both remove and demote (role change away from `org_admin`) must be blocked when it's the only `org_admin` row for that org — enforced in both the `DELETE` and `PATCH .../role` handlers (count other `org_admin` memberships in the same org excluding the target before allowing).

## 6. Dependencies on Other Modules

- **Tenancy Model**: this module has no schema of its own beyond extending `memberships` (table owned/defined in tenancy-model-plan.md) with its `role` column and CHECK constraint; `get_active_membership` (tenancy) is the required upstream dependency every `require_role` check composes with. Role resolution is always scoped to the `org_id` resolved by the tenancy layer.
- **Authentication**: assumes a valid `User` already resolved via JWT (authentication-plan.md's `get_current_user`); this module has no login/signup concerns of its own — permission checks only run after authentication succeeds.
- Provides outward to **Incidents/Tasks/Postmortems modules** (outside this plan's scope but noted since this module's permission matrix governs them): `require_role(...)` dependencies and the `RoleGate`/`RoleBadge` components, and the "Org Admin bypasses assignee checks, Responder requires assignment" business rule those modules' endpoints must implement.
