import { useEffect, useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { ApiError } from "@/lib/api-client";
import { TASK_STATUSES, TASK_STATUS_LABELS, type OrgMember, type Task, type TaskStatus } from "@/lib/types";

export interface TaskFormValues {
  title: string;
  description: string;
  assignee_id: string;
  status: TaskStatus;
  due_at: string; // datetime-local string, "" = no due time
}

/**
 * `TaskFormDialog` (task-tracking-plan.md Section 4) — shared create/edit
 * dialog. Assignee options are pre-filtered to the incident's org members
 * (`members` prop, sourced from the org-members endpoint) so an out-of-org
 * assignee is structurally unselectable (TASK-12), not merely rejected
 * after the fact.
 */
export function TaskFormDialog({
  open,
  onOpenChange,
  members,
  membersLoading,
  task,
  onSubmit,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  members: OrgMember[];
  membersLoading: boolean;
  /** undefined = create mode; present = edit mode. */
  task?: Task;
  onSubmit: (values: TaskFormValues) => Promise<void>;
}) {
  const isEdit = !!task;

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [assigneeId, setAssigneeId] = useState("");
  const [taskStatus, setTaskStatus] = useState<TaskStatus>("to_do");
  const [dueAt, setDueAt] = useState("");
  const [titleError, setTitleError] = useState<string | null>(null);
  const [assigneeError, setAssigneeError] = useState<string | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setTitle(task?.title ?? "");
    setDescription(task?.description ?? "");
    setAssigneeId(task?.assignee.id ?? "");
    setTaskStatus(task?.status ?? "to_do");
    setDueAt(task?.due_at ? toDateTimeLocal(task.due_at) : "");
    setTitleError(null);
    setAssigneeError(null);
    setServerError(null);
  }, [open, task]);

  function toDateTimeLocal(iso: string): string {
    const d = new Date(iso);
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  function validate(): boolean {
    let ok = true;
    if (!title.trim()) {
      setTitleError("Title is required.");
      ok = false;
    } else {
      setTitleError(null);
    }
    if (!assigneeId) {
      setAssigneeError("Assignee is required.");
      ok = false;
    } else {
      setAssigneeError(null);
    }
    return ok;
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setServerError(null);
    if (!validate()) return;
    setSubmitting(true);
    try {
      await onSubmit({
        title: title.trim(),
        description: description.trim(),
        assignee_id: assigneeId,
        status: taskStatus,
        due_at: dueAt,
      });
      onOpenChange(false);
    } catch (err) {
      setServerError(err instanceof ApiError ? err.message : "Something went wrong — please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogTitle>{isEdit ? "Edit task" : "Add task"}</DialogTitle>
        <DialogDescription>
          {isEdit
            ? "Update this resolution step."
            : "Capture a concrete resolution action item for this incident."}
        </DialogDescription>

        {serverError && (
          <div className="mt-4 rounded-md border border-danger-500/40 bg-danger-500/10 p-3 text-sm text-foreground">
            {serverError}
          </div>
        )}

        <form className="mt-4 space-y-4" onSubmit={handleSubmit} noValidate>
          <div className="space-y-1.5">
            <Label htmlFor="task-title">
              Title <span className="text-danger-500">*</span>
            </Label>
            <Input
              id="task-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Roll back payments-service to v1.42"
              aria-invalid={!!titleError}
            />
            {titleError && <p className="text-xs text-danger-500">{titleError}</p>}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="task-description">Description</Label>
            <Textarea
              id="task-description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Optional extra detail"
              rows={3}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="task-assignee">
                Assignee <span className="text-danger-500">*</span>
              </Label>
              <select
                id="task-assignee"
                className="flex h-10 w-full rounded-md border border-border bg-muted px-3 py-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                value={assigneeId}
                disabled={membersLoading}
                onChange={(e) => setAssigneeId(e.target.value)}
                aria-invalid={!!assigneeError}
              >
                <option value="" disabled>
                  {membersLoading ? "Loading members…" : "Select assignee…"}
                </option>
                {members.map((m) => (
                  <option key={m.user_id} value={m.user_id}>
                    {m.email}
                  </option>
                ))}
              </select>
              {assigneeError && <p className="text-xs text-danger-500">{assigneeError}</p>}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="task-status">Status</Label>
              <select
                id="task-status"
                className="flex h-10 w-full rounded-md border border-border bg-muted px-3 py-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                value={taskStatus}
                onChange={(e) => setTaskStatus(e.target.value as TaskStatus)}
              >
                {TASK_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {TASK_STATUS_LABELS[s]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="task-due">Due time (optional)</Label>
            <div className="flex gap-2">
              <Input
                id="task-due"
                type="datetime-local"
                value={dueAt}
                onChange={(e) => setDueAt(e.target.value)}
                className="flex-1"
              />
              {dueAt && (
                <Button type="button" variant="ghost" size="sm" onClick={() => setDueAt("")}>
                  No due time
                </Button>
              )}
            </div>
          </div>

          <div className="mt-6 flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)} disabled={submitting}>
              Cancel
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? (
                <>
                  <Spinner /> {isEdit ? "Saving…" : "Adding…"}
                </>
              ) : isEdit ? (
                "Save changes"
              ) : (
                "Add task"
              )}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
