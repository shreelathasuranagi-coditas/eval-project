import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { useIncidentTimelineSocket } from "@/context/IncidentTimelineSocketProvider";
import { ApiError } from "@/lib/api-client";
import * as timelineApi from "@/lib/timeline-api";

/**
 * Sticky composer at the bottom of the Timeline tab
 * (incident-timeline-communication-design.md "Post Update composer").
 * Hidden entirely (not rendered, not disabled) for Viewer by the caller —
 * `IncidentTimelineTab` only mounts this when `canPost` is true, matching
 * the "absence not disabled" pattern used elsewhere (TLC-11/ROLE-29).
 */
export function PostUpdateComposer({
  orgId,
  incidentId,
}: {
  orgId: string;
  incidentId: string;
}) {
  const { addLocalEntry } = useIncidentTimelineSocket();
  const [text, setText] = useState("");
  const [publish, setPublish] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    const trimmed = text.trim();
    if (!trimmed || submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      const entry = await timelineApi.postUpdate(orgId, incidentId, {
        text: trimmed,
        publish_to_status_page: publish,
      });
      // Optimistic local append — the WebSocket will also deliver this same
      // entry to every connected client (including this one); it's deduped
      // by entry id in the provider's merge logic.
      addLocalEntry(entry);
      setText("");
      setPublish(false);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn't post update — try again.");
      // Textarea content is deliberately preserved on error so the user
      // doesn't lose what they typed.
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="sticky bottom-0 border-t border-border bg-card p-4">
      <Textarea
        placeholder="Post an update to the timeline…"
        value={text}
        disabled={submitting}
        onChange={(e) => setText(e.target.value)}
        rows={3}
      />
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Switch
            id="publish-to-status-page"
            checked={publish}
            onCheckedChange={setPublish}
            disabled={submitting}
            aria-label="Publish to status page"
          />
          <label htmlFor="publish-to-status-page" className="cursor-pointer">
            <p className="text-sm font-medium text-foreground">Publish to status page</p>
            <p className="text-xs text-muted-foreground">Visible on your public status page</p>
          </label>
        </div>
        <Button onClick={submit} disabled={!text.trim() || submitting}>
          {submitting ? "Posting…" : "Post update"}
        </Button>
      </div>
      {error && (
        <div
          className="mt-3 rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive"
          role="alert"
        >
          {error}
        </div>
      )}
    </div>
  );
}
