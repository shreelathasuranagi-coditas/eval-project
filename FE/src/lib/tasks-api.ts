import { apiClient } from "@/lib/api-client";
import type { Task, TaskStatus } from "@/lib/types";

// Task Tracking module (plans/task-tracking-plan.md). Deliberately no
// org_id segment — tasks are only ever reachable via their parent incident
// (TASK-23), mirroring the backend router's prefix
// (`/api/incidents/{incident_id}/tasks`).

export function listTasks(incidentId: string, status?: TaskStatus) {
  const params = status ? `?status=${status}` : "";
  return apiClient.get<Task[]>(`/api/incidents/${incidentId}/tasks${params}`);
}

export interface TaskCreateInput {
  title: string;
  description?: string | null;
  assignee_id: string;
  status?: TaskStatus;
  due_at?: string | null;
}

export function createTask(incidentId: string, input: TaskCreateInput) {
  return apiClient.post<Task>(`/api/incidents/${incidentId}/tasks`, input);
}

export interface TaskUpdateInput {
  title?: string;
  description?: string | null;
  assignee_id?: string;
  status?: TaskStatus;
  due_at?: string | null;
}

export function updateTask(incidentId: string, taskId: string, input: TaskUpdateInput) {
  return apiClient.patch<Task>(`/api/incidents/${incidentId}/tasks/${taskId}`, input);
}

export function deleteTask(incidentId: string, taskId: string) {
  return apiClient.delete<void>(`/api/incidents/${incidentId}/tasks/${taskId}`);
}
