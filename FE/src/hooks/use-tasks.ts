import { useQuery, useQueryClient, type QueryKey } from "@tanstack/react-query";

import { useIncidentChannel } from "@/hooks/use-incident-channel";
import * as tasksApi from "@/lib/tasks-api";
import type { Task } from "@/lib/types";

export function tasksQueryKey(incidentId: string): QueryKey {
  return ["tasks", incidentId];
}

/**
 * Task Tracking module (task-tracking-plan.md Section 4): `['tasks',
 * incidentId]` React Query cache, kept live by patching directly from
 * `task.created|updated|deleted` WebSocket pushes on the incident's
 * existing channel — no polling, no full refetch per push.
 */
export function useTasks(orgId: string | undefined, incidentId: string | undefined) {
  const queryClient = useQueryClient();
  const queryKey = incidentId ? tasksQueryKey(incidentId) : ["tasks", "unknown"];

  const query = useQuery({
    queryKey,
    queryFn: () => tasksApi.listTasks(incidentId!),
    enabled: !!incidentId,
  });

  useIncidentChannel(orgId, incidentId, (msg) => {
    if (!incidentId || msg.incident_id !== incidentId) return;

    if (msg.type === "task.created" || msg.type === "task.updated") {
      const task = msg.data as Task;
      queryClient.setQueryData<Task[]>(tasksQueryKey(incidentId), (prev) => {
        if (!prev) return prev;
        const exists = prev.some((t) => t.id === task.id);
        return exists ? prev.map((t) => (t.id === task.id ? task : t)) : [...prev, task];
      });
    } else if (msg.type === "task.deleted") {
      const data = msg.data as { id: string } | undefined;
      if (!data) return;
      queryClient.setQueryData<Task[]>(tasksQueryKey(incidentId), (prev) =>
        prev ? prev.filter((t) => t.id !== data.id) : prev
      );
    }
  });

  return query;
}
