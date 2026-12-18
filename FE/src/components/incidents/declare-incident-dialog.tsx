import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { ApiError } from "@/lib/api-client";
import * as incidentsApi from "@/lib/incidents-api";
import { SEVERITIES, type IncidentSummary } from "@/lib/types";

// Mirrors the backend's Pydantic validation (app/schemas/incidents.py
// IncidentCreateRequest) so client + server reject the same inputs
// (INC-05/07/18-21) — all four fields required, severity restricted to the
// closed SEV1-4 set.
const declareIncidentSchema = z.object({
  title: z.string().trim().min(1, "Title is required."),
  severity: z.enum(["SEV1", "SEV2", "SEV3", "SEV4"], {
    errorMap: () => ({ message: "Severity is required." }),
  }),
  affected_component: z.string().trim().min(1, "Affected component is required."),
  description: z.string().trim().min(1, "Description is required."),
});

type DeclareIncidentFormValues = z.infer<typeof declareIncidentSchema>;

export function DeclareIncidentDialog({
  orgId,
  open,
  onOpenChange,
  onDeclared,
}: {
  orgId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDeclared: (incident: IncidentSummary) => void;
}) {
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<DeclareIncidentFormValues>({
    resolver: zodResolver(declareIncidentSchema),
    defaultValues: { title: "", severity: undefined, affected_component: "", description: "" },
  });

  function handleOpenChange(next: boolean) {
    if (!next) {
      reset();
      setServerError(null);
    }
    onOpenChange(next);
  }

  async function onSubmit(values: DeclareIncidentFormValues) {
    setServerError(null);
    try {
      const incident = await incidentsApi.declareIncident(orgId, values);
      reset();
      onOpenChange(false);
      onDeclared(incident);
    } catch (err) {
      setServerError(err instanceof ApiError ? err.message : "Something went wrong — please try again.");
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent>
        <DialogTitle>Declare Incident</DialogTitle>
        <DialogDescription>
          Fill in what you know now — you can edit every field, and assign a commander and
          responders, right after this.
        </DialogDescription>

        {serverError && (
          <div className="mt-4 rounded-md border border-danger-500/40 bg-danger-500/10 p-3 text-sm text-foreground">
            {serverError}
          </div>
        )}

        <form className="mt-4 space-y-4" onSubmit={handleSubmit(onSubmit)} noValidate>
          <div className="space-y-1.5">
            <Label htmlFor="declare-title">
              Title <span className="text-danger-500">*</span>
            </Label>
            <Input
              id="declare-title"
              placeholder="e.g. Checkout API returning 500s"
              aria-invalid={!!errors.title}
              {...register("title")}
            />
            {errors.title && <p className="text-xs text-danger-500">{errors.title.message}</p>}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="declare-severity">
              Severity <span className="text-danger-500">*</span>
            </Label>
            <select
              id="declare-severity"
              className="flex h-10 w-full rounded-md border border-border bg-muted px-3 py-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              defaultValue=""
              aria-invalid={!!errors.severity}
              {...register("severity")}
            >
              <option value="" disabled>
                Select severity…
              </option>
              {SEVERITIES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
            {errors.severity && <p className="text-xs text-danger-500">{errors.severity.message}</p>}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="declare-component">
              Affected component <span className="text-danger-500">*</span>
            </Label>
            <Input
              id="declare-component"
              placeholder="e.g. payments-service"
              aria-invalid={!!errors.affected_component}
              {...register("affected_component")}
            />
            {errors.affected_component && (
              <p className="text-xs text-danger-500">{errors.affected_component.message}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="declare-description">
              Description <span className="text-danger-500">*</span>
            </Label>
            <Textarea
              id="declare-description"
              placeholder="What's happening? What have you observed so far?"
              aria-invalid={!!errors.description}
              {...register("description")}
            />
            {errors.description && (
              <p className="text-xs text-danger-500">{errors.description.message}</p>
            )}
          </div>

          <div className="mt-6 flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => handleOpenChange(false)} disabled={isSubmitting}>
              Cancel
            </Button>
            <Button type="submit" variant="destructive" disabled={isSubmitting}>
              {isSubmitting ? (
                <>
                  <Spinner /> Declaring…
                </>
              ) : (
                "Declare Incident"
              )}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
