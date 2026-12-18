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

// Incident Lifecycle module (plans/incident-lifecycle-plan.md). Fixed,
// closed value sets mirroring the backend's CHECK constraints / Literal
// schemas — no UI anywhere should offer a value outside these lists.
export type Severity = "SEV1" | "SEV2" | "SEV3" | "SEV4";
export const SEVERITIES: Severity[] = ["SEV1", "SEV2", "SEV3", "SEV4"];

export type IncidentStatus = "investigating" | "identified" | "monitoring" | "resolved";
// Fixed, ordered sequence — the only order status may ever advance through.
export const STATUS_ORDER: IncidentStatus[] = [
  "investigating",
  "identified",
  "monitoring",
  "resolved",
];
export const STATUS_LABELS: Record<IncidentStatus, string> = {
  investigating: "Investigating",
  identified: "Identified",
  monitoring: "Monitoring",
  resolved: "Resolved",
};

export type IncidentSource = "manual" | "api";

export interface IncidentSummary {
  id: string;
  title: string;
  severity: Severity;
  status: IncidentStatus;
  affected_component: string;
  source: IncidentSource;
  incident_commander_id: string | null;
  commander_email: string | null;
  responder_count: number;
  task_count: number;
  created_at: string;
  resolved_at: string | null;
}

export interface IncidentResponderPublic {
  user_id: string;
  email: string;
  assigned_at: string;
}

export interface IncidentDetail {
  id: string;
  org_id: string;
  title: string;
  description: string;
  severity: Severity;
  status: IncidentStatus;
  affected_component: string;
  source: IncidentSource;
  declared_by_user_id: string | null;
  declared_by_email: string | null;
  incident_commander_id: string | null;
  commander_email: string | null;
  responders: IncidentResponderPublic[];
  created_at: string;
  updated_at: string;
  resolved_at: string | null;
}

// Incident Timeline & Communication module
// (plans/incident-timeline-communication-plan.md). Fixed, closed value set
// mirroring the backend's CHECK constraint / Literal schema.
export type TimelineEntryType = "status_change" | "responder_action" | "manual_update";

export interface TimelineEntry {
  id: string;
  incident_id: string;
  entry_type: TimelineEntryType;
  author_user_id: string | null;
  author_email: string | null;
  payload: Record<string, unknown>;
  published_to_status_page: boolean;
  occurred_at: string;
  created_at: string;
}

export interface StatusPagePublishedUpdate {
  occurred_at: string;
  text: string;
}

export interface StatusPageIncident {
  id: string;
  title: string;
  status: IncidentStatus;
  severity: Severity;
  component: string;
  published_updates: StatusPagePublishedUpdate[];
}

export type OverallStatus = "operational" | "degraded" | "major_outage";

// Task Tracking module (plans/task-tracking-plan.md). Fixed, closed value
// set mirroring the backend's CHECK constraint / Literal schema.
export type TaskStatus = "to_do" | "in_progress" | "done";
export const TASK_STATUSES: TaskStatus[] = ["to_do", "in_progress", "done"];
export const TASK_STATUS_LABELS: Record<TaskStatus, string> = {
  to_do: "To Do",
  in_progress: "In Progress",
  done: "Done",
};

export interface TaskAssignee {
  id: string;
  email: string;
}

export interface Task {
  id: string;
  incident_id: string;
  title: string;
  description: string | null;
  assignee: TaskAssignee;
  status: TaskStatus;
  due_at: string | null;
  created_at: string;
  updated_at: string;
}

// Postmortem / Documentation module
// (plans/postmortem-documentation-plan.md). Fixed, closed value set
// mirroring the backend's Literal schema.
export type PostmortemTimelineSource =
  | "status_transition"
  | "responder_action"
  | "manual_update"
  | "team_note";

export interface PostmortemActor {
  id: string;
  name: string;
}

export interface PostmortemTimelineEntry {
  id: string;
  source: PostmortemTimelineSource;
  timestamp: string;
  label: string;
  actor: PostmortemActor | null;
  seeded: boolean;
  edited: boolean;
}

export interface PostmortemActionItem {
  id: string;
  text: string;
  created_at: string;
}

export interface Postmortem {
  id: string;
  incident_id: string;
  summary: string;
  root_cause: string;
  impact: string;
  timeline: PostmortemTimelineEntry[];
  action_items: PostmortemActionItem[];
  generated_at: string;
  created_at: string;
  updated_at: string;
  summary_updated_by: string | null;
  summary_updated_by_email: string | null;
  summary_updated_at: string | null;
  root_cause_updated_by: string | null;
  root_cause_updated_by_email: string | null;
  root_cause_updated_at: string | null;
  impact_updated_by: string | null;
  impact_updated_by_email: string | null;
  impact_updated_at: string | null;
}

export interface PostmortemUnavailable {
  available: false;
  status: IncidentStatus;
}

export type PostmortemResponse = Postmortem | PostmortemUnavailable;

export interface StatusPageResponse {
  org_name: string;
  overall_status: OverallStatus;
  incidents: StatusPageIncident[];
  past_incidents: StatusPageIncident[];
}
