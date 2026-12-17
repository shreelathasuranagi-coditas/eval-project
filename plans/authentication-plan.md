# Authentication — Implementation Plan

Source: `specifications/authentication/authentication-spec.md`, `authentication-test-cases.md`, `designs/authentication/authentication-design.md`, `requirement.md` (Sections 8, 9), and `tenancy-model-plan.md` / `roles-permissions-plan.md` (the `users`/`memberships` tables this module depends on).

## 1. Overview

Authentication is the front door to IncidentIQ: minimal, deliberate email/password signup and login with JWT-based session management — no social login, no enterprise SSO/SAML. It establishes "who is this user," after which the tenancy model and role layer take over to determine which organizations and permissions apply. Because this is a tool opened mid-incident, the module is designed for speed and precise (non-generic) error feedback rather than complex auth flows.

## 2. Data Model / Database Schema

### `users`
| Column | Type | Constraints |
|---|---|---|
| `id` | `UUID` | PK, default `gen_random_uuid()` |
| `email` | `TEXT` | NOT NULL, UNIQUE (case-insensitive — store lowercased, enforce via `CITEXT` or a lowercasing trigger/application-level normalization) |
| `password_hash` | `TEXT` | NOT NULL — bcrypt hash via `passlib` (never plaintext, never reversible) |
| `created_at` | `TIMESTAMPTZ` | NOT NULL, default `now()` |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL, default `now()` |

- No `org_id` on `users` — a user is tenant-independent; org association is entirely via the `memberships` table (tenancy-model-plan.md), consistent with "a user belongs to one or more organizations."
- Index: `UNIQUE` on `email` doubles as the lookup index for login (`WHERE email = :email`).
- No password-reset table/columns in this phase ("Forgot password" is explicitly out of scope per design doc).
- No refresh-token table in MVP: JWTs are short-lived access tokens issued on login with expiry (`exp` claim); re-authentication on expiry is handled via the Session-Expired modal rather than a refresh-token rotation scheme (keeps scope minimal, consistent with "no SSO/refresh infrastructure" not being requested). This is a simplifying implementation choice — flagged as such, not a literal spec requirement.

## 3. Backend Implementation (FastAPI)

### Password hashing
```python
from passlib.context import CryptContext
pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")
# pwd_context.hash(password) on signup; pwd_context.verify(password, user.password_hash) on login
```

### JWT issuance/validation
```python
from jose import jwt, JWTError
from datetime import datetime, timedelta

ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_MINUTES = 60  # tunable

def create_access_token(user_id: UUID) -> str:
    payload = {"sub": str(user_id), "exp": datetime.utcnow() + timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES)}
    return jwt.encode(payload, SECRET_KEY, algorithm=ALGORITHM)

def get_current_user(token: str = Depends(oauth2_scheme), db = Depends(get_db)) -> User:
    try:
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        user_id = payload.get("sub")
    except JWTError:
        raise HTTPException(status_code=401, detail="Could not validate credentials")
    user = db.query(User).get(user_id)
    if user is None:
        raise HTTPException(status_code=401, detail="Could not validate credentials")
    return user
```
- `oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/api/auth/login")` (or a custom bearer scheme reading from an httpOnly cookie, per the frontend storage decision below) used as the FastAPI dependency wired into every protected router.
- `get_current_user` is the single foundational dependency `get_active_membership` (tenancy-model-plan.md) builds on.

### Endpoints
| Method | Path | Request | Response | Notes |
|---|---|---|---|---|
| `POST` | `/api/auth/signup` | `{email, password}` | `201 {user: {id, email}, access_token, token_type: "bearer"}` | Hashes password via passlib; auto-login on success (issues JWT immediately) per design's recommended fast-path. Validates email format + non-empty password server-side (AUTH-04) in addition to client-side checks. |
| `POST` | `/api/auth/login` | `{email, password}` | `200 {access_token, token_type: "bearer"}` | Looks up by email, verifies hash; **identical generic error** for unknown email and wrong password (`401 {"detail": "Invalid email or password"}`) to avoid user enumeration (AUTH-05/06, per design). |
| `GET` | `/api/auth/me` | — (JWT) | `200 {id, email, organizations: [{org_id, name, role}]}` | Convenience endpoint for the frontend to resolve `OrgContext` right after obtaining a token; organizations list sourced by joining `memberships` (tenancy-model-plan.md) — this is the data that drives the 0/1/2+-org redirect logic. |

### Error cases (from authentication-test-cases.md)
- AUTH-03: signup with an email already in `users` → `409 {"detail": "An account with this email already exists."}` (distinct, actionable message per design — not generic).
- AUTH-04: missing/blank email or password in signup body → `422` via Pydantic field validation (`EmailStr`, `min_length=1` or a password-policy `min_length`) before touching the DB.
- AUTH-05/06: wrong password or unknown email on login → `401`, same generic message both times (handled by a single code path: look up user, if not found OR hash doesn't verify, raise the same exception — never a different message/status for "user not found" vs "bad password").
- AUTH-07: password never returned in any response body, never logged; only `password_hash` persisted (passlib bcrypt).
- AUTH-09/10: valid login issues JWT; valid JWT on protected endpoint via `get_current_user` succeeds.
- AUTH-11/12/13: missing, malformed/tampered, or expired JWT → `401` uniformly from `get_current_user`'s `except JWTError` branch (`python-jose` raises `ExpiredSignatureError`/`JWTError` for both expired and tampered tokens, caught by the same handler) — client distinguishes "no token" (never logged in) from "401 on a previously-ok route" (session expired) purely by its own client-side state, not by a different server error shape.
- AUTH-14-17: no social-login or SSO/SAML endpoints exist in the router at all — not stubbed, not disabled; absence is itself the implementation.

## 4. Frontend Implementation (React + TS + Tailwind + shadcn/ui)

### Pages
Reference screens: `designs/screens/signup.html`, `designs/screens/login.html`, `designs/screens/org-selector.html`.

- **Sign Up** (`routes/signup.tsx`): centered `Card` (max-width ~400px), `Input` (email), `Input` (password, show/hide toggle `Button`), muted password-requirements hint text, full-width primary `Button` ("Create account") with `Spinner` + "Creating account…" while submitting, destructive `Alert` above the form for server errors, inline field errors below each `Input`. Footer link to `/login`.
- **Log In** (`routes/login.tsx`): same `Card` shell; email + password `Input`s, primary `Button` ("Log in"); single generic destructive `Alert` ("Invalid email or password.") for AUTH-05/06; distinct `Alert` for 5xx/network failure ("Something went wrong — please try again") so infra failures aren't confused with bad credentials, per design. No "Forgot password" link (intentionally omitted, not a dead link). Footer link to `/signup`.
- **Org Selector** (`routes/org-selector.tsx`, shown post-login only when `GET /api/auth/me` returns 2+ organizations): vertical list of `Card`/row items, org name + role `Badge` (color-coded per Roles & Permissions module's `RoleBadge`), clicking sets `OrgContext.activeOrgId` and navigates to that org's dashboard. Defensive empty-state `Alert` if `organizations` is ever empty (shouldn't occur for an authenticated user).
- **Session-Expired Modal** (`components/session-expired-modal.tsx`, global, mounted once in the app shell): non-dismissible shadcn `Dialog`, title "Your session has expired," body copy, primary `Button` "Log in again" → navigates to `/login` preserving `returnTo` (current route) in state/query param so the user lands back where they were after re-auth.

### State management & API integration
- A thin `AuthContext`/`useAuth()` hook holds `{user, accessToken, status}`; token storage: httpOnly cookie is preferred (per design's "httpOnly cookie or secure storage") to avoid XSS exposure — if the backend sets the cookie directly on `/api/auth/login`/`/signup` responses, the frontend never touches the raw token string at all, simplifying the client.
- A shared API client (e.g. a thin `fetch`/`axios` wrapper) centrally intercepts `401` responses on any authenticated call:
  - If the user currently believes they're logged in (`AuthContext.status === 'authenticated'`) → opens the Session-Expired modal in place, keeping the underlying page rendered behind the overlay (per design — not a hard navigation).
  - If the user was never authenticated (fresh protected-route hit with no session) → redirect straight to `/login` (AUTH-11 — "You need to log in to view this page" toast), no modal needed since there's no prior context to preserve.
- Post-login/signup redirect logic (in `AuthContext`'s login handler): call `GET /api/auth/me` → `organizations.length === 0` → Create Organization screen (tenancy-model-plan.md) → `=== 1` → that org's dashboard directly → `>= 2` → Org Selector.
- Form validation: client-side required-field + email-format checks block submission before any network call (AUTH-04 mirrored client-side for UX, re-validated server-side as the authoritative check); password field uses a show/hide toggle icon button per design, no client-side password-strength blocking beyond a hint (spec doesn't mandate a policy).
- Route guards: a top-level `RequireAuth` wrapper component redirects unauthenticated users to `/login`; once authenticated, nested routes additionally require an active `org_id` (delegated to `OrgContext`/tenancy module) before rendering org-scoped screens.
- WebSocket integration point: the JWT (or the session cookie) obtained here is the credential presented when the client opens the incident-timeline WebSocket connection (owned by another module); if the socket handshake is rejected for an expired/invalid token, the client surfaces the same Session-Expired modal rather than a silent connection failure, per design.

## 5. Key Edge Cases / Test Scenarios

- AUTH-01/02: valid signup followed by a successful subsequent login (verifies the hash round-trips correctly).
- AUTH-03: duplicate-email signup shows the specific `Alert` with a "Log In" link, not a generic error.
- AUTH-04: blank email or password blocked both client-side (inline, pre-network) and server-side (422).
- AUTH-05/06: both failure modes (wrong password, unknown email) render the exact same `Alert` copy and HTTP status — verified by a test that asserts response-body equality between the two cases.
- AUTH-07: a repository/DB inspection test confirms `password_hash` is a bcrypt digest, never the raw password, and that no endpoint response ever includes `password` or `password_hash`.
- AUTH-08: after login, `GET /api/auth/me`'s `organizations` array correctly reflects the user's `memberships` rows (cross-checked against tenancy-model-plan.md's schema).
- AUTH-09/10: successful login returns a usable JWT; that JWT, presented on a protected route, succeeds.
- AUTH-11/12/13: no token, tampered token, and expired token all produce 401 uniformly; an expired-token call against a WebSocket upgrade is also exercised (coordinate test with the real-time module).
- AUTH-14-17: a route/endpoint inventory check (e.g. in CI or a design review) confirms no `/api/auth/google`, `/api/auth/github`, `/api/auth/saml*` or equivalent UI button exists.

## 6. Dependencies on Other Modules

- **Tenancy Model**: this module owns the `users` table only; `GET /api/auth/me`'s organization list and the post-login redirect logic both read from the `memberships` table defined in `plans/tenancy-model-plan.md`. The Org Selector and Create-Organization screens it redirects into are implemented by that module, not this one.
- **Roles & Permissions**: the role `Badge` shown per-org in the Org Selector is sourced from `memberships.role`, whose enum and `RoleBadge` component are owned by `plans/roles-permissions-plan.md` — this module only consumes that value for display, it does not define or validate it.
- Downstream, every other module's protected endpoints/pages depend on this module's `get_current_user` FastAPI dependency and `AuthContext`/`RequireAuth` frontend primitives as their base layer before any org- or role-scoping is applied.
