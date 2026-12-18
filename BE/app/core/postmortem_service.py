"""Postmortem / Documentation module internals
(plans/postmortem-documentation-plan.md Section 3).

`generate_draft` is the sole creation path for a `postmortems` row — called
once, synchronously, from the Incident Lifecycle module's resolve-transition
handler (`app/routers/incidents.py::transition_incident`), and again, as a
lazy safety net, from `GET /api/incidents/{incident_id}/postmortem` if a
resolved incident somehow has no row yet. There is no user-facing "Generate"
endpoint (PM-03).

`notify_timeline_stale` is called from
`app/core/timeline_service.py::record_entry` whenever a new timeline entry
lands on an incident that already has a generated postmortem — a
notify-only `postmortem.timeline_stale` WS event, no auto-merge.
"""
import uuid
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional
from uuid import UUID

from sqlalchemy.orm import Session

from app.models.incident import Incident
from app.models.postmortem import Postmortem
from app.models.timeline import IncidentTimelineEntry
from app.models.user import User
from app.core.websocket_manager import manager, schedule_broadcast

# incident_timeline_entries.entry_type -> postmortems.timeline[].source.
_SOURCE_BY_ENTRY_TYPE = {
    "status_change": "status_transition",
    "responder_action": "responder_action",
    "manual_update": "manual_update",
}


def _actor(db: Session, user_id: Optional[UUID]) -> Optional[Dict[str, Any]]:
    if user_id is None:
        return None
    user = db.get(User, user_id)
    if user is None:
        return None
    return {"id": str(user.id), "name": user.email}


def _label_for_entry(entry: IncidentTimelineEntry) -> str:
    payload = entry.payload or {}
    if entry.entry_type == "status_change":
        frm = payload.get("from")
        to = payload.get("to")
        if frm is None:
            return f"Declared ({to})" if to else "Declared"
        return f"{frm} → {to}"
    if entry.entry_type == "responder_action":
        action = payload.get("action", "responder_action")
        return action.replace("_", " ").capitalize()
    # manual_update
    text = payload.get("text", "")
    return text


def _entry_to_timeline_item(db: Session, entry: IncidentTimelineEntry) -> Dict[str, Any]:
    return {
        "id": str(uuid.uuid4()),
        "source": _SOURCE_BY_ENTRY_TYPE.get(entry.entry_type, "manual_update"),
        "timestamp": entry.occurred_at.isoformat(),
        "label": _label_for_entry(entry),
        "actor": _actor(db, entry.author_user_id),
        "seeded": True,
        "edited": False,
    }


def generate_draft(db: Session, incident_id: UUID) -> Postmortem:
    """Idempotent: if a `postmortems` row already exists for `incident_id`,
    returns it unchanged rather than creating a second one (PM-03, backed by
    the `UNIQUE(incident_id)` DB constraint as the hard guarantee)."""
    existing = db.query(Postmortem).filter(Postmortem.incident_id == incident_id).first()
    if existing is not None:
        return existing

    incident = db.get(Incident, incident_id)
    if incident is None:
        raise ValueError(f"No incident {incident_id} to generate a postmortem for.")

    entries: List[IncidentTimelineEntry] = (
        db.query(IncidentTimelineEntry)
        .filter(IncidentTimelineEntry.incident_id == incident_id)
        .order_by(IncidentTimelineEntry.occurred_at.asc())
        .all()
    )
    timeline = [_entry_to_timeline_item(db, e) for e in entries]

    postmortem = Postmortem(
        org_id=incident.org_id,
        incident_id=incident.id,
        summary="",
        root_cause="",
        impact="",
        timeline=timeline,
        action_items=[],
        generated_at=datetime.now(timezone.utc),
    )
    db.add(postmortem)
    try:
        db.commit()
    except Exception:
        # Guards the (vanishingly unlikely) race of two concurrent callers
        # both passing the `existing is None` check above — the DB's
        # UNIQUE(incident_id) constraint is the real guarantee (PM-03).
        db.rollback()
        existing = db.query(Postmortem).filter(Postmortem.incident_id == incident_id).first()
        if existing is not None:
            return existing
        raise
    db.refresh(postmortem)
    return postmortem


def notify_timeline_stale(db: Session, incident_id: UUID) -> None:
    """Broadcasts `postmortem.timeline_stale` over the incident's existing
    WS channel when a new timeline entry lands on an incident that already
    has a generated postmortem — notify-only, no auto-merge (plan "Real-time
    considerations")."""
    has_postmortem = (
        db.query(Postmortem.id).filter(Postmortem.incident_id == incident_id).first()
        is not None
    )
    if not has_postmortem:
        return

    message = {"type": "postmortem.timeline_stale", "incident_id": str(incident_id)}
    schedule_broadcast(manager.broadcast_to_incident(incident_id, message))
