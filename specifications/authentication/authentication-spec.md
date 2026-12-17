# Authentication

## Overview

The Authentication module governs how users sign up for and log into IncidentIQ. In this phase, authentication is deliberately minimal: email/password credentials with JWT-based session management. No social login providers and no enterprise SSO/SAML are included.

This specification is derived strictly from Section 8 ("Authentication") of the IncidentIQ requirements document, read together with the tenancy model (Section 2), roles (Section 3), and tech stack (Section 9) that define the surrounding context for authentication.

## Goals

- Allow users to sign up and log in using an email address and password.
- Manage authenticated sessions using JWTs.

## Non-Goals (Out of Scope)

- Social login (e.g., Google, GitHub).
- Enterprise SSO / SAML.

## 1. Signup and Login

| Capability | Description |
|---|---|
| Signup | Users sign up with an email address and password. |
| Login | Users log in with their email address and password. |

Authentication is the entry point into the multi-tenant system described in Section 2: a user belongs to one or more organizations, and all subsequent data access is scoped by organization (`org_id`). Once authenticated, a user's role within each organization (Org Admin, Responder, or Viewer, per Section 3) governs what they can do.

## 2. Session Management

| Aspect | Rule |
|---|---|
| Mechanism | Session management is handled via **JWT** (JSON Web Tokens). |
| Reference implementation | The tech stack (Section 9) identifies the auth layer as JWT-based, e.g. using `passlib` (password hashing) and `python-jose` (JWT handling) within the FastAPI backend. |

## 3. Explicitly Out of Scope

Per Section 8 and reaffirmed in Section 10 of the requirements:

- **No social login** — no "Sign in with Google" or "Sign in with GitHub" (or any other third-party identity provider).
- **No enterprise SSO/SAML** — no SAML-based single sign-on integration for organizations.

## Summary Table

| Capability | In Scope |
|---|---|
| Email/password signup | Yes |
| Email/password login | Yes |
| JWT-based session management | Yes |
| Social login (Google/GitHub) | No |
| Enterprise SSO / SAML | No |
