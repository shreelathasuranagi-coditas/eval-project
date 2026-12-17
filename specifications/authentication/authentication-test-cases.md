# Authentication — Test Cases

Derived from `authentication/authentication-spec.md` (Section 8 of the IncidentIQ requirements, read with Sections 2, 3, 9).

## 1. Signup and Login

| ID | Title | Preconditions | Steps | Expected Result | Priority |
|---|---|---|---|---|---|
| AUTH-01 | Signup with valid email and password | No account exists for the email | 1. Navigate to signup<br>2. Enter valid email and password<br>3. Submit | Account is created successfully; user can subsequently log in | High |
| AUTH-02 | Login with valid email and password | User account already exists | 1. Navigate to login<br>2. Enter correct email and password<br>3. Submit | User is authenticated and a session is established | High |
| AUTH-03 | Signup rejects duplicate email | Account already exists for the email | 1. Attempt signup with an email already registered<br>2. Submit | Signup is rejected with an appropriate error; no duplicate account is created | High |
| AUTH-04 | Signup rejects missing email or password | None | 1. Submit signup form with email blank, or with password blank | Signup is rejected; validation error returned | Medium |
| AUTH-05 | Login rejects incorrect password | User account exists | 1. Enter valid email with incorrect password<br>2. Submit | Login is rejected; user is not authenticated | High |
| AUTH-06 | Login rejects unknown email | No account exists for the email | 1. Enter unregistered email and any password<br>2. Submit | Login is rejected; user is not authenticated | High |
| AUTH-07 | Password is not stored/transmitted in plaintext | Account created | 1. Inspect stored credential / stack reference (passlib hashing per spec) | Password is hashed, not stored in plaintext | High |
| AUTH-08 | Authenticated user is linked to org membership | User signed up/logged in | 1. Log in as a user belonging to one or more organizations | Post-login, user's access is scoped by `org_id` per the tenancy model | Medium |

## 2. Session Management

| ID | Title | Preconditions | Steps | Expected Result | Priority |
|---|---|---|---|---|---|
| AUTH-09 | Successful login issues a JWT session token | User has valid credentials | 1. Log in with valid credentials | A JWT is issued and returned to the client for session management | High |
| AUTH-10 | Authenticated requests accepted with valid JWT | User has a valid JWT from login | 1. Call a protected endpoint with the valid JWT in the request | Request is authorized and processed | High |
| AUTH-11 | Requests rejected without a JWT | None | 1. Call a protected endpoint with no token present | Request is rejected (unauthorized) | High |
| AUTH-12 | Requests rejected with invalid/malformed JWT | None | 1. Call a protected endpoint with a tampered/invalid JWT | Request is rejected (unauthorized) | High |
| AUTH-13 | Requests rejected with expired JWT | A previously issued JWT has expired | 1. Call a protected endpoint using the expired token | Request is rejected; user must re-authenticate | Medium |

## 3. Explicitly Out of Scope

| ID | Title | Preconditions | Steps | Expected Result | Priority |
|---|---|---|---|---|---|
| AUTH-14 | Social login (Google) is not offered | None | 1. Inspect signup/login UI and API for a "Sign in with Google" option | No social login option/endpoint exists | Medium |
| AUTH-15 | Social login (GitHub) is not offered | None | 1. Inspect signup/login UI and API for a "Sign in with GitHub" option | No social login option/endpoint exists | Medium |
| AUTH-16 | No other third-party identity provider login is offered | None | 1. Inspect signup/login flows for any third-party IdP integration | No third-party identity provider login exists | Low |
| AUTH-17 | Enterprise SSO/SAML is not supported | None | 1. Attempt to locate/configure a SAML-based SSO integration for an organization | No SAML/SSO configuration or login path exists | Medium |
