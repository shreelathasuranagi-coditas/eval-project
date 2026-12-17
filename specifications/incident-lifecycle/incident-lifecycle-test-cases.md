# Incident Lifecycle — Test Cases

Derived from `incident-lifecycle/incident-lifecycle-spec.md` (Section 4 of the IncidentIQ requirements).

## 4.1 Severity Levels

| ID | Title | Preconditions | Steps | Expected Result | Priority |
|---|---|---|---|---|---|
| INC-01 | Create incident with severity SEV1 | User can declare incidents | 1. Declare incident<br>2. Set severity to SEV1<br>3. Submit | Incident is created with severity SEV1 (Critical / full outage) | High |
| INC-02 | Create incident with severity SEV2 | User can declare incidents | 1. Declare incident with severity SEV2<br>2. Submit | Incident is created with severity SEV2 (High impact) | High |
| INC-03 | Create incident with severity SEV3 | User can declare incidents | 1. Declare incident with severity SEV3<br>2. Submit | Incident is created with severity SEV3 (Moderate impact) | High |
| INC-04 | Create incident with severity SEV4 | User can declare incidents | 1. Declare incident with severity SEV4<br>2. Submit | Incident is created with severity SEV4 (Minor/cosmetic) | High |
| INC-05 | Reject incident creation with invalid/custom severity value | User can declare incidents | 1. Attempt to declare incident with severity outside SEV1–SEV4 (e.g. "SEV5" or "P1") | Creation is rejected; only SEV1–SEV4 are accepted | High |
| INC-06 | Severity can be changed after creation | Incident exists with an initial severity | 1. Open existing incident<br>2. Change severity from SEV3 to SEV1<br>3. Save | Severity is updated; change is recorded on the incident timeline | High |
| INC-07 | No organization-specific custom severity tiers are supported | None | 1. Attempt to configure or add a custom severity level for an organization | No capability exists to define custom/org-specific severity tiers | Medium |

## 4.2 Status States

| ID | Title | Preconditions | Steps | Expected Result | Priority |
|---|---|---|---|---|---|
| INC-08 | New incident starts in Investigating status | None | 1. Create an incident (manually or via API) | Incident status is "Investigating" | High |
| INC-09 | Status can progress Investigating → Identified | Incident in Investigating status | 1. Transition incident to Identified | Status updates to "Identified"; transition recorded as timestamped, attributed timeline entry | High |
| INC-10 | Status can progress Identified → Monitoring | Incident in Identified status | 1. Transition incident to Monitoring | Status updates to "Monitoring"; transition recorded on timeline | High |
| INC-11 | Status can progress Monitoring → Resolved | Incident in Monitoring status | 1. Transition incident to Resolved | Status updates to "Resolved"; incident is closed; transition recorded on timeline | High |
| INC-12 | Reaching Resolved makes postmortem document available | Incident transitioned to Resolved | 1. Transition incident to Resolved<br>2. Check for postmortem document availability | Structured postmortem document becomes available | Medium |
| INC-13 | Status cannot skip the fixed sequence (e.g. Investigating → Resolved directly) | Incident in Investigating status | 1. Attempt to set status directly to Resolved, bypassing Identified/Monitoring | Out-of-order transition is rejected / not supported, per fixed ordered sequence | Medium |
| INC-14 | No organization-specific/custom status workflow is supported | None | 1. Attempt to configure a custom status workflow for an organization | No capability exists to define custom status states/workflow | Medium |

## 4.3 Incident Creation

| ID | Title | Preconditions | Steps | Expected Result | Priority |
|---|---|---|---|---|---|
| INC-15 | Responder can manually declare an incident | Logged-in user has Responder role | 1. Use "Declare Incident" action<br>2. Fill Title, Severity, Affected service/component, Description<br>3. Submit | Incident is created in Investigating status, scoped to user's org | High |
| INC-16 | Org Admin can manually declare an incident | Logged-in user has Org Admin role | 1. Use "Declare Incident" action<br>2. Fill required fields<br>3. Submit | Incident is created in Investigating status, scoped to user's org | High |
| INC-17 | Viewer cannot declare an incident | Logged-in user has Viewer role | 1. Attempt to access/use "Declare Incident" action | Action is blocked/not available to Viewer | High |
| INC-18 | Declare Incident requires Title field | User has Responder/Org Admin role | 1. Attempt to submit "Declare Incident" without a Title | Submission is rejected; Title is required | High |
| INC-19 | Declare Incident requires Severity field | User has Responder/Org Admin role | 1. Attempt to submit "Declare Incident" without selecting Severity | Submission is rejected; Severity is required | High |
| INC-20 | Declare Incident requires Affected service/component field | User has Responder/Org Admin role | 1. Attempt to submit without Affected service/component | Submission is rejected; field is required | Medium |
| INC-21 | Declare Incident requires Description field | User has Responder/Org Admin role | 1. Attempt to submit without Description | Submission is rejected; field is required | Medium |
| INC-22 | Manually declared incident is scoped to declarer's organization | User belongs to Org A | 1. Declare incident as user in Org A | Incident's `org_id` equals Org A; not visible to other orgs | High |
| INC-23 | Incident created via POST /api/incidents starts in Investigating | External system has access to API | 1. Call `POST /api/incidents` with a valid generic payload | Incident is created with status Investigating, follows same lifecycle as manual creation | High |
| INC-24 | API-created incident supports same severity scale | External system calling API | 1. Call `POST /api/incidents` with severity set to one of SEV1–SEV4 | Incident is created with the specified severity | High |
| INC-25 | API endpoint is generic, not tied to a specific external system | API available | 1. Call `POST /api/incidents` from an arbitrary/generic external tool with the standard payload shape | Incident is created successfully regardless of caller identity/tooling | Medium |
| INC-26 | No vendor-specific connectors exist (e.g., Datadog, PagerDuty, Prometheus) | None | 1. Search for a pre-built Datadog/PagerDuty/Prometheus integration/connector | No vendor-specific connector exists; only the generic API endpoint is available | Medium |
| INC-27 | Incidents are never visible across organizations | Incidents exist in Org A and Org B | 1. Log in as a user in Org B<br>2. Attempt to view an incident created in Org A | Incident from Org A is not visible/accessible to Org B user | High |

## 4.4 Responder Coordination

| ID | Title | Preconditions | Steps | Expected Result | Priority |
|---|---|---|---|---|---|
| INC-28 | Responder can be manually assigned as Incident Commander | Incident exists; a user with Responder role is an org member | 1. From within the incident, select a Responder-role member<br>2. Assign as Incident Commander | Member is assigned as Incident Commander on that incident | High |
| INC-29 | Any number of responders can be manually added to an incident | Incident exists | 1. From within the incident, add multiple org members as responders | All selected members are added as responders to the incident | High |
| INC-30 | Responder assignment is selected from organization member list only | Incident exists | 1. Attempt to assign a responder/IC | Only existing organization members are selectable (no external invite in this flow) | Medium |
| INC-31 | Declarer or Org Admin can perform assignment | Incident exists; actor is declarer or Org Admin | 1. As the declarer (or an Org Admin), assign Incident Commander/responders | Assignment succeeds as an explicit manual action | Medium |
| INC-32 | No automatic assignment occurs on incident creation | New incident created | 1. Create a new incident and observe responder/IC fields | No Incident Commander or responders are auto-assigned; fields remain empty until manually set | High |
| INC-33 | No on-call scheduling feature exists | None | 1. Search product for on-call schedule configuration | No on-call scheduling capability exists | Medium |
| INC-34 | No rotation management feature exists | None | 1. Search product for rotation management configuration | No rotation management capability exists | Medium |
| INC-35 | No automated escalation/paging occurs | Incident exists, unassigned | 1. Leave an incident unassigned for a period of time | No automatic escalation or paging notification is triggered | Medium |
