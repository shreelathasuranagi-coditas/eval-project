import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";

import { EmptyState } from "@/components/empty-state";
import { statusBadgeVariant, severityBadgeVariant } from "@/lib/incident-badges";
import { ApiError } from "@/lib/api-client";
import * as timelineApi from "@/lib/timeline-api";
import { STATUS_LABELS, type StatusPageIncident, type StatusPageResponse } from "@/lib/types";

const BANNER_STYLES: Record<StatusPageResponse["overall_status"], string> = {
  operational: "border-emerald-500/30 bg-emerald-500/10 text-emerald-300",
  degraded: "border-amber-500/30 bg-amber-500/10 text-amber-300",
  major_outage: "border-danger-500/30 bg-danger-500/10 text-danger-300",
};

const BANNER_COPY: Record<StatusPageResponse["overall_status"], string> = {
  operational: "All systems operational",
  degraded: "We're monitoring a minor issue",
  major_outage: "We're currently investigating a service disruption",
};

function IncidentCard({ incident }: { incident: StatusPageIncident }) {
  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-foreground">{incident.title}</h3>
          <p className="mt-0.5 text-xs text-muted-foreground">{incident.component}</p>
        </div>
        <div className="flex items-center gap-2">
          <span
            className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${severityBadgeVariant[incident.severity]}`}
          >
            {incident.severity}
          </span>
          <span
            className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${statusBadgeVariant[incident.status]}`}
          >
            {STATUS_LABELS[incident.status]}
          </span>
        </div>
      </div>

      <div className="mt-3 space-y-2 border-t border-border pt-3">
        {incident.published_updates.map((update, idx) => (
          <div key={idx} className="text-sm">
            <p className="text-xs text-muted-foreground">
              {new Date(update.occurred_at).toLocaleString(undefined, {
                dateStyle: "medium",
                timeStyle: "short",
              })}
            </p>
            <p className="mt-0.5 whitespace-pre-wrap text-foreground">{update.text}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * `PublicStatusPage` (incident-timeline-communication-plan.md Section 4) —
 * standalone, unauthenticated route `/status/:orgSlug`, no app shell/nav.
 * The backend's `GET /api/status/{org_slug}` already filters to the
 * published subset and excludes incidents with zero published updates, so
 * this component stays a dumb renderer of whatever the response contains.
 */
export default function PublicStatusPage() {
  const { orgSlug } = useParams<{ orgSlug: string }>();
  const [data, setData] = useState<StatusPageResponse | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!orgSlug) return;
    let cancelled = false;
    timelineApi
      .getStatusPage(orgSlug)
      .then((res) => {
        if (!cancelled) setData(res);
      })
      .catch((err) => {
        if (cancelled) return;
        if (err instanceof ApiError && err.status === 404) {
          setNotFound(true);
        } else {
          setError("Status page temporarily unavailable.");
        }
      });
    return () => {
      cancelled = true;
    };
  }, [orgSlug]);

  if (notFound) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-6 text-center">
        <p className="text-sm text-muted-foreground">Status page not found.</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-6 text-center">
        <p className="text-sm text-muted-foreground">{error}</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b border-border px-6 py-5">
        <div className="mx-auto flex max-w-3xl items-center justify-between">
          <h1 className="text-lg font-semibold text-foreground">
            {data ? `${data.org_name} Status` : "Status"}
          </h1>
          <span className="text-xs text-muted-foreground">status.incidentiq.app/{orgSlug}</span>
        </div>
      </header>

      <main className="mx-auto max-w-3xl p-6">
        {!data ? (
          <div className="space-y-3">
            {[0, 1].map((i) => (
              <div key={i} className="h-24 w-full animate-pulse rounded-xl bg-muted" />
            ))}
          </div>
        ) : (
          <>
            <div
              className={`rounded-xl border px-4 py-3 text-sm font-medium ${BANNER_STYLES[data.overall_status]}`}
            >
              {BANNER_COPY[data.overall_status]}
            </div>

            <h2 className="mt-8 text-sm font-semibold uppercase tracking-wide text-muted-foreground">
              Current incidents
            </h2>
            <div className="mt-3 space-y-3">
              {data.incidents.length === 0 ? (
                <EmptyState title="No incidents to report" description="All systems operational." />
              ) : (
                data.incidents.map((incident) => (
                  <IncidentCard key={incident.id} incident={incident} />
                ))
              )}
            </div>

            {data.past_incidents.length > 0 && (
              <>
                <h2 className="mt-8 text-sm font-semibold uppercase tracking-wide text-muted-foreground">
                  Past incidents
                </h2>
                <div className="mt-3 space-y-3">
                  {data.past_incidents.map((incident) => (
                    <IncidentCard key={incident.id} incident={incident} />
                  ))}
                </div>
              </>
            )}

            <p className="mt-10 text-center text-xs text-muted-foreground">
              This is a public, unauthenticated page — no login required. Only updates a responder
              explicitly chose to publish are shown here.
              <br />
              Powered by <strong>IncidentIQ</strong>
            </p>
          </>
        )}
      </main>
    </div>
  );
}
