# Tenancy Model — Design

## Purpose & Scope

The tenancy model itself has no dedicated end-user screens — it's an enforcement layer (every query scoped by `org_id`, users able to belong to multiple orgs). Its design surface is therefore structural: the persistent "active organization" context the UI must always carry, the switcher that lets a multi-org user move between tenants, and the guarantees every other module's screens must visibly honor (no org ever sees another org's data, even via direct links). This doc covers the UI chrome that makes tenancy legible to users, not a standalone feature screen.

## Key Screens/Views

1. **Organization Switcher** (global nav element, not a standalone page) — lets a multi-org user change their active org context.
2. **Create/Join Organization** — minimal flow for a user with zero orgs, or adding an additional org.
3. **Cross-tenant access-denied state** — the shared "not found/forbidden" treatment shown whenever a user (or a guessed/enumerated URL) targets a resource outside their active org.

## Screen Details

### 1. Organization Switcher

**Layout:** Lives in the top-left of the global app header, next to the IncidentIQ logo — a dropdown trigger showing the current org's name and the user's role badge in that org. Opening it reveals a list of all orgs the user belongs to.

**Components:**
- `DropdownMenu` trigger showing org name + small role `Badge`
- `DropdownMenuItem` per org, each showing org name and that org's role badge
- Checkmark/highlight on the currently active org
- Divider + "Create a new organization" action at the bottom of the list
- Single-org users: the switcher renders as a static label (org name, no dropdown affordance) rather than a dead-end clickable control — avoids implying a feature that does nothing.

**States:**
- Loading (orgs not yet fetched): skeleton placeholder in place of the org name.
- Single org: non-interactive label.
- Multi-org: interactive dropdown as above.

### 2. Create/Join Organization

**Layout:** Simple centered form card, same shell as auth screens — org name input, primary Button "Create organization." (Joining an existing org is governed by Roles & Permissions — an Org Admin invites a member; there's no self-serve "join by code" flow in scope, so this screen is create-only.)

**Components:** `Card`, `Input` (org name), `Button`, `Alert` for validation/errors.

**States:** empty form; validation error (blank name); loading/submitting; success → redirect into the new org's empty dashboard.

### 3. Cross-Tenant Access-Denied State

**Layout:** Applies wherever a user navigates to (or deep-links/guesses) a resource URL — an incident, task, postmortem, member list — that does not belong to their active org. Rendered as a full-page "Not Found" state rather than a "Forbidden" state, to avoid confirming the resource's existence to someone probing IDs across tenants.

**Components:**
- `EmptyState`/illustration pattern: icon + heading "Page not found" + body text + Button "Back to dashboard."
- No distinction in copy between "doesn't exist" and "exists in another org" — intentionally ambiguous for security.

## Role-Based UI Differences

Tenancy is orthogonal to role — every role (Org Admin, Responder, Viewer) is scoped identically by `org_id`. The only interaction with roles is that the switcher's badge reflects the user's independent, per-org role (a user can be Org Admin in Org A and Viewer in Org B simultaneously), and switching orgs must fully re-evaluate role-based UI (nav items, action buttons) for the newly active org rather than carrying over the previous org's permissions.

## Key User Flows

**Switching active organization:**
1. Multi-org user opens the Organization Switcher.
2. Selects a different org from the list.
3. App re-fetches the session's active `org_id` context, reloads the dashboard, and re-renders all role-gated UI (nav, action buttons) based on the user's role in the newly selected org.
4. Any open WebSocket subscriptions from the previous org's incident views are torn down; new subscriptions are only established for the newly active org's incidents.

**First-time user with no organization:**
1. User signs up/logs in but belongs to zero orgs.
2. Instead of a dashboard, they see the Create Organization screen (can't be skipped — there's no "browse without an org" state).
3. On creation, the user is automatically Org Admin of the new org and lands on its (empty) dashboard.

## Edge Cases / States

- Direct URL/ID guessing across orgs (TEN-09): always resolves to the generic "Not Found" state described above, never a distinct "Forbidden — belongs to another org" message.
- Missing/unresolved `org_id` on a request (TEN-17): client never allows a "no active org" request to go out — if the switcher hasn't resolved an active org yet, dependent screens show their loading state rather than firing data calls.
- User removed from an org they currently have active (e.g., an Org Admin revokes membership while the user is mid-session): next request scoped to that org_id fails; client should treat this like the cross-tenant denial above and bounce the user to the switcher/dashboard of a remaining org (or Create Organization if none remain).
- User added to a second org while already logged in: switcher should reflect the new org on next load/poll of org memberships (not necessarily real-time — no WebSocket requirement here), so a manual refresh or next navigation picks it up.

## Real-Time/WebSocket Considerations

Tenancy scoping extends into the real-time layer: WebSocket subscriptions for incident timelines must be authorized per-org, and switching active organizations must disconnect/resubscribe sockets scoped to the newly active org only — this is enforced at the connection layer, but the UI should visibly reflect it by not showing any "live" indicator for a previous org's incidents after a switch.
