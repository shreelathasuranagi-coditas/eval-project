import { apiClient } from "@/lib/api-client";
import type { StatusPageResponse, TimelineEntry } from "@/lib/types";

export function listTimeline(orgId: string, incidentId: string) {
  return apiClient.get<TimelineEntry[]>(
    `/api/orgs/${orgId}/incidents/${incidentId}/timeline`
  );
}

export interface PostUpdateInput {
  text: string;
  publish_to_status_page: boolean;
}

export function postUpdate(orgId: string, incidentId: string, input: PostUpdateInput) {
  return apiClient.post<TimelineEntry>(
    `/api/orgs/${orgId}/incidents/${incidentId}/timeline/updates`,
    input
  );
}

// Public, unauthenticated — never goes through the bearer-token apiClient
// wrapper's base behavior beyond its GET helper (no Authorization header is
// sent since there's no access token set on this route's page).
export function getStatusPage(orgSlug: string) {
  return apiClient.get<StatusPageResponse>(`/api/status/${orgSlug}`);
}
