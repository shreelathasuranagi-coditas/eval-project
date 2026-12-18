import { apiClient } from "@/lib/api-client";
import type { IncidentDetail, IncidentStatus, IncidentSummary, Severity } from "@/lib/types";

export type StatusFilter = "active" | "all" | "resolved";

export function listIncidents(orgId: string, status: StatusFilter, severities: Severity[]) {
  const params = new URLSearchParams();
  params.set("status", status);
  for (const s of severities) params.append("severity", s);
  return apiClient.get<IncidentSummary[]>(
    `/api/orgs/${orgId}/incidents?${params.toString()}`
  );
}

export interface DeclareIncidentInput {
  title: string;
  severity: Severity;
  affected_component: string;
  description: string;
}

export function declareIncident(orgId: string, input: DeclareIncidentInput) {
  return apiClient.post<IncidentSummary>(`/api/orgs/${orgId}/incidents`, input);
}

export function getIncident(orgId: string, incidentId: string) {
  return apiClient.get<IncidentDetail>(`/api/orgs/${orgId}/incidents/${incidentId}`);
}

export interface UpdateIncidentInput {
  title?: string;
  severity?: Severity;
  affected_component?: string;
  description?: string;
}

export function updateIncident(orgId: string, incidentId: string, input: UpdateIncidentInput) {
  return apiClient.patch<IncidentDetail>(`/api/orgs/${orgId}/incidents/${incidentId}`, input);
}

export function transitionIncident(orgId: string, incidentId: string, toStatus: IncidentStatus) {
  return apiClient.post<IncidentDetail>(`/api/orgs/${orgId}/incidents/${incidentId}/transition`, {
    to_status: toStatus,
  });
}

export function assignCommander(orgId: string, incidentId: string, userId: string) {
  return apiClient.post<IncidentDetail>(`/api/orgs/${orgId}/incidents/${incidentId}/commander`, {
    user_id: userId,
  });
}

export function unassignCommander(orgId: string, incidentId: string) {
  return apiClient.delete<IncidentDetail>(`/api/orgs/${orgId}/incidents/${incidentId}/commander`);
}

export function addResponder(orgId: string, incidentId: string, userId: string) {
  return apiClient.post<IncidentDetail>(`/api/orgs/${orgId}/incidents/${incidentId}/responders`, {
    user_id: userId,
  });
}

export function removeResponder(orgId: string, incidentId: string, userId: string) {
  return apiClient.delete<void>(`/api/orgs/${orgId}/incidents/${incidentId}/responders/${userId}`);
}
