# Tenancy Model — Implementation Plan

Source: `specifications/tenancy-model/tenancy-model-spec.md`, `tenancy-model-test-cases.md`, `designs/tenancy-model/tenancy-model-design.md`, `requirement.md` (Sections 2, 9).

## 1. Overview

The tenancy model is the foundation every other module builds on: IncidentIQ is multi-tenant, with each **organization** acting as an isolated tenant. A user can belong to one or more organizations (many-to-many via membership), and every piece of tenant-owned data (users' org membership, incidents, tasks, postmortems) must be scoped by `org_id` on every read and write, including when the `org_id` is guessed/enumerated directly. This module has no dedicated feature screen of its own — it is an enforcement layer plus the organization switcher/create-org chrome and the cross-tenant "not found" pattern used everywhere else.

## 2. Data Model / Database Schema

### `organizations`
| Column | Type | Constraints |
|---|---|---|
| `id` | `UUID` | PK, default `gen_random_uuid()` |
| `name` | `TEXT` | NOT NULL |
| `slug` | `TEXT` | NOT NULL, UNIQUE (for switcher/URL use) |
| `created_at` | `TIMESTAMPTZ` | NOT NULL, default `now()` |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL, default `now()` |
| `settings` | `JSONB` | NOT NULL, default `'{}'` — flexible org settings (status page name, etc.; actual fields owned by Roles/Org-settings UI, not detailed here) |

### `users` (shared with Authentication module — see that plan for full column list)
Tenancy only requires: `id UUID PK`, `email TEXT UNIQUE NOT NULL`. Users are **not** tenant-owned rows themselves; they exist independently of any org, and gain org context only via `memberships`.

### `memberships` (the many-to-many join; also the anchor table for Roles & Permissions)
| Column | Type | Constraints |
|---|---|---|
| `id` | `UUID` | PK |
| `org_id` | `UUID` | NOT NULL, FK → `organizations(id)` ON DELETE CASCADE |
| `user_id` | `UUID` | NOT NULL, FK → `users(id)` ON DELETE CASCADE |
| `role` | `TEXT` | NOT NULL, CHECK `role IN ('org_admin','responder','viewer')` — see roles-permissions-plan.md for the enum's authoritative definition; tenancy only requires the FK + uniqueness |
| `created_at` | `TIMESTAMPTZ` | NOT NULL, default `now()` |

- `UNIQUE (org_id, user_id)` — a user has exactly one role per org (TEN-10, TEN-11, ROLE-02).
- Index: `idx_memberships_user_id (user_id)` — used to resolve "which orgs does this user belong to" on login/switcher load.
- Index: `idx_memberships_org_id (org_id)` — used for the Members table.

### Tenant-owned tables (incidents, tasks, postmortems — owned by other modules, but every one MUST follow this pattern)
Every tenant-owned table includes:
- `org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE`
- A composite/leading index on `org_id` (e.g. `idx_incidents_org_id`, or a composite `(org_id, id)` / `(org_id, created_at)` depending on query shape) so every list query is an index scan scoped to one tenant.
- No table that stores incident/task/postmortem/member data may omit `org_id` — this is the single structural rule the tenancy model enforces at the schema level.

## 3. Backend Implementation (FastAPI)

### Core dependency: resolving and enforcing `org_id`
- `get_current_user(token: str = Depends(oauth2_scheme)) -> User` — decodes JWT (see authentication-plan.md), loads the user.
- `get_active_membership(org_id: UUID = Path(...), user: User = Depends(get_current_user), db = Depends(get_db)) -> Membership`:
  - Queries `memberships` for `(org_id, user.id)`.
  - If no row found → raise `HTTPException(404)` (never 403 — per design, cross-tenant access returns a generic "not found" to avoid confirming the resource exists, consistent with TEN-09 and the design's access-denied pattern).
  - Returns the membership (which carries `role`, consumed by Roles & Permissions dependencies).
- Every tenant-scoped router takes `org_id` as a **path parameter** (e.g. `/api/orgs/{org_id}/incidents`) and depends on `get_active_membership` — there is no "ambient"/implicit org context; if `org_id` is missing or unresolved, the route simply doesn't match / the dependency fails closed (TEN-17).
- All service-layer queries for tenant-owned tables take `org_id` as a mandatory first filter argument (e.g. `db.query(Incident).filter(Incident.org_id == org_id, Incident.id == incident_id)`), never `Incident.id == incident_id` alone — this is what makes TEN-09 (guessed ID) fail closed even if the ID is valid in another tenant.

### Endpoints
| Method | Path | Purpose | Notes |
|---|---|---|---|
| `POST` | `/api/orgs` | Create a new organization | Caller becomes `org_admin` automatically (creates `organizations` row + `memberships` row in one transaction). Body: `{name}`. Slug auto-derived/uniqued. |
| `GET` | `/api/orgs` | List organizations the current user belongs to | Joins `memberships` on `user_id = current_user.id`; returns `[{org_id, name, role}]` — powers the switcher and the post-login redirect decision (0 / 1 / 2+ orgs). |
| `GET` | `/api/orgs/{org_id}` | Get one org's detail | Requires `get_active_membership`. 404 if not a member. |
| `GET` | `/api/orgs/{org_id}/members` | List members of the org | Requires membership; full detail gated further by role in Roles & Permissions plan. |

### Error cases (from tenancy-model-test-cases.md)
- TEN-04/05/06/07/08: any list/detail endpoint for users, incidents, tasks, postmortems filters by `org_id` from the authenticated membership — cross-org rows are never included in a query result set, not just filtered client-side.
- TEN-09: direct-by-ID requests (`GET /api/orgs/{org_id}/incidents/{incident_id}`) re-check `org_id` match in the WHERE clause, not just existence of the ID — returns 404 for a real-but-foreign-org ID.
- TEN-16: a request specifying an `org_id` path segment the user has no membership row for → 404 via `get_active_membership`, regardless of role.
- TEN-17: no route exists that accepts data operations without an `org_id` in the path; there is no "global" unscoped list endpoint.
- TEN-18: the `org_id` filter is applied uniformly in the repository/service layer (a single shared query-building helper or base repository method), not re-implemented ad hoc per endpoint, so create/read/update/delete all inherit the same scoping.

## 4. Frontend Implementation (React + TS + Tailwind + shadcn/ui)

### Components / state
- **`OrgContext`** (React context + reducer, or a small Zustand-like store): holds `activeOrgId`, `memberships: {orgId, name, role}[]`, exposes `setActiveOrg(orgId)`. Populated once after login from `GET /api/orgs`.
- **Organization Switcher** (`components/org-switcher.tsx`, global app header, left of logo per design):
  - shadcn `DropdownMenu` + `DropdownMenuItem` per org, each rendering org name + role `Badge` (purple/blue/gray per role, shared `RoleBadge` component reused by Roles & Permissions module).
  - Checkmark on active org.
  - Divider + "Create a new organization" item → routes to `/orgs/new`.
  - Single-org users: render a static `span` label, not a `DropdownMenuTrigger` (per design — "avoid implying a feature that does nothing").
  - Reference: `designs/screens/org-selector.html` for the equivalent post-login full-page variant (same data shape, different presentation — full page right after login when `memberships.length > 1`, header dropdown thereafter).
- **Create Organization page** (`routes/orgs/new.tsx`): `Card` shell matching auth screens, `Input` (org name), `Button` "Create organization", `Alert` for blank-name validation and server errors. On success: calls `POST /api/orgs`, sets `activeOrgId` to the new org, navigates to its (empty) dashboard.
- **Cross-tenant Not-Found state** (`components/not-found-state.tsx`): shared `EmptyState` — icon + "Page not found" + "Back to dashboard" `Button`. Rendered by the app's route-level error boundary whenever any API call returns 404 for an org-scoped resource (deliberately identical whether the resource truly doesn't exist or belongs to another org).
- **Switching orgs flow:** selecting a different org in the switcher → `setActiveOrg(newOrgId)` → re-fetch dashboard data scoped to new `org_id` → tear down any open incident-timeline WebSocket subscriptions and reconnect scoped to the new org (coordinate with the real-time/incident module; out of this module's direct implementation but must be wired through `OrgContext`'s org-change event).
- **Route guards:** every authenticated route under `/orgs/:orgId/...` reads `orgId` from the URL param, confirms it's present in `OrgContext.memberships`; if not (e.g. stale link after being removed from an org), render the Cross-tenant Not-Found state client-side before even firing the API call. All data-fetching hooks (`useIncidents`, `useMembers`, etc., owned by their respective modules) take `orgId` as a required argument sourced from `OrgContext`, never from a global/implicit default.

## 5. Key Edge Cases / Test Scenarios

- TEN-01/02/03: independent org creation produces a distinct `organizations` row each time; no shared state between Org A and Org B creation flows.
- TEN-04–08: list/detail endpoints for users, incidents, tasks, postmortems never leak cross-org rows, including in bulk/"all" views.
- TEN-09: guessed/enumerated IDs for a real resource in another org return 404, not 403 (don't confirm existence).
- TEN-10/11/12: a user can be added to a second org without being removed from the first; removing a user from one org doesn't invalidate membership in another (`memberships` rows are independent; cascade deletes only apply to the specific org/user combination being removed, not the user's other memberships).
- TEN-13: a user in Org A and Org B, but not Org C, can resolve A and B but gets 404 for C.
- TEN-14/15: list operations always return only the active org's data, verified per-org when switching.
- TEN-16: specifying a foreign `org_id` explicitly (not just omitting it) is rejected the same way as TEN-09.
- TEN-17: no operation can run with a null/unresolved `org_id`; the frontend never fires a request before `OrgContext` has resolved an active org (shows loading state instead, per design doc).
- TEN-18: scoping holds across all CRUD verbs, not just GET — create/update/delete handlers must also filter/check `org_id` before mutating (e.g. `UPDATE ... WHERE org_id = :org_id AND id = :id`, not `WHERE id = :id`).

## 6. Dependencies on Other Modules

- **Authentication**: supplies `get_current_user` (JWT decoding) that `get_active_membership` builds on; tenancy assumes a valid authenticated `User` already exists before org resolution runs. The `users` table is owned/defined by the authentication plan; this plan only references `users.id`.
- **Roles & Permissions**: the `memberships.role` column and its three-value enum are the join point — tenancy defines the `memberships` table structurally (org_id/user_id/uniqueness), while Roles & Permissions plan defines the authoritative role values, role-change endpoints, and permission-check dependencies layered on top of `get_active_membership`. Any endpoint needing a specific role (e.g. Org Admin only) composes `get_active_membership` with an additional `require_role(...)` dependency defined in that module.
