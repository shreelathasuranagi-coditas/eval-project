"""Incident Timeline & Communication module
(plans/incident-timeline-communication-plan.md).

Owns the `incident_timeline_entries` table, the internal timeline REST
routes, and the real-time WebSocket channels. Does NOT own
status/severity/responder mutations themselves (Incident Lifecycle module,
`app/routers/incidents.py`) — those call into
`app/core/events.py::record_timeline_entry` -> `app/core/timeline_service.py
::record_entry`, the single internal function that ever inserts a row here.
"""
from typing import List
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, WebSocket, WebSocketDisconnect, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.permissions import require_role
from app.core.security import decode_access_token
from app.core.tenancy import get_active_membership, org_scoped_query
from app.core.timeline_service import record_entry
from app.core.websocket_manager import manager
from app.models.incident import Incident
from app.models.membership import Membership
from app.models.role import Role
from app.models.timeline import IncidentTimelineEntry
from app.models.user import User
from app.schemas.timeline import PostUpdateRequest, TimelineEntryPublic

router = APIRouter(prefix="/api/orgs/{org_id}/incidents/{incident_id}/timeline", tags=["timeline"])
ws_router = APIRouter(tags=["timeline-ws"])

MUTATOR_ROLES = (Role.RESPONDER, Role.ORG_ADMIN)

# WS close code for "rejected at handshake" — unauthenticated or unauthorized
# for the requested org/incident (plan Section 3, TLC-17).
WS_FORBIDDEN = 4403


def _get_incident_or_404(db: Session, org_id: UUID, incident_id: UUID) -> Incident:
    incident = (
        org_scoped_query(db, Incident, org_id).filter(Incident.id == incident_id).first()
    )
    if incident is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Incident not found")
    return incident


def _to_public(entry: IncidentTimelineEntry) -> TimelineEntryPublic:
    return TimelineEntryPublic(
        id=entry.id,
        incident_id=entry.incident_id,
        entry_type=entry.entry_type,
        author_user_id=entry.author_user_id,
        author_email=entry.author.email if entry.author else None,
        payload=entry.payload,
        published_to_status_page=entry.published_to_status_page,
        occurred_at=entry.occurred_at,
        created_at=entry.created_at,
    )


@router.get("", response_model=List[TimelineEntryPublic])
def list_timeline(
    org_id: UUID,
    incident_id: UUID,
    membership: Membership = Depends(get_active_membership),
    db: Session = Depends(get_db),
) -> List[TimelineEntryPublic]:
    """Any authenticated org role (Viewer included, TLC-25) — full internal
    timeline, every entry type, regardless of publish flag. Always in
    strict chronological order (TLC-07/08), ordered by the server-set
    `occurred_at`, never a client-suppliable value."""
    _get_incident_or_404(db, membership.org_id, incident_id)
    entries = (
        org_scoped_query(db, IncidentTimelineEntry, membership.org_id)
        .filter(IncidentTimelineEntry.incident_id == incident_id)
        .order_by(IncidentTimelineEntry.occurred_at.asc())
        .all()
    )
    return [_to_public(e) for e in entries]


@router.post("/updates", response_model=TimelineEntryPublic, status_code=status.HTTP_201_CREATED)
def post_update(
    org_id: UUID,
    incident_id: UUID,
    payload: PostUpdateRequest,
    db: Session = Depends(get_db),
    membership: Membership = Depends(require_role(*MUTATOR_ROLES)),
) -> TimelineEntryPublic:
    """Responder/Org Admin only (TLC-11 — Viewer gets 403, enforced by
    `require_role`, consistent with "absence not disabled" on the frontend).
    Attribution is always `membership.user_id` (the JWT subject resolved by
    `get_active_membership`), never anything from the request body
    (TLC-06). `publish_to_status_page` is set once, here, at creation —
    there is no PATCH endpoint for this flag (TLC-27)."""
    _get_incident_or_404(db, membership.org_id, incident_id)

    entry = record_entry(
        db,
        org_id=membership.org_id,
        incident_id=incident_id,
        entry_type="manual_update",
        author_user_id=membership.user_id,
        payload={"text": payload.text},
        published=payload.publish_to_status_page,
    )
    return _to_public(entry)


async def _authenticate_ws(
    websocket: WebSocket, db: Session, org_id: UUID
) -> "tuple[User, Membership] | None":
    """Shared WS handshake auth: JWT passed as the `token` query param
    (browsers' native WebSocket API can't set custom headers), validated
    the same way `get_current_user` validates a bearer token for REST
    routes. Returns `None` (caller must reject) on any failure — never a
    different status per failure mode, mirroring `security.py`'s uniform
    401 for REST."""
    token = websocket.query_params.get("token")
    if not token:
        return None
    try:
        claims = decode_access_token(token)
        user_id = claims.get("sub")
        if user_id is None:
            return None
    except Exception:
        return None

    user = db.get(User, user_id)
    if user is None:
        return None

    membership = (
        db.query(Membership)
        .filter(Membership.org_id == org_id, Membership.user_id == user.id)
        .first()
    )
    if membership is None:
        return None
    return user, membership


@ws_router.websocket("/ws/orgs/{org_id}/incidents/{incident_id}")
async def incident_timeline_socket(
    websocket: WebSocket,
    org_id: UUID,
    incident_id: UUID,
    db: Session = Depends(get_db),
) -> None:
    """Per-incident live feed (plan Section 3). Rejected at handshake (close
    before accept — functionally equivalent to close code 4403, TLC-17) for
    an invalid/missing token, a non-member of `org_id`, or an incident that
    doesn't exist/isn't in `org_id` (same "cross-org looks like not-found"
    stance as the REST routes, just expressed as a rejected handshake since
    a WS can't return a 404 body)."""
    auth = await _authenticate_ws(websocket, db, org_id)
    if auth is None:
        await websocket.close(code=WS_FORBIDDEN)
        return
    user, membership = auth

    incident = (
        org_scoped_query(db, Incident, org_id).filter(Incident.id == incident_id).first()
    )
    if incident is None:
        await websocket.close(code=WS_FORBIDDEN)
        return

    await manager.connect_incident(org_id, incident_id, user.id, websocket)
    try:
        while True:
            # This channel is server -> client only; we still need to await
            # something so the connection's disconnect is observed promptly.
            await websocket.receive_text()
    except WebSocketDisconnect:
        pass
    finally:
        manager.disconnect_incident(incident_id, websocket)


@ws_router.websocket("/ws/orgs/{org_id}/incidents")
async def org_incident_list_socket(
    websocket: WebSocket,
    org_id: UUID,
    db: Session = Depends(get_db),
) -> None:
    """Per-org incident-list feed (used by the dashboard for live row
    updates). Same auth pattern as the per-incident channel, scoped to
    `org_id` only."""
    auth = await _authenticate_ws(websocket, db, org_id)
    if auth is None:
        await websocket.close(code=WS_FORBIDDEN)
        return
    user, membership = auth

    await manager.connect_org(org_id, user.id, websocket)
    try:
        while True:
            await websocket.receive_text()
    except WebSocketDisconnect:
        pass
    finally:
        manager.disconnect_org(org_id, websocket)
