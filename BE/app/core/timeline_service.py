"""The real implementation behind `app/core/events.py`'s
`record_timeline_entry` seam (incident-timeline-communication-plan.md
Section 3 "Event producer hook"): inserts the timeline row and broadcasts it
over the incident's and org's WebSocket channels.

This is the *only* place `IncidentTimelineEntry` rows are ever inserted —
there is deliberately no public "create status_change/responder_action
entry" route (TLC-10): the Incident Lifecycle module's router calls in via
`app/core/events.py::record_timeline_entry`, and this module's own
`POST .../timeline/updates` endpoint (`app/routers/timeline.py`) calls
`record_entry` directly for `manual_update` entries.
"""
from typing import Any, Dict, Optional
from uuid import UUID

from sqlalchemy.orm import Session

from app.core.websocket_manager import manager, schedule_broadcast
from app.models.incident import Incident
from app.models.membership import Membership
from app.models.timeline import IncidentTimelineEntry
from app.models.user import User


def _author_email(db: Session, author_user_id: Optional[UUID]) -> Optional[str]:
    if author_user_id is None:
        return None
    user = db.get(User, author_user_id)
    return user.email if user else None


def _entry_to_message_dict(db: Session, entry: IncidentTimelineEntry) -> dict:
    return {
        "id": str(entry.id),
        "incident_id": str(entry.incident_id),
        "entry_type": entry.entry_type,
        "author_user_id": str(entry.author_user_id) if entry.author_user_id else None,
        "author_email": _author_email(db, entry.author_user_id),
        "payload": entry.payload,
        "published_to_status_page": entry.published_to_status_page,
        "occurred_at": entry.occurred_at.isoformat(),
        "created_at": entry.created_at.isoformat(),
    }


def record_entry(
    db: Session,
    *,
    org_id: UUID,
    incident_id: UUID,
    entry_type: str,
    author_user_id: Optional[UUID],
    payload: Dict[str, Any],
    published: bool = False,
) -> IncidentTimelineEntry:
    """Insert one timeline row + broadcast it. `occurred_at` is never
    accepted as a parameter here — it is always server-set at insert time
    (DB column default `now()`), which is what makes chronological ordering
    unspoofable (TLC-07). Attribution (`author_user_id`) must already have
    been resolved by the caller from the authenticated request's JWT
    subject, never from a request body field.
    """
    entry = IncidentTimelineEntry(
        org_id=org_id,
        incident_id=incident_id,
        entry_type=entry_type,
        author_user_id=author_user_id,
        payload=payload,
        published_to_status_page=published,
    )
    db.add(entry)
    db.commit()
    db.refresh(entry)

    _broadcast(db, entry)

    # Postmortem / Documentation module hook (postmortem-documentation-
    # plan.md "Real-time considerations"): a late timeline entry arriving
    # after a postmortem draft was already generated for this incident is
    # notify-only — no auto-merge into the already-seeded `timeline` JSONB.
    from app.core.postmortem_service import notify_timeline_stale

    notify_timeline_stale(db, incident_id)

    return entry


def _broadcast(db: Session, entry: IncidentTimelineEntry) -> None:
    entry_message = {
        "type": "timeline.entry_created",
        "incident_id": str(entry.incident_id),
        "entry": _entry_to_message_dict(db, entry),
    }

    incident = db.get(Incident, entry.incident_id)
    update_message = {
        "type": "incident.updated",
        "incident_id": str(entry.incident_id),
        "status": incident.status if incident else None,
        "severity": incident.severity if incident else None,
    }

    # Membership-revalidation sweep (see websocket_manager.broadcast_to_org
    # docstring): closes any org-channel socket whose user is no longer a
    # member of this org instead of sending them the update.
    still_valid_user_ids = {
        m.user_id for m in db.query(Membership).filter(Membership.org_id == entry.org_id).all()
    }

    schedule_broadcast(manager.broadcast_to_incident(entry.incident_id, entry_message))
    schedule_broadcast(
        manager.broadcast_to_org(entry.org_id, update_message, still_valid_user_ids=still_valid_user_ids)
    )
