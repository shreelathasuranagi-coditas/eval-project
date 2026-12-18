import { useState } from "react";

import { Button } from "@/components/ui/button";
import { TASK_STATUSES, TASK_STATUS_LABELS, type OrgMember, type Task, type TaskStatus } from "@/lib/types";

const STATUS_BADGE_CLASS: Record<TaskStatus, string> = {
  to_do: "border-border bg-muted text-foreground",
  in_progress: "border-amber-500/40 bg-amber-500/10 text-amber-400",
  done: "border-emerald-500/40 bg-emerald-500/10 text-emerald-400",
};

function isOverdue(task: Task): boolean {
  if (!task.due_at || task.status === "done") return false;
  return new Date(task.due_at) < new Date();
}

function formatDue(due_at: string): string {
  return new Date(due_at).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

/**
 * `TaskRow` (task-tracking-plan.md Section 4). Status is inline-editable
 * (Select) for Org Admin / a participating Responder; a static Badge
 * otherwise. Overdue styling is a passive visual cue only — no
 * notification/escalation (TASK-30).
 */
export function TaskRow({
  task,
  members,
  canWrite,
  onStatusChange,
  onReassign,
  onEdit,
  onDelete,
}: {
  task: Task;
  members: OrgMember[];
  canWrite: boolean;
  onStatusChange: (status: TaskStatus) => void;
  onReassign: (assigneeId: string) => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const overdue = isOverdue(task);

  return (
    <div className="flex items-center gap-3 border-b border-border px-4 py-3 last:border-b-0">
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-foreground">{task.title}</p>
        {task.description && (
          <p className="truncate text-xs text-muted-foreground">{task.description}</p>
        )}
      </div>

      <div className="flex shrink-0 items-center gap-3">
        {task.due_at && (
          <span
            className={
              "text-xs " + (overdue ? "font-semibold text-danger-500" : "text-muted-foreground")
            }
            title={overdue ? "Overdue" : undefined}
          >
            {formatDue(task.due_at)}
          </span>
        )}

        {canWrite ? (
          <select
            className="h-7 rounded-full border border-border bg-muted px-2 text-xs"
            value=""
            onChange={(e) => {
              if (!e.target.value) return;
              onReassign(e.target.value);
              e.target.value = "";
            }}
            title="Reassign"
          >
            <option value="">{task.assignee.email}</option>
            {members
              .filter((m) => m.user_id !== task.assignee.id)
              .map((m) => (
                <option key={m.user_id} value={m.user_id}>
                  {m.email}
                </option>
              ))}
          </select>
        ) : (
          <span className="text-xs text-muted-foreground">{task.assignee.email}</span>
        )}

        {canWrite ? (
          <select
            className={
              "h-7 rounded-full border px-2 text-xs font-semibold " + STATUS_BADGE_CLASS[task.status]
            }
            value={task.status}
            onChange={(e) => onStatusChange(e.target.value as TaskStatus)}
          >
            {TASK_STATUSES.map((s) => (
              <option key={s} value={s}>
                {TASK_STATUS_LABELS[s]}
              </option>
            ))}
          </select>
        ) : (
          <span
            className={
              "rounded-full border px-2 py-0.5 text-xs font-semibold " + STATUS_BADGE_CLASS[task.status]
            }
          >
            {TASK_STATUS_LABELS[task.status]}
          </span>
        )}

        {canWrite && (
          <div className="relative">
            <Button size="sm" variant="ghost" onClick={() => setMenuOpen((v) => !v)}>
              &#8942;
            </Button>
            {menuOpen && (
              <div
                className="absolute right-0 z-30 mt-1 w-32 rounded-md border border-border bg-popover py-1 shadow-lg"
                onMouseLeave={() => setMenuOpen(false)}
              >
                <button
                  type="button"
                  className="block w-full px-3 py-1.5 text-left text-xs text-foreground hover:bg-muted"
                  onClick={() => {
                    setMenuOpen(false);
                    onEdit();
                  }}
                >
                  Edit
                </button>
                <button
                  type="button"
                  className="block w-full px-3 py-1.5 text-left text-xs text-danger-500 hover:bg-muted"
                  onClick={() => {
                    setMenuOpen(false);
                    onDelete();
                  }}
                >
                  Delete
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
