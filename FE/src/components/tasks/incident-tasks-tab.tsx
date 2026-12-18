import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";

import { EmptyState } from "@/components/empty-state";
import { TaskFormDialog, type TaskFormValues } from "@/components/tasks/task-form-dialog";
import { TaskRow } from "@/components/tasks/task-row";
import { Button } from "@/components/ui/button";
import { useTasks, tasksQueryKey } from "@/hooks/use-tasks";
import * as orgsApi from "@/lib/orgs-api";
import * as tasksApi from "@/lib/tasks-api";
import {
  TASK_STATUSES,
  TASK_STATUS_LABELS,
  type OrgMember,
  type Task,
  type TaskStatus,
} from "@/lib/types";

type FilterValue = "all" | TaskStatus;

/**
 * `IncidentTasksTab` (task-tracking-plan.md Section 4 — maps to
 * `#panel-tasks` in the incident detail page's Tabs). "Add task" and all
 * write affordances are hidden entirely (not disabled) for Viewers and for
 * Responders who aren't a participant on this incident — `canWrite` is
 * resolved by the caller from the incident's responders/commander list,
 * same "hide don't disable" convention used elsewhere; the server still
 * enforces the same role matrix independently (TASK-24-28).
 */
export function IncidentTasksTab({
  orgId,
  incidentId,
  canWrite,
}: {
  orgId: string;
  incidentId: string;
  canWrite: boolean;
}) {
  const queryClient = useQueryClient();
  const { data: tasks, isLoading, isError, refetch } = useTasks(orgId, incidentId);

  const [members, setMembers] = useState<OrgMember[] | null>(null);
  const [membersLoading, setMembersLoading] = useState(false);
  const [filter, setFilter] = useState<FilterValue>("all");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | undefined>(undefined);

  useEffect(() => {
    setMembersLoading(true);
    orgsApi
      .listMembers(orgId)
      .then(setMembers)
      .finally(() => setMembersLoading(false));
  }, [orgId]);

  const counts = useMemo(() => {
    const result: Record<FilterValue, number> = { all: 0, to_do: 0, in_progress: 0, done: 0 };
    for (const t of tasks ?? []) {
      result.all++;
      result[t.status]++;
    }
    return result;
  }, [tasks]);

  const filtered = useMemo(() => {
    if (!tasks) return [];
    return filter === "all" ? tasks : tasks.filter((t) => t.status === filter);
  }, [tasks, filter]);

  function patchCache(updater: (prev: Task[]) => Task[]) {
    queryClient.setQueryData<Task[]>(tasksQueryKey(incidentId), (prev) => (prev ? updater(prev) : prev));
  }

  const createMutation = useMutation({
    mutationFn: (values: TaskFormValues) =>
      tasksApi.createTask(incidentId, {
        title: values.title,
        description: values.description || null,
        assignee_id: values.assignee_id,
        status: values.status,
        due_at: values.due_at ? new Date(values.due_at).toISOString() : null,
      }),
    onSuccess: (task) => {
      patchCache((prev) => (prev.some((t) => t.id === task.id) ? prev : [...prev, task]));
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ taskId, patch }: { taskId: string; patch: tasksApi.TaskUpdateInput }) =>
      tasksApi.updateTask(incidentId, taskId, patch),
    onMutate: async ({ taskId, patch }) => {
      const previous = queryClient.getQueryData<Task[]>(tasksQueryKey(incidentId));
      patchCache((prev) =>
        prev.map((t) => {
          if (t.id !== taskId) return t;
          const next: Task = { ...t, ...patch } as Task;
          if (patch.assignee_id && members) {
            const m = members.find((mm) => mm.user_id === patch.assignee_id);
            if (m) next.assignee = { id: m.user_id, email: m.email };
          }
          return next;
        })
      );
      return { previous };
    },
    onError: (_err, _vars, context) => {
      if (context?.previous) {
        queryClient.setQueryData(tasksQueryKey(incidentId), context.previous);
      }
    },
    onSuccess: (task) => {
      patchCache((prev) => prev.map((t) => (t.id === task.id ? task : t)));
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (taskId: string) => tasksApi.deleteTask(incidentId, taskId),
    onMutate: async (taskId) => {
      const previous = queryClient.getQueryData<Task[]>(tasksQueryKey(incidentId));
      patchCache((prev) => prev.filter((t) => t.id !== taskId));
      return { previous };
    },
    onError: (_err, _vars, context) => {
      if (context?.previous) {
        queryClient.setQueryData(tasksQueryKey(incidentId), context.previous);
      }
    },
  });

  function openCreateDialog() {
    setEditingTask(undefined);
    setDialogOpen(true);
  }

  function openEditDialog(task: Task) {
    setEditingTask(task);
    setDialogOpen(true);
  }

  async function handleSubmit(values: TaskFormValues) {
    const patch: tasksApi.TaskUpdateInput = {
      title: values.title,
      description: values.description || null,
      assignee_id: values.assignee_id,
      status: values.status,
      due_at: values.due_at ? new Date(values.due_at).toISOString() : null,
    };
    if (editingTask) {
      await updateMutation.mutateAsync({ taskId: editingTask.id, patch });
    } else {
      await createMutation.mutateAsync(values);
    }
  }

  const filterOptions: { value: FilterValue; label: string }[] = [
    { value: "all", label: "All" },
    ...TASK_STATUSES.map((s) => ({ value: s as FilterValue, label: TASK_STATUS_LABELS[s] })),
  ];

  return (
    <div className="rounded-xl border border-border bg-card">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3">
        <div className="flex items-center gap-1">
          {filterOptions.map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => setFilter(opt.value)}
              className={
                "rounded-full border px-3 py-1 text-xs font-medium transition-colors " +
                (filter === opt.value
                  ? "border-primary bg-primary/15 text-foreground"
                  : "border-border bg-muted text-muted-foreground hover:text-foreground")
              }
            >
              {opt.label} ({counts[opt.value]})
            </button>
          ))}
        </div>
        {canWrite && (
          <Button size="sm" onClick={openCreateDialog}>
            + Add task
          </Button>
        )}
      </div>

      {isLoading && (
        <div className="space-y-2 p-4">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-12 w-full animate-pulse rounded bg-muted" />
          ))}
        </div>
      )}

      {isError && !isLoading && (
        <div className="p-6 text-center">
          <p className="mb-3 text-sm text-muted-foreground">Couldn't load tasks.</p>
          <Button size="sm" variant="secondary" onClick={() => refetch()}>
            Retry
          </Button>
        </div>
      )}

      {!isLoading && !isError && tasks && tasks.length === 0 && (
        <EmptyState
          title="No tasks yet"
          description="Add the first resolution step for this incident."
          action={
            canWrite ? (
              <Button size="sm" onClick={openCreateDialog}>
                + Add task
              </Button>
            ) : undefined
          }
        />
      )}

      {!isLoading && !isError && tasks && tasks.length > 0 && filtered.length === 0 && (
        <EmptyState
          title="No tasks in this status yet"
          description=""
          action={
            <Button size="sm" variant="ghost" onClick={() => setFilter("all")}>
              Clear filter
            </Button>
          }
        />
      )}

      {!isLoading && !isError && filtered.length > 0 && (
        <div>
          {filtered.map((task) => (
            <TaskRow
              key={task.id}
              task={task}
              members={members ?? []}
              canWrite={canWrite}
              onStatusChange={(status) => updateMutation.mutate({ taskId: task.id, patch: { status } })}
              onReassign={(assigneeId) =>
                updateMutation.mutate({ taskId: task.id, patch: { assignee_id: assigneeId } })
              }
              onEdit={() => openEditDialog(task)}
              onDelete={() => {
                if (window.confirm(`Delete "${task.title}"?`)) {
                  deleteMutation.mutate(task.id);
                }
              }}
            />
          ))}
        </div>
      )}

      <TaskFormDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        members={members ?? []}
        membersLoading={membersLoading}
        task={editingTask}
        onSubmit={handleSubmit}
      />
    </div>
  );
}
