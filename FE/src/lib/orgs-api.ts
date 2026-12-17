import { apiClient } from "@/lib/api-client";
import type { OrgCreateResponse, OrgDetail, OrgMember, OrganizationMembership, Role } from "@/lib/types";

export function listOrgs() {
  return apiClient.get<OrganizationMembership[]>("/api/orgs");
}

export function createOrg(name: string) {
  return apiClient.post<OrgCreateResponse>("/api/orgs", { name });
}

export function getOrg(orgId: string) {
  return apiClient.get<OrgDetail>(`/api/orgs/${orgId}`);
}

export function listMembers(orgId: string) {
  return apiClient.get<OrgMember[]>(`/api/orgs/${orgId}/members`);
}

// Roles & Permissions module — member management, org_admin only on the
// backend (app/routers/memberships.py).
export function inviteMember(orgId: string, email: string, role: Role) {
  return apiClient.post<OrgMember>(`/api/orgs/${orgId}/members/invite`, { email, role });
}

export function removeMember(orgId: string, userId: string) {
  return apiClient.delete<void>(`/api/orgs/${orgId}/members/${userId}`);
}

export function updateMemberRole(orgId: string, userId: string, role: Role) {
  return apiClient.patch<OrgMember>(`/api/orgs/${orgId}/members/${userId}/role`, { role });
}
