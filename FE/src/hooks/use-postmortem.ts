import { useMutation, useQuery, useQueryClient, type QueryKey } from "@tanstack/react-query";
import { useState } from "react";

import { useIncidentChannel } from "@/hooks/use-incident-channel";
import * as postmortemApi from "@/lib/postmortem-api";
import type { PostmortemResponse } from "@/lib/types";

export function postmortemQueryKey(incidentId: string): QueryKey {
  return ["postmortem", incidentId];
}

/**
 * Postmortem / Documentation module (postmortem-documentation-plan.md
 * Section 4): `['postmortem', incidentId]` React Query cache for the GET,
 * plus a `postmortem.timeline_stale` WS listener that toggles a dismissible
 * banner flag — notify-only, never auto-merged into the cached document.
 */
export function usePostmortem(orgId: string | undefined, incidentId: string | undefined) {
  const queryClient = useQueryClient();
  const queryKey = incidentId ? postmortemQueryKey(incidentId) : ["postmortem", "unknown"];
  const [timelineStale, setTimelineStale] = useState(false);

  const query = useQuery({
    queryKey,
    queryFn: () => postmortemApi.getPostmortem(incidentId!),
    enabled: !!incidentId,
  });

  useIncidentChannel(orgId, incidentId, (msg) => {
    if (!incidentId || msg.incident_id !== incidentId) return;
    if (msg.type === "postmortem.timeline_stale") {
      setTimelineStale(true);
    }
  });

  const updateMutation = useMutation({
    mutationFn: (patch: postmortemApi.PostmortemUpdateInput) =>
      postmortemApi.updatePostmortem(incidentId!, patch),
    onSuccess: (updated) => {
      queryClient.setQueryData<PostmortemResponse>(queryKey, updated);
    },
  });

  return {
    ...query,
    update: updateMutation.mutateAsync,
    isSaving: updateMutation.isPending,
    saveError: updateMutation.isError,
    timelineStale,
    dismissTimelineStale: () => setTimelineStale(false),
  };
}
