# Tenancy Model

## Overview

IncidentIQ is a **multi-tenant SaaS** incident management and response command centre for engineering teams. The tenancy model defines how multiple independent customer organizations share the same application instance while keeping their data fully isolated from one another. This specification is sourced directly from Section 2, "Tenancy Model," of the IncidentIQ requirements document.

## 1. Multi-Tenant SaaS Model

- IncidentIQ operates as a multi-tenant SaaS product.
- Multiple organizations can sign up for the product independently of one another.
- Each organization represents a distinct tenant within the shared application.

## 2. Per-Organization Data Isolation

Each organization's data is isolated from the data of every other organization. The following data categories are explicitly in scope for isolation:

| Data Category | Isolation Requirement |
|---|---|
| **Users** | Each organization's user/member records are isolated from other organizations. |
| **Incidents** | Each organization's declared incidents are isolated from other organizations. |
| **Tasks** | Each organization's resolution tasks are isolated from other organizations. |
| **Postmortems** | Each organization's postmortem documents are isolated from other organizations. |

No organization can view, access, or otherwise interact with another organization's users, incidents, tasks, or postmortems.

## 3. User-to-Organization Relationship

- A user belongs to **one or more organizations**.
- This means the same user account can be associated with multiple organizations (a many-to-many relationship between users and organizations), rather than being permanently bound to a single organization.

## 4. Organization-Scoped Data Access (`org_id`)

- Data access within IncidentIQ is **always scoped by organization**, using an organization identifier (`org_id`).
- Every data access operation must be constrained to the organization context relevant to the request, ensuring that isolation between tenants is consistently enforced across the system.

## 5. Summary

| Aspect | Detail |
|---|---|
| **Model** | Multi-tenant SaaS |
| **Tenant unit** | Organization |
| **Isolated entities** | Users, incidents, tasks, postmortems |
| **User membership** | A user may belong to one or more organizations |
| **Access scoping mechanism** | `org_id` |
