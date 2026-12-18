"""Seam for the Incident Timeline & Communication module.

The Incident Lifecycle module is the primary *producer* of timeline entries
and live-update events (incident-lifecycle-plan.md Section 6: "this module
calls into that module's entry-creation/broadcast function rather than
owning timeline storage itself"). Every call site in
`app/routers/incidents.py` that should emit a timeline entry + WebSocket
broadcast (creation, transition, severity change, commander/responder
assignment) already calls this function with the right
`entry_type`/`payload` shape (incident_timeline_entries' columns per
plans/incident-timeline-communication-plan.md Section "Database Schema").

This now delegates to the real implementation in
`app/core/timeline_service.py::record_entry` (insert + WS broadcast) —
unchanged signature so no caller in `app/routers/incidents.py` needed to be
touched. Lifecycle-produced entries are never published to the status page
(`published=False`) — only this module's own manual-update endpoint can set
that flag, and only at creation time (TLC-27).
"""
from typing import Any, Dict, Optional
from uuid import UUID

from sqlalchemy.orm import Session

from app.core.timeline_service import record_entry


def record_timeline_entry(
    db: Session,
    *,
    org_id: UUID,
    incident_id: UUID,
    entry_type: str,
    payload: Dict[str, Any],
    author_user_id: Optional[UUID],
) -> None:
    record_entry(
        db,
        org_id=org_id,
        incident_id=incident_id,
        entry_type=entry_type,
        author_user_id=author_user_id,
        payload=payload,
        published=False,
    )
    return None
