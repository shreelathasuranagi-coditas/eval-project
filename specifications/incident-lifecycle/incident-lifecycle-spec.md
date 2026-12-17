# Incident Lifecycle

> Module specification derived from Section 4 "Incident Lifecycle" of the IncidentIQ product requirements (`requirement.md`).

## Overview

The Incident Lifecycle module defines how a production incident is classified, declared, and staffed within IncidentIQ. It covers four areas:

1. **Severity levels** — a fixed 4-tier scale used to classify incident impact.
2. **Status states** — a fixed, ordered set of states an incident moves through from declaration to closure.
3. **Incident creation** — the mechanisms by which an incident record comes into existence (manual action or inbound API call).
4. **Responder coordination** — how an Incident Commander and responders are attached to an incident.

All incident data is scoped to a single organization (`org_id`); incidents are never shared or visible across organizations. This module does not cover timeline/communication behavior (see the Incident Timeline & Communication spec), task tracking, or postmortems — those are separate modules.

---

## 4.1 Severity Levels

Incidents are classified using a standard, fixed 4-tier severity scale. Severity levels are **not customizable per organization** in this scope (MVP) — every organization uses the same four levels with the same meaning.

| Severity | Label | Meaning |
|---|---|---|
| **SEV1** | Critical / full outage | The most severe classification; a complete outage of the system or a critical capability. |
| **SEV2** | High impact | Significant degradation or partial outage affecting a large portion of users or functionality. |
| **SEV3** | Moderate impact | Limited or partial impact affecting a subset of users or a non-critical capability. |
| **SEV4** | Minor / cosmetic | Low-impact or cosmetic issue with negligible effect on users or operations. |

**Rules:**
- Severity is set at incident creation time (manual declaration or via the inbound API).
- Severity is one of exactly these four fixed values — no custom or organization-defined severity tiers are supported.
- Severity may be changed over the life of the incident as understanding of impact evolves (e.g., re-classified from SEV3 to SEV1 once scope is better understood); such changes are recorded on the incident's timeline (see Timeline & Communication spec).

---

## 4.2 Status States

Every incident follows a **fixed lifecycle** of four statuses, which occur **in order**:

| Order | Status | Meaning |
|---|---|---|
| 1 | **Investigating** | Incident has been declared; the cause is not yet known. This is the initial status for every new incident. |
| 2 | **Identified** | Root cause has been identified; a fix is in progress. |
| 3 | **Monitoring** | A fix has been applied; the team is watching for recurrence. |
| 4 | **Resolved** | The incident is closed. |

**Rules:**
- A newly created incident (whether declared manually or via the inbound API) always starts in **Investigating** status.
- Status progression follows this fixed sequence — no organization-specific or customizable status workflows are supported in this scope.
- Each status transition is recorded as a timestamped, attributed entry on the incident's timeline.
- Reaching **Resolved** closes the incident and makes the structured postmortem document available (see the Postmortem / Documentation module).

---

## 4.3 Incident Creation

Incidents can be created through exactly two mechanisms:

### A. Manual creation — "Declare Incident" action

- Performed in-app via a **"Declare Incident"** action, available to users with the **Responder** or **Org Admin** role.
- Required input fields at creation:

| Field | Description |
|---|---|
| **Title** | A short, human-readable name for the incident. |
| **Severity** | One of SEV1–SEV4 (see Section 4.1). |
| **Affected service/component** | The system/service/component impacted by the incident. |
| **Description** | Free-text explanation of the incident. |

- On submission, the incident is created in **Investigating** status, scoped to the declaring user's organization (`org_id`).

### B. Inbound webhook / API creation

- A generic inbound webhook/API endpoint is available so external tools can create incidents programmatically:

```
POST /api/incidents
```

- This endpoint is **generic** — it accepts a standard payload shape and is not tied to any particular external system.
- **Out of scope:** vendor-specific connectors (e.g., Datadog, PagerDuty, Prometheus, etc.) are explicitly **not** built in this scope. Any external tool that wants to open an incident must call the generic endpoint itself; IncidentIQ does not ship pre-built integrations.
- Incidents created via this endpoint follow the same lifecycle as manually declared incidents (start in **Investigating**, subject to the same status progression and severity scale).

---

## 4.4 Responder Coordination

Responder coordination is **manual only** in this scope.

- An **Incident Commander** and any number of **responders** are manually added to an incident by selecting from the organization's member list.
- Any org member with the **Responder** role can be assigned as Incident Commander on a per-incident basis (per Section 3, Roles & Permissions: "can be assigned as Incident Commander per-incident").
- Assignment is an explicit action taken by someone working the incident (e.g., the declarer or an Org Admin) — there is no automatic assignment.

**Explicitly out of scope for this module:**
- No on-call scheduling.
- No rotation management.
- No automated escalation or paging engine.

All responder assignment is a deliberate, manual step performed from within the incident; IncidentIQ does not determine who should be paged or notify anyone automatically based on schedules or rotations.

---

## Summary Table

| Capability | In Scope | Out of Scope |
|---|---|---|
| Severity | Fixed SEV1–SEV4 scale | Custom/configurable severity levels per org |
| Status | Fixed order: Investigating → Identified → Monitoring → Resolved | Custom/configurable status workflows per org |
| Creation | Manual "Declare Incident"; generic `POST /api/incidents` webhook/API | Vendor-specific connectors (Datadog, PagerDuty, Prometheus, etc.) |
| Responder coordination | Manual assignment of Incident Commander & responders from org member list | On-call scheduling, rotation, automated escalation/paging |

---

## Related Modules

- **Incident Timeline & Communication** — records status transitions, responder actions, and manual updates generated by this module's lifecycle events.
- **Roles & Permissions** — governs who may declare incidents and be assigned as Incident Commander/responder.
- **Postmortem / Documentation** — triggered once an incident reaches **Resolved** status.
