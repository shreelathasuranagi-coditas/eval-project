import { apiClient } from "@/lib/api-client";
import type {
  PostmortemActionItem,
  PostmortemResponse,
  PostmortemTimelineEntry,
} from "@/lib/types";

// Postmortem / Documentation module
// (plans/postmortem-documentation-plan.md). No org_id segment, same
// "resolve org from the incident" pattern as the Task Tracking module.

export function getPostmortem(incidentId: string) {
  return apiClient.get<PostmortemResponse>(`/api/incidents/${incidentId}/postmortem`);
}

export interface PostmortemUpdateInput {
  summary?: string;
  root_cause?: string;
  impact?: string;
  timeline?: PostmortemTimelineEntry[];
  action_items?: PostmortemActionItem[];
}

export function updatePostmortem(incidentId: string, input: PostmortemUpdateInput) {
  return apiClient.patch<PostmortemResponse>(`/api/incidents/${incidentId}/postmortem`, input);
}
