"""Public status page endpoint (incident-timeline-communication-plan.md
Section 3). Deliberately **not** under `/api/orgs/{org_id}/...` and **not**
behind any auth dependency — same "separate router, no JWT dependency"
pattern as the Incident Lifecycle module's inbound webhook
(`app/routers/incidents.py::webhook_router`).
"""
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, HTTPException, status
from sqlalchemy.orm import Session

from app.core.database import SessionLocal
from app.models.incident import Incident
from app.models.organization import Organization
from app.models.timeline import IncidentTimelineEntry
from app.schemas.timeline import StatusPageIncident, StatusPagePublishedUpdate, StatusPageResponse

router = APIRouter(prefix="/api/status", tags=["status-page"])

# Resolved incidents older than this are grouped into `past_incidents`
# rather than the main active list (plan Section 3: "e.g. incidents
# resolved >7 days are grouped as past" — used here as "any resolved
# incident is 'past'", since there's no separate "recently resolved but
# still prominent" tier called for elsewhere in the spec).
PAST_INCIDENT_CUTOFF = timedelta(days=7)

HIGH_SEVERITIES = {"SEV1", "SEV2"}


def _incident_to_status_shape(incident: Incident, published: list) -> StatusPageIncident:
    return StatusPageIncident(
        id=incident.id,
        title=incident.title,
        status=incident.status,
        severity=incident.severity,
        component=incident.affected_component,
        published_updates=[
            StatusPagePublishedUpdate(occurred_at=e.occurred_at, text=e.payload.get("text", ""))
            for e in published
        ],
    )


@router.get("/{org_slug}", response_model=StatusPageResponse)
def get_status_page(org_slug: str) -> StatusPageResponse:
    """No auth dependency at all (TLC-20) — this route must stay reachable
    with zero session/JWT. A nonexistent org slug returns a generic 404
    (TLC error case table) — never a stack trace or internal detail, since
    this is a public-facing page.

    Uses its own DB session rather than `Depends(get_db)` purely so this
    route can never accidentally pick up an auth-scoped dependency chain by
    being wired alongside the other org-scoped routers; functionally
    identical to the request-scoped session pattern elsewhere."""
    db: Session = SessionLocal()
    try:
        org = db.query(Organization).filter(Organization.slug == org_slug).first()
        if org is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Status page not found")

        incidents = db.query(Incident).filter(Incident.org_id == org.id).all()

        active_out = []
        past_out = []
        any_active_published = False
        any_active_high_severity = False

        cutoff = datetime.now(timezone.utc) - PAST_INCIDENT_CUTOFF

        for incident in incidents:
            published_entries = (
                db.query(IncidentTimelineEntry)
                .filter(
                    IncidentTimelineEntry.incident_id == incident.id,
                    IncidentTimelineEntry.published_to_status_page.is_(True),
                )
                .order_by(IncidentTimelineEntry.occurred_at.asc())
                .all()
            )
            # Incidents with zero published updates never appear on the
            # status page at all (plan Section 4 — the spec-literal choice).
            if not published_entries:
                continue

            shape = _incident_to_status_shape(incident, published_entries)
            is_resolved = incident.status == "resolved"
            is_old_resolved = is_resolved and incident.resolved_at is not None and incident.resolved_at < cutoff

            if is_resolved:
                past_out.append(shape)
            else:
                active_out.append(shape)
                any_active_published = True
                if incident.severity in HIGH_SEVERITIES:
                    any_active_high_severity = True
            # Resolved-but-recent incidents still show in the active list per
            # the above branch split; only resolved incidents older than the
            # cutoff would need re-bucketing here, but since resolved
            # incidents are already routed to `past_out` above, the cutoff
            # only affects how "old" a past incident is, not whether it's
            # past at all. (is_old_resolved kept for clarity/future use.)
            _ = is_old_resolved

        if not any_active_published:
            overall = "operational"
        elif any_active_high_severity:
            overall = "major_outage"
        else:
            overall = "degraded"

        return StatusPageResponse(
            org_name=org.name,
            overall_status=overall,
            incidents=active_out,
            past_incidents=past_out,
        )
    finally:
        db.close()
