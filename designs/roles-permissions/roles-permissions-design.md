# Roles & Permissions — Design

## Purpose & Scope

This module is almost entirely structural rather than a standalone feature with its own primary screen: it defines the three fixed roles (Org Admin, Responder, Viewer) assigned per-organization, and how that assignment is managed. Its design surface is the **Members & Roles settings screen** (where Org Admins invite/remove members and assign roles) plus the consistent, cross-cutting pattern every other module's screens use to gate UI by role. This doc focuses on that settings screen and on codifying the role-gating pattern referenced by the other six design docs.

## Key Screens/Views

1. **Org Members & Roles** — Org-Admin-only screen to view all members, invite new ones, remove members, and change roles.
2. **Role-gating pattern** (cross-cutting, not a page) — the consistent way Viewer/Responder-restricted actions are hidden or disabled across the product.

## Screen Details

### 1. Org Members & Roles

**Layout:** Standard settings sub-page under an "Organization Settings" section in the app's settings area. Page header "Members," an "Invite member" primary Button top-right, and a `Table` listing all members below.

**Components:**
- `Table` with columns: Avatar/Name, Email, Role (`Select`/`Badge` combo — Org Admins can click to open a `Select` dropdown with the three role options; non-admins viewing this page, if they can see it at all, see a static `Badge`), Joined date, row-level overflow `Menu` (⋮) with "Remove member."
- Role `Badge` colors: Org Admin = purple, Responder = blue, Viewer = gray — used consistently site-wide wherever a role is surfaced (switcher, member table, incident responder lists).
- "Invite member" opens a `Dialog` with an email `Input`, a role `Select` (defaulting to Viewer, the least-privileged option, as a safe default), and a "Send invite" `Button`.
- Remove-member action opens a confirmation `AlertDialog` ("Remove [name] from [Org]? They will lose all access.") with a destructive-styled confirm `Button`.

**States:**
- Empty (shouldn't normally occur — the inviting admin is always a member — but a brand-new org shows just the one Org Admin row).
- Loading: `Table` skeleton rows.
- Permission-restricted: Responders and Viewers attempting to navigate to this URL directly see a "You don't have permission to view this page" `EmptyState`, or the settings nav item is simply not shown to them at all (preferred — don't advertise actions that will be denied).
- Role-change in flight: the specific row's `Select` shows a small inline `Spinner` while saving; on failure, the Select reverts to its prior value and a `Toast` shows the error.
- Invalid role value attempted (API-level only; UI's `Select` only ever offers the three valid options so this can't be triggered from this screen) — defensive, not a UI state to design for.

## Role-Based UI Differences

This screen only exists for **Org Admin**:
- **Org Admin:** full access — sees the Members table, can invite, remove, and change any member's role (including demoting/promoting other admins). Cannot remove themselves if they are the sole remaining Org Admin (should show a disabled remove action with a tooltip "An organization must have at least one Org Admin" — a sensible UX guardrail even though not explicitly required by the spec, worth flagging as a recommendation).
- **Responder:** no access to this screen; the "Members" settings nav item is hidden entirely rather than shown-then-blocked.
- **Viewer:** same as Responder — no access.

Beyond this screen, every other module's design doc applies the same gating vocabulary, summarized once here for consistency:
- **Hide, don't disable**, for entire actions a role can never perform in any state (e.g., Viewer never sees a "Declare Incident" button at all).
- **Disable with tooltip**, for actions blocked by a transient/contextual reason even for an allowed role (e.g., a Responder role-gated Button that's temporarily disabled while a save is in flight) — distinct from permission-denial, which should hide rather than disable.
- **Badge role indicators** wherever a person's name appears in a list (responder lists, assignee pickers, member tables) so role context is always visible without a separate lookup.

## Key User Flows

**Inviting a member with a role:**
1. Org Admin clicks "Invite member."
2. Enters email, selects role (Org Admin / Responder / Viewer).
3. Submits; `Dialog` closes, new row appears in the table in a pending/invited state (if invites are async) or directly as an active member.

**Changing an existing member's role:**
1. Org Admin clicks the Role `Select` in a member's row.
2. Chooses a new role from exactly the three valid options.
3. Change saves inline; row's Badge updates immediately; if that member is currently active in a session, their role-gated UI should reflect the new permissions on their next request (not necessarily instant/real-time).

**Removing a member:**
1. Org Admin opens the row's overflow menu, selects "Remove member."
2. Confirms via `AlertDialog`.
3. Member disappears from the table; their access to the org is revoked (next request from that user's session scoped to this org fails, consistent with the Tenancy Model's access-denied pattern).

## Edge Cases / States

- Non-Org-Admin attempting role changes via direct action/API (ROLE-05, ROLE-22): the UI never exposes the control, so this is primarily a backend-enforced edge case — the design obligation is simply to never render an editable role control for non-admins.
- Attempting to assign an unsupported/custom role value (ROLE-06): impossible via the `Select`, which only ever lists the three fixed roles — no "custom role" affordance exists anywhere in the UI.
- A user's role in one org bleeding into another (ROLE-02/03): the Members screen is always scoped to the currently active org (per Tenancy Model); there's no "global" members view that could conflate roles across orgs.
- Last-remaining-Org-Admin safeguard: disabled remove/demote action with explanatory tooltip, as noted above, to prevent orgs becoming admin-less (a UX recommendation beyond the literal spec, worth calling out explicitly).
- Viewer or Responder attempting any create/update action anywhere (ROLE-32): consistently surfaced via the hide-don't-disable pattern — e.g., no "New Task" button, no editable postmortem fields, no "Declare Incident" button — rather than a scattered mix of disabled buttons and error toasts.

## Real-Time/WebSocket Considerations

None specific to this module's own screen. However, since a role change can immediately affect what a currently-connected user should be allowed to do/see (e.g., a Responder demoted to Viewer mid-incident), the design should assume role changes take effect on the next action/request rather than requiring a live permission push — consistent with the spec, which does not require real-time propagation of permission changes.
