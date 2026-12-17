# Incident Timeline & Communication — Design

## Purpose & Scope

This module is the live nerve-center of an incident: a single chronological, timestamped, attributed feed combining automatic status-change entries, responder actions, and manually posted free-text updates, pushed to every connected client over WebSockets with no polling — plus a per-organization public status page that surfaces only the subset of updates a responder explicitly chose to publish. The design must clearly distinguish "internal, full-detail timeline" from "external, curated status page," make the real-time nature of the feed visually obvious (so responders trust what they're seeing is current), and make the publish-to-status-page choice a deliberate, visible, per-update decision rather than an easy-to-miss checkbox.

## Key Screens/Views

1. **Incident Timeline (internal)** — the main tab on an incident's detail page; the live, full event feed.
2. **Post Update composer** — inline form within the timeline for posting a manual update, with the status-page publish toggle.
3. **Public Status Page** — unauthenticated, per-org page listing published updates across incidents.
4. **Status Page Admin view** (implicit, same as #1 with a "published" indicator) — how responders see which of their entries went public.

## Screen Details

### 1. Incident Timeline (internal)

**Layout:** A tab within the incident detail page (alongside Overview, Tasks, Postmortem). Reverse-chronological or chronological vertical feed (chronological — oldest at top, newest at bottom, consistent with "events as they happened" — with auto-scroll to the latest entry) of timeline entries. A sticky composer bar pinned at the bottom (or top, if reverse-chron) for posting new updates.

**Components:**
- `Timeline`/vertical list component: each entry is a row with a small icon indicating entry type (status-change = a colored dot matching the status Badge color; responder action = a person/user icon; manual update = a message/chat icon), timestamp (relative + exact on hover, e.g. "3m ago" / tooltip "14:32:05 UTC"), attribution (avatar + name), and content.
- Status-change entries render compactly, e.g. "Status changed from **Investigating** to **Identified**" with both status values shown as small Badges inline.
- Manual update entries render as a small `Card`-like block with the free text, and a small "Published to status page" `Badge`/icon on entries the author chose to publish.
- A "Live" indicator (small pulsing dot + "Live" label) near the tab header, confirming the WebSocket connection is active.
- Composer: `Textarea` + a `Switch`/`Checkbox` labeled "Publish to status page" (off by default — publishing is opt-in, not opt-out, matching the spec's framing of internal-by-default) + "Post update" `Button`.

**States:**
- Empty (new incident, no entries yet beyond auto-created "Incident declared" entry): never truly empty — at minimum the creation event exists, so no bare empty-state is needed, but a freshly-created incident shows just that single entry.
- Loading: skeleton timeline rows on first load of the incident page.
- Connection lost (WebSocket disconnected): "Live" indicator turns to a muted "Reconnecting…" state with a small spinner; timeline entries already loaded remain visible (not cleared), and on reconnect a brief refetch reconciles any entries missed during the gap.
- New entry arriving in real time: entry animates in (subtle slide/fade) at the appropriate position, and if the user has scrolled up to read history, a "New updates ↓" floating `Button` appears rather than forcibly auto-scrolling them away from what they're reading.
- Permission-restricted composer: Viewers see the full timeline feed but the composer bar is replaced with a muted note "Only Responders and Org Admins can post updates" — no textarea/button rendered at all (per TLC-11/ROLE-29).

### 2. Post Update Composer

**Layout:** Covered above as part of the Timeline screen — called out separately here because of its specific interaction detail: the publish-to-status-page `Switch` must sit directly adjacent to the "Post update" button with clear supporting text ("Visible on your public status page") so the decision is impossible to make accidentally.

**Components:** `Textarea`, `Switch` + label, `Button`, optional character-limit counter if the product wants to bound status-page update length for readability.

**States:**
- Empty text: Post button disabled until non-empty content is entered.
- Submitting: Button spinner, textarea disabled.
- Success: textarea clears, new entry appears at the top/bottom of the feed (both for the author locally and pushed via WebSocket to all other connected clients).
- Error (e.g., network failure): `Toast` "Couldn't post update — try again," textarea content preserved so the user doesn't lose what they typed.

### 3. Public Status Page

**Layout:** Standalone, unauthenticated route (e.g. `status.incidentiq.app/org-slug` or `/status/:orgSlug`), no app shell/nav — a clean, branded, read-only page. Org name/logo header, an overall health banner (e.g. "All systems operational" in green, or "Investigating an issue" in amber when incidents are active), then a list of incidents with published updates, most recent first.

**Components:**
- Overall-status `Banner` (color-coded: green/amber/red based on whether any active, non-Resolved incident has published updates)
- Per-incident `Card`: incident title, current status `Badge`, affected component, and a chronological list of only the published updates for that incident (plain timestamp + text, no internal responder-action noise)
- Resolved incidents move to a collapsed "Past incidents" section after some period, keeping the page focused on current state
- `EmptyState`: "No incidents to report" / "All systems operational" when there are no active incidents with published updates — the default, healthy state.

**States:**
- No published updates yet for an active incident (status changed but responder hasn't published anything): the incident can still optionally appear with just its status Badge and no update text, or be withheld entirely until a first update is published — recommend showing it with status only, since the status itself was not explicitly scoped as "publishable," but treating silence here is a product judgment call worth flagging; the safer, spec-literal choice is to show **only** explicitly published entries, meaning an incident with zero published updates would not appear on the status page at all.
- Loading: skeleton cards.
- Error (page fails to load): simple "Status page temporarily unavailable" message — this is a public page so error states should never resemble an internal app error or leak stack traces.

## Role-Based UI Differences

- **Org Admin & Responder:** Full internal timeline with the Post Update composer and the publish-to-status-page switch available.
- **Viewer:** Full internal timeline, read-only — sees all entries (status changes, responder actions, manual updates, including which were published) but no composer at all. Also has access to the public status page like anyone else (no login required, so this isn't really a "Viewer privilege" — it's open to all).
- **Unauthenticated/public:** Status page only, with no access to the internal timeline route (redirected/denied per the Tenancy/Auth modules' access-denied pattern) — internal-only entries (e.g., "responder joined incident") are structurally never sent to the status page, not merely hidden client-side.

## Key User Flows

**Posting an internal-only update:**
1. Responder types a free-text update in the composer, leaves "Publish to status page" off.
2. Submits; entry appears on the internal timeline attributed to them with a timestamp, pushed live to all other connected clients viewing that incident.
3. Entry does not appear on the public status page.

**Posting an update published to the status page:**
1. Responder types an update, toggles "Publish to status page" on.
2. Submits; entry appears on the internal timeline (with a "Published" indicator) AND on the organization's public status page under that incident.
3. External stakeholders viewing the status page (no login) see the new update appear — this can be near-real-time via the same push mechanism feeding the status page, or via the status page's own lighter refresh; either way, the public page should never show stale status for long if an incident is actively being communicated.

**Watching an incident live:**
1. Multiple responders open the same incident's timeline tab.
2. As each performs actions (joins incident, is assigned commander, posts updates) or the status changes, every connected client's timeline updates immediately without any manual refresh.

## Edge Cases / States (translated from test cases)

- Duplicate status-change entries (TLC-10): the UI should never offer a manual "log a status change" action distinct from the Incident Lifecycle module's actual status control — status-change entries are exclusively system-generated, so there's no compose affordance that could create a duplicate.
- Viewer attempting to post (TLC-11): composer is absent, not a disabled button with a denial toast.
- Client only receiving authorized pushes (TLC-16–18): if a user's active org/incident access changes mid-session (e.g., removed from org), their WebSocket subscription should be torn down and the timeline should show a "You no longer have access to this incident" state rather than silently freezing.
- Status page showing only published subset (TLC-19, 22–24, 27): the internal timeline's "Published" badge is the only UI tell distinguishing what's externally visible — this badge must be impossible to miss, since it's the sole safeguard communicating to responders what customers can see.
- Unauthenticated access to internal timeline (TLC-26): attempting the internal route without a session redirects to login (per Authentication design) rather than rendering a half-populated page.
- Reconnection after a dropped WebSocket: must reconcile missed entries (fetch-on-reconnect) rather than leaving a visible gap, since trust in the feed being complete is central to this module's purpose.

## Real-Time/WebSocket Considerations

This module is the primary owner of the real-time experience in the product:
- Every timeline entry (status change, responder action, manual update) is pushed to all clients subscribed to that incident's channel the instant it's recorded — no polling, per spec.
- The "Live" indicator and graceful reconnect/backfill behavior described above are essential UX, not optional polish — because the spec explicitly forbids polling, the UI must visibly communicate connection health so users aren't left wondering whether what they see is current.
- Subscriptions are scoped per-incident and implicitly per-org; navigating away from an incident or switching active organizations (see Tenancy Model design) must cleanly unsubscribe to avoid stale or cross-tenant updates leaking into the wrong view.
- The public status page may use a separate, lighter-weight real-time or short-interval mechanism (the spec's "no polling" requirement is scoped to the authenticated incident view; the public status page's own refresh strategy is not explicitly constrained) — but it should still feel timely, since it's the surface external customers judge the org's transparency by.
