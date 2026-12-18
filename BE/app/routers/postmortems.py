"""Postmortem / Documentation module (plans/postmortem-documentation-plan.md).

Owns the `postmortems` table and its two routes. Draft generation itself
lives in `app/core/postmortem_service.py::generate_draft`, invoked from the
Incident Lifecycle module's resolve-transition handler
(`app/routers/incidents.py::transition_incident`) and, as a lazy safety
net, from `GET` here if a resolved incident somehow has no row yet.

No `org_id` path segment (same "resolve org from the incident, 404 for
non-members" pattern as `app/routers/tasks.py`). No approve/publish
endpoint exists anywhere in this module (PM-19/20).
"""
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.postmortem_service import generate_draft
from app.core.security import get_current_user
from app.models.incident import Incident
from app.models.membership import Membership
from app.models.postmortem import Postmortem
from app.models.role import Role
from app.models.user import User
from app.schemas.postmortem import PostmortemPublic, PostmortemUpdateRequest

router = APIRouter(prefix="/api/incidents/{incident_id}/postmortem", tags=["postmortem"])


def _get_incident_and_membership(
    db: Session, incident_id: UUID, current_user: User
) -> tuple[Incident, Membership]:
    """Same "cross-org looks like not-found" stance as
    `app/routers/tasks.py::_get_incident_and_membership`."""
    incident = db.query(Incident).filter(Incident.id == incident_id).first()
    if incident is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Incident not found")

    membership = (
        db.query(Membership)
        .filter(Membership.org_id == incident.org_id, Membership.user_id == current_user.id)
        .first()
    )
    if membership is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Incident not found")

    return incident, membership


def _email(db: Session, user_id) -> str | None:
    if user_id is None:
        return None
    user = db.get(User, user_id)
    return user.email if user else None


def _to_public(db: Session, pm: Postmortem) -> PostmortemPublic:
    return PostmortemPublic(
        id=pm.id,
        incident_id=pm.incident_id,
        summary=pm.summary,
        root_cause=pm.root_cause,
        impact=pm.impact,
        timeline=pm.timeline,
        action_items=pm.action_items,
        generated_at=pm.generated_at,
        created_at=pm.created_at,
        updated_at=pm.updated_at,
        summary_updated_by=pm.summary_updated_by,
        summary_updated_by_email=_email(db, pm.summary_updated_by),
        summary_updated_at=pm.summary_updated_at,
        root_cause_updated_by=pm.root_cause_updated_by,
        root_cause_updated_by_email=_email(db, pm.root_cause_updated_by),
        root_cause_updated_at=pm.root_cause_updated_at,
        impact_updated_by=pm.impact_updated_by,
        impact_updated_by_email=_email(db, pm.impact_updated_by),
        impact_updated_at=pm.impact_updated_at,
    )


@router.get("")
def get_postmortem(
    incident_id: UUID,
    response: Response,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Any authenticated org member (Org Admin, Responder, Viewer) — read
    access for all three roles (PM-23). Returns `{available: false, status}`
    — not a 404 — for a not-yet-resolved incident, for every role including
    Org Admin (PM-01/02): there is no early-preview capability."""
    incident, _membership = _get_incident_and_membership(db, incident_id, current_user)

    if incident.status != "resolved":
        response.status_code = status.HTTP_200_OK
        return {"available": False, "status": incident.status}

    postmortem = db.query(Postmortem).filter(Postmortem.incident_id == incident_id).first()
    if postmortem is None:
        # Safety net: resolution should have generated this already, but
        # lazily generate rather than 404ing a resolved incident.
        postmortem = generate_draft(db, incident_id)

    return _to_public(db, postmortem)


@router.patch("", response_model=PostmortemPublic)
def update_postmortem(
    incident_id: UUID,
    payload: PostmortemUpdateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> PostmortemPublic:
    """Org Admin: any incident's postmortem. Responder: any *resolved*
    incident's postmortem — deliberately NOT restricted to incidents they
    responded to (PM-22, an intentional asymmetry vs. Task Tracking's
    participant restriction). Viewer: 403 (PM-23/24)."""
    incident, membership = _get_incident_and_membership(db, incident_id, current_user)

    if membership.role not in {Role.ORG_ADMIN.value, Role.RESPONDER.value}:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Insufficient permissions")

    if incident.status != "resolved":
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Postmortem not available")

    postmortem = db.query(Postmortem).filter(Postmortem.incident_id == incident_id).first()
    if postmortem is None:
        postmortem = generate_draft(db, incident_id)

    from datetime import datetime, timezone

    now = datetime.now(timezone.utc)

    if payload.summary is not None:
        postmortem.summary = payload.summary
        postmortem.summary_updated_by = membership.user_id
        postmortem.summary_updated_at = now
    if payload.root_cause is not None:
        postmortem.root_cause = payload.root_cause
        postmortem.root_cause_updated_by = membership.user_id
        postmortem.root_cause_updated_at = now
    if payload.impact is not None:
        postmortem.impact = payload.impact
        postmortem.impact_updated_by = membership.user_id
        postmortem.impact_updated_at = now
    if payload.timeline is not None:
        postmortem.timeline = [item.model_dump(mode="json") for item in payload.timeline]
    if payload.action_items is not None:
        postmortem.action_items = [item.model_dump(mode="json") for item in payload.action_items]

    db.commit()
    db.refresh(postmortem)
    return _to_public(db, postmortem)
