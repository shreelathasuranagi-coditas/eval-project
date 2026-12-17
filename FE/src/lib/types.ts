// Roles & Permissions module: the three fixed, non-customizable org roles
// (mirrors the backend's `app.models.role.Role` enum / CHECK constraint).
// No UI anywhere should ever offer a role value outside this list (ROLE-01/06).
export type Role = "org_admin" | "responder" | "viewer";

export const ROLES: Role[] = ["org_admin", "responder", "viewer"];

export const ROLE_LABELS: Record<Role, string> = {
  org_admin: "Org Admin",
  responder: "Responder",
  viewer: "Viewer",
};

export interface OrganizationMembership {
  org_id: string;
  name: string;
  role: string;
}

export interface User {
  id: string;
  email: string;
}

export interface MeResponse extends User {
  // Populated by the backend's real `memberships` -> `organizations` join
  // (app/routers/auth.py). Drives the post-login redirect logic (0 -> create
  // org, 1 -> that org's dashboard, 2+ -> org selector).
  organizations: OrganizationMembership[];
}

export interface AuthTokenResponse {
  access_token: string;
  token_type: string;
}

export interface SignupResponse extends AuthTokenResponse {
  user: User;
}

export interface OrgDetail {
  id: string;
  name: string;
  slug: string;
  created_at: string;
  updated_at: string;
  settings: Record<string, unknown>;
}

export interface OrgCreateResponse {
  org: OrgDetail;
  role: string;
}

export interface OrgMember {
  user_id: string;
  email: string;
  role: string;
  joined_at: string;
}
