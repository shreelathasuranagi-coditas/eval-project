# Incident Timeline & Communication

> Module specification derived from Section 5 "Incident Timeline & Communication" of the IncidentIQ product requirements (`requirement.md`).

## Overview

The Incident Timeline & Communication module is responsible for recording everything that happens during an incident's life and for communicating that information, in real time, to the right audiences:

1. **Timeline** — a chronological, timestamped, attributed record of status changes, responder actions, and manually posted updates for an incident.
2. **Real-time delivery** — timeline changes are pushed live to connected clients over WebSockets, with no polling.
3. **Status page** — a per-organization, public/semi-public page that surfaces a curated subset of updates to external stakeholders without requiring login.

This module consumes lifecycle events produced by the Incident Lifecycle module (status transitions, declarations) and responder activity, and it feeds the auto-generated draft used by the Postmortem / Documentation module.

---

## 5.1 Incident Timeline

Each incident maintains a single **chronological timeline** composed of entries drawn from three sources:

| Entry Source | Description |
|---|---|
| **Status changes** | Automatically recorded whenever the incident's status transitions (e.g., Investigating → Identified). |
| **Responder actions** | Actions taken by responders while working the incident (e.g., joining the incident, being assigned as Incident Commander). |
| **Manually posted updates** | Free-text updates a responder chooses to post to the timeline to communicate progress or findings. |

**Properties of every timeline entry:**

| Property | Description |
|---|---|
| **Timestamp** | The exact time the entry was recorded. |
| **Attribution** | The user who posted the update or performed the action is recorded against the entry. |
| **Chronological order** | Entries are always displayed/stored in the order they occurred. |

**Rules:**
- The timeline is the single source of truth for "what happened and when" on an incident.
- Every status transition defined in the Incident Lifecycle module (Investigating, Identified, Monitoring, Resolved) produces a corresponding timeline entry automatically — responders do not need to manually log status changes.
- Manual updates are authored by responders and are attributed to the posting user.
- The recorded timeline (key timestamps, status transitions, responders involved) is the data source used to auto-generate the postmortem draft once an incident is resolved.

---

## 5.2 Real-Time Delivery

Timeline updates are communicated to clients **in real time**:

| Aspect | Requirement |
|---|---|
| **Transport** | WebSockets (native FastAPI support, per the product's tech stack). |
| **Delivery model** | Push — changes are pushed to all connected clients as they happen. |
| **Polling** | Explicitly **not used** — clients do not need to repeatedly request updates. |
| **Effect** | Responders viewing an incident see its state (status, new timeline entries) update live, without a page refresh or manual action. |

**Rules:**
- Any timeline entry (status change, responder action, or manual update) is pushed to all clients currently connected to that incident's view at the moment it is recorded.
- The real-time channel is scoped to the incident (and implicitly to the organization, consistent with the multi-tenant data isolation model) — a client only receives pushes for incidents it is authorized to view.

---

## 5.3 Status Page

Each organization has a **status page** used to communicate incident information to external stakeholders and customers.

| Aspect | Requirement |
|---|---|
| **Scope** | Per-organization — each organization has its own status page. |
| **Visibility** | Public/semi-public — viewable **without login**. |
| **Content** | A **subset** of timeline updates — not the full internal timeline. |
| **Selection mechanism** | The responder **chooses**, at the time of posting an update, whether that update is published to the status page. |
| **Audience** | External stakeholders/customers, as distinct from internal responders/viewers who use the full in-app timeline. |

**Rules:**
- Not every timeline entry is visible on the status page by default — publication is an explicit, per-update choice made by the responder.
- Because the status page is visible without authentication, it must only ever surface the updates a responder has explicitly marked for publication — internal-only timeline entries (e.g., responder actions not flagged for publication) must never leak to the status page.
- The status page is distinct from the internal, full incident timeline available to authenticated org members (Org Admins, Responders, and Viewers per the Roles & Permissions model).

---

## Summary Table

| Capability | In Scope | Notes |
|---|---|---|
| Timeline | Chronological record of status changes, responder actions, manual updates | Timestamped and attributed to the posting user |
| Real-time delivery | WebSocket push to all connected clients | No polling |
| Status page | Public/semi-public, per-organization, no login required | Shows only the subset of updates a responder chose to publish |

---

## Related Modules

- **Incident Lifecycle** — status transitions (Investigating → Identified → Monitoring → Resolved) and incident creation events are the primary automatic source of timeline entries.
- **Roles & Permissions** — Responders and Org Admins can post timeline updates; Viewers have read-only access to incidents, timelines, and the organization's status page.
- **Postmortem / Documentation** — the recorded timeline is used to auto-generate the draft postmortem (key timestamps, status transitions, responders involved) once an incident is resolved.
