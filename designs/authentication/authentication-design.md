# Authentication — Design

## Purpose & Scope

Authentication is the front door to IncidentIQ: email/password signup and login with JWT-based sessions, nothing else (no social login, no SSO). Because every other module depends on "who is this user and which orgs do they belong to," the design goal here is to get a responder from a cold link to an authenticated, org-scoped session as fast and unambiguously as possible — this is a tool people open while something is on fire, so the auth screens must be fast, low-friction, and give precise, non-generic error feedback (wrong password vs. unknown email vs. duplicate signup) rather than bouncing users around.

## Key Screens/Views

1. **Sign Up** — create a new account with email + password.
2. **Log In** — authenticate an existing account.
3. **Org Selector / Landing redirect** (post-auth interstitial) — only shown when a user belongs to multiple organizations, to establish the active `org_id` context for the session.
4. **Session-expired / Re-authenticate modal** — shown in-place anywhere in the app when a JWT expires mid-session.

## Screen Details

### 1. Sign Up

**Layout:** Centered single-column auth card (max-width ~400px) on a plain, dark-toned background consistent with the product's SRE/ops aesthetic (not a marketing-heavy layout — this is a utility screen). Logo/wordmark at top, form body, footer link to "Already have an account? Log in."

**Components:**
- `Card` container
- `Input` (email, type=email) with inline label
- `Input` (password, type=password) with a show/hide toggle icon button
- Password strength/requirements hint text (`Text` muted, small)
- Primary `Button` ("Create account") full width
- `Alert` (destructive variant) for server-side errors, rendered above the form
- Inline field-level validation messages under each `Input` (small red text)
- `Spinner` inside the Button during submission (disabled state)

**States:**
- Empty/default: both fields blank, Button enabled but will validate on submit.
- Client-side validation error: empty email or password → inline error under the specific field, submit blocked.
- Server error — duplicate email: `Alert` "An account with this email already exists. Try logging in instead." with a Log In link.
- Loading: Button shows spinner + "Creating account…", inputs disabled.
- Success: brief success toast, then redirect to org selector or dashboard.

### 2. Log In

**Layout:** Same auth-card shell as Sign Up for visual consistency. Email + password fields, "Forgot password" is explicitly out of scope so it is omitted (no dead link), primary Button ("Log in"), footer link "Don't have an account? Sign up."

**Components:** Same `Card`/`Input`/`Button`/`Alert` vocabulary as Sign Up, reused for consistency.

**States:**
- Invalid credentials (wrong password OR unknown email): single generic `Alert` ("Invalid email or password.") — intentionally not revealing which field was wrong, to avoid user enumeration, while still being a precise, non-generic message about the *type* of failure (auth failure, not a network/system error).
- Account locked/rate-limited (if backend adds this later): `Alert` with retry guidance — flagged as a future consideration, not required by current spec, but the Alert slot should accommodate it.
- Loading: Button spinner + disabled inputs.
- Success: redirect to org selector (multi-org) or directly to the org dashboard (single-org user).

### 3. Org Selector (post-auth, multi-org users only)

**Layout:** Minimal card listing the organizations the authenticated user belongs to as a vertical list of selectable rows (org name + role `Badge` for that org, e.g. "Org Admin", "Responder", "Viewer").

**Components:**
- List of `Card`/`ListItem` rows, each clickable
- Role `Badge` per row (color-coded: Org Admin = purple, Responder = blue, Viewer = gray)
- Empty state: should not occur for an authenticated user (every user belongs to ≥1 org), but defensively show an `Alert` "You don't belong to any organization yet" with support guidance if it ever does.

### 4. Session-Expired Modal

**Layout:** `Dialog`/`Modal` overlay on top of whatever screen the user was on, non-dismissible except via its own action, title "Your session has expired," body explaining they'll need to log in again, primary Button "Log in again" which routes to the Log In screen (and, where feasible, preserves the return URL so the user lands back on the incident they were viewing).

**Components:** `Dialog`, `Button`, optional `Alert` style framing.

## Role-Based UI Differences

Authentication itself is pre-role (a user isn't yet "in" an org context during signup/login), so there are no role-based variations on these screens. The only role-adjacent behavior is downstream: once authenticated and an org is selected, the role badge shown in the org selector and in the global nav (see other modules) reflects that user's per-org role, and all subsequent screens gate functionality by that role.

## Key User Flows

**Sign up and first login:**
1. User lands on Sign Up, enters email + password, submits.
2. Backend creates account (password hashed via passlib), returns success.
3. User is redirected to Log In (or auto-logged-in, if the product chooses to issue a JWT immediately on signup) — recommend auto-login to reduce friction, since this is explicitly in scope as a fast-path tool.
4. If the new user has no org yet, they'd need an org-creation or invite-acceptance flow — this is governed by the Tenancy/Roles modules, not Authentication itself; Authentication's job ends at "valid session, redirect onward."

**Returning login:**
1. User enters credentials on Log In, submits.
2. On success, JWT is stored (httpOnly cookie or secure storage) and the client redirects based on org membership count (0 orgs → org-join state; 1 org → dashboard; 2+ orgs → Org Selector).

**Session expiry mid-use:**
1. Any API call returns 401 due to expired/invalid JWT.
2. Global app shell intercepts the 401, opens the Session-Expired modal in place (incident page content stays rendered behind the overlay rather than hard-navigating away, so context isn't jarringly lost).
3. User re-authenticates; on success, modal closes and the original view either refreshes its data or the user is returned to the same route.

## Edge Cases / States (translated from test cases)

- Duplicate signup email → specific, actionable error (not a generic "error occurred"), with a direct path to Log In instead.
- Missing email or password on signup → per-field inline validation before any network call.
- Wrong password / unknown email on login → identical, non-revealing error message for both cases (security best practice layered onto AUTH-05/06).
- Protected-route access with no JWT (AUTH-11) → unauthenticated users hitting any internal app URL directly are redirected to Log In, optionally with a "You need to log in to view this page" toast.
- Expired/invalid/tampered JWT (AUTH-12/13) → handled uniformly by the Session-Expired modal pattern above rather than a jarring full-page error.
- No social login / SSO entry points anywhere in the UI (AUTH-14–17) — the design must resist the temptation to add placeholder "Sign in with Google" buttons; the auth card intentionally has only the two first-party actions.
- Network/server failure (5xx) during signup/login → distinct `Alert` ("Something went wrong — please try again") so users don't confuse infrastructure failure with bad credentials.

## Real-Time/WebSocket Considerations

None directly — authentication is a REST/HTTP concern. The one connection point is that the JWT obtained here is the credential subsequently presented when establishing the WebSocket connection for incident timelines (see Incident Timeline & Communication design); if a WebSocket connection is rejected due to an expired token, the client should surface the same Session-Expired modal rather than a silent connection failure.
