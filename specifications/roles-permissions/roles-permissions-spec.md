# Roles & Permissions

## Overview

IncidentIQ enforces role-based access control within each organization. This specification is sourced directly from Section 3, "Roles & Permissions," of the IncidentIQ requirements document, and defines the three roles available, each assigned on a per-organization basis, along with their exact permissions.

## 1. Role Assignment Model

- There are **three roles** defined in IncidentIQ: **Org Admin**, **Responder**, and **Viewer**.
- Roles are **assigned per organization** — a user's role is scoped to the specific organization they belong to, consistent with the tenancy model where a user may belong to one or more organizations.

## 2. Roles & Permissions Table

| Role | Permissions |
|---|---|
| **Org Admin** | Full control: manage org settings, invite/remove members, assign roles, manage all incidents |
| **Responder** | Declare incidents, join/manage incidents as responder, can be assigned as Incident Commander per-incident, create/update tasks, post timeline updates, write postmortems |
| **Viewer** | Read-only access to incidents, timelines, and the organization's status page |

## 3. Role Details

### 3.1 Org Admin

Full control over the organization, including:
- Manage org settings
- Invite/remove members
- Assign roles
- Manage all incidents

### 3.2 Responder

Operational, incident-handling role with the following permissions:
- Declare incidents
- Join/manage incidents as responder
- Can be assigned as Incident Commander on a per-incident basis
- Create/update tasks
- Post timeline updates
- Write postmortems

### 3.3 Viewer

Read-only role with the following permissions:
- View incidents
- View timelines
- View the organization's status page

No create, update, or management permissions are granted to the Viewer role.

## 4. Summary

| Aspect | Detail |
|---|---|
| **Total roles** | 3 (Org Admin, Responder, Viewer) |
| **Assignment scope** | Per organization |
| **Highest-privilege role** | Org Admin |
| **Incident-handling role** | Responder |
| **Read-only role** | Viewer |
