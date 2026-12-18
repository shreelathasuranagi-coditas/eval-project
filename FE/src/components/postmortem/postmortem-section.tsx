import { useEffect, useRef, useState } from "react";

import { Textarea } from "@/components/ui/textarea";

type SaveState = "idle" | "saving" | "saved" | "error";

/**
 * `PostmortemSection` (postmortem-documentation-plan.md Section 4) — one of
 * the three free-text authored sections (Summary / Root Cause / Impact).
 * Debounced autosave: each section owns its own dirty/saving/saved/error
 * state so one section's save failure never blocks another's (plan
 * "State management").
 */
export function PostmortemSection({
  id,
  title,
  value,
  placeholder,
  editable,
  lastEditedBy,
  lastEditedAt,
  onSave,
}: {
  id: string;
  title: string;
  value: string;
  placeholder: string;
  editable: boolean;
  lastEditedBy: string | null;
  lastEditedAt: string | null;
  onSave: (next: string) => Promise<void>;
}) {
  const [draft, setDraft] = useState(value);
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const skipNextSyncRef = useRef(false);

  // Sync from server unless we're mid-edit (avoids clobbering local
  // keystrokes if a background refetch lands while the user is typing).
  useEffect(() => {
    if (skipNextSyncRef.current) {
      skipNextSyncRef.current = false;
      return;
    }
    setDraft(value);
  }, [value]);

  function handleChange(next: string) {
    setDraft(next);
    skipNextSyncRef.current = true;
    setSaveState("saving");
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(async () => {
      try {
        await onSave(next);
        setSaveState("saved");
      } catch {
        setSaveState("error");
      }
    }, 700);
  }

  return (
    <section id={id} className="scroll-mt-20 border-b border-border px-6 py-5 last:border-b-0">
      <div className="mb-2 flex items-center justify-between">
        <h3 className="text-sm font-semibold text-foreground">{title}</h3>
        {editable && saveState !== "idle" && (
          <span
            className={
              "text-xs " +
              (saveState === "error"
                ? "text-danger-500"
                : saveState === "saving"
                  ? "text-muted-foreground"
                  : "text-emerald-400")
            }
          >
            {saveState === "saving" ? "Saving…" : saveState === "error" ? "Couldn't save" : "Saved"}
          </span>
        )}
      </div>

      {editable ? (
        <Textarea
          value={draft}
          placeholder={placeholder}
          rows={4}
          onChange={(e) => handleChange(e.target.value)}
        />
      ) : value ? (
        <p className="whitespace-pre-wrap text-sm text-foreground">{value}</p>
      ) : (
        <div className="rounded-md border border-dashed border-border px-3 py-4 text-sm text-muted-foreground">
          {placeholder}
        </div>
      )}

      {lastEditedBy && lastEditedAt && (
        <p className="mt-2 text-xs text-muted-foreground">
          Last edited by {lastEditedBy}, {new Date(lastEditedAt).toLocaleString()}
        </p>
      )}
    </section>
  );
}
