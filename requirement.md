# IncidentIQ — Requirements

## 1. Overview

**Problem statement:** When a production system goes down, engineering teams need to coordinate responders, understand what's broken, communicate updates, track resolution tasks, and document what happened.

**Product:** IncidentIQ is a polished, modern SaaS incident management and response command centre for engineering teams, providing a unified workflow for declaring, responding to, communicating about, and documenting production incidents.

**Project scope note:** This is an eval/portfolio project. Requirements focus on the product feature set only — no billing/subscription plans and no deployment/infra requirements are in scope.

## 2. Tenancy Model

- Multi-tenant SaaS: multiple organizations can sign up independently.
- Each organization's data (users, incidents, tasks, postmortems) is isolated from other organizations.
- A user belongs to one or more organizations; data access is always scoped by organization (`org_id`).

## 3. Roles & Permissions

Three roles, assigned per organization:

| Role | Permissions |
|---|---|
| **Org Admin** | Full control: manage org settings, invite/remove members, assign roles, manage all incidents |
| **Responder** | Declare incidents, join/manage incidents as responder, can be assigned as Incident Commander per-incident, create/update tasks, post timeline updates, write postmortems |
| **Viewer** | Read-only access to incidents, timelines, and the organization's status page |

## 4. Incident Lifecycle

### 4.1 Severity levels
Standard 4-tier scale, fixed (not customizable per org in MVP):
- **SEV1** — Critical / full outage
- **SEV2** — High impact
- **SEV3** — Moderate impact
- **SEV4** — Minor / cosmetic

### 4.2 Status states
Fixed lifecycle, in order:
1. **Investigating** — incident declared, cause unknown
2. **Identified** — root cause identified, fix in progress
3. **Monitoring** — fix applied, watching for recurrence
4. **Resolved** — incident closed

### 4.3 Incident creation
- Manual creation via in-app "Declare Incident" action (title, severity, affected service/component, description).
- A generic inbound webhook/API endpoint (e.g. `POST /api/incidents`) is available so external tools can create incidents programmatically. No vendor-specific connectors (Datadog, PagerDuty, etc.) are built in this scope.

### 4.4 Responder coordination
- Manual assignment only: an Incident Commander and responders are manually added to an incident from the organization's member list.
- No on-call scheduling, rotation, or automated escalation/paging engine in this scope.

## 5. Incident Timeline & Communication

- Each incident has a chronological timeline of status changes, responder actions, and manually posted updates (timestamped, attributed to the posting user).
- Timeline updates occur in real time: changes are pushed to all connected clients via **WebSockets** (no polling), so responders see the incident state live.
- **Status page:** a subset of updates (chosen by the responder when posting) can be published to a public/semi-public per-organization status page, visible without login, for external stakeholders/customers.

## 6. Task Tracking

- Each incident has an associated list of resolution tasks (action items).
- Each task has: title/description, assignee (an org member), status (`To Do` / `In Progress` / `Done`), and an optional due time.
- Tasks are scoped to a single incident (no cross-incident task board in this scope).

## 7. Postmortem / Documentation

- On resolution, a structured postmortem document is available per incident.
- The document auto-generates a draft from the incident's recorded timeline (key timestamps, status transitions, responders involved).
- The team edits the draft into a structured postmortem with sections: summary, root cause, impact, timeline, and follow-up action items for prevention.

## 8. Authentication

- Email/password signup and login.
- Session management via JWT.
- No social login (Google/GitHub) or enterprise SSO/SAML in this scope.

## 9. Tech Stack

| Layer | Choice |
|---|---|
| Frontend | React (with React Compiler) + TypeScript |
| Frontend styling | Tailwind CSS + shadcn/ui |
| Backend | FastAPI (Python) |
| Database | PostgreSQL — relational model for orgs/users/roles/incidents/tasks; JSONB columns for flexible content (postmortem sections, timeline event payloads); multi-tenancy via `org_id` scoping |
| Real-time transport | WebSockets (native FastAPI support) for live incident timeline/status updates |
| Auth | JWT-based (e.g. passlib + python-jose) |

## 10. Out of Scope (this phase)

- Billing/subscription plans and payment processing
- Deployment, hosting, and CI/CD requirements
- On-call scheduling and automated escalation/paging
- Vendor-specific monitoring integrations (Datadog, PagerDuty, Prometheus, etc.)
- Social login / enterprise SSO
- Custom/configurable severity levels or status workflows per organization
- Cross-incident task boards or project-management features
