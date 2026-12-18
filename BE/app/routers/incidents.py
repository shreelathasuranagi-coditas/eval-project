"""Incident Lifecycle module (plans/incident-lifecycle-plan.md).

Owns the core incident record: fixed SEV1-4 severity, a fixed forward-only
status sequence (investigating -> identified -> monitoring -> resolved),
manual declaration + a generic inbound webhook, and manual commander/
responder staffing. Does not own the timeline feed, task tracking, or
postmortems (see app/core/events.py for the hand-off seam to the Timeline
& Communication module).

Every org-scoped endpoint here composes `get_active_membership` (404 for
non-members) and, for mutating endpoints, `require_role(RESPONDER,
ORG_ADMIN)` (403 for insufficient role) — same pattern as
app/routers/memberships.py.
"""
from typing import List, Optional
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.events import record_timeline_entry
from app.core.permissions import require_role
from app.core.tenancy import get_active_membership, org_scoped_query
from app.models.incident import STATUSES, Incident, IncidentResponder
from app.models.membership import Membership
from app.models.organization import Organization
from app.models.role import Role
from app.models.user import User
from app.schemas.incidents import (
    CommanderAssignRequest,
    IncidentCreateRequest,
    IncidentDetail,
    IncidentSummary,
    IncidentUpdateRequest,
    ResponderAssignRequest,
    ResponderPublic,
    TransitionRequest,
    WebhookIncidentCreateRequest,
)

router = APIRouter(prefix="/api/orgs/{org_id}/incidents", tags=["incidents"])

# Generic inbound webhook — deliberately NOT under /api/orgs/{org_id}/... and
# NOT behind get_current_user/get_active_membership: it authenticates via a
# per-org API key instead of a session JWT (incident-lifecycle-plan.md
# "Inbound webhook").
webhook_router = APIRouter(prefix="/api/incidents", tags=["incidents-webhook"])

MUTATOR_ROLES = (Role.RESPONDER, Role.ORG_ADMIN)


def validate_transition(current: str, target: str) -> None:
    """Single-step, forward-only status transitions (INC-09-11/13). Raises
    409 — not 400/422 — since this is a conflict with the resource's current
    state, mirroring the plan's documented error case."""
    if target not in STATUSES:
        raise HTTPException(status_code=422, detail="Invalid status value.")
    current_index = STATUSES.index(current)
    target_index = STATUSES.index(target)
    if target_index != current_index + 1:
        if current_index + 1 < len(STATUSES):
            expected = STATUSES[current_index + 1]
            detail = f"Invalid transition: status can only advance one step at a time (expected '{expected}')."
        else:
            detail = "Invalid transition: this incident is already resolved, a terminal state."
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=detail)


def _get_incident_or_404(db: Session, org_id: UUID, incident_id: UUID) -> Incident:
    incident = (
        org_scoped_query(db, Incident, org_id).filter(Incident.id == incident_id).first()
    )
    if incident is None:
        # Same 404 for "doesn't exist" and "exists in another org" (INC-27).
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Incident not found")
    return incident


def _member_or_400(db: Session, org_id: UUID, user_id: UUID) -> Membership:
    membership = (
        org_scoped_query(db, Membership, org_id).filter(Membership.user_id == user_id).first()
    )
    if membership is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="That user is not a member of this organization.",
        )
    return membership


def _to_summary(db: Session, incident: Incident) -> IncidentSummary:
    # Task Tracking module's table — imported lazily here (rather than at
    # module level) to keep this module's only hard dependency on that one
    # being this single read, not an import-time coupling.
    from app.models.task import Task

    task_count = db.query(Task).filter(Task.incident_id == incident.id).count()
    return IncidentSummary(
        id=incident.id,
        title=incident.title,
        severity=incident.severity,
        status=incident.status,
        affected_component=incident.affected_component,
        source=incident.source,
        incident_commander_id=incident.incident_commander_id,
        commander_email=incident.commander.email if incident.commander else None,
        responder_count=len(incident.responders),
        task_count=task_count,
        created_at=incident.created_at,
        resolved_at=incident.resolved_at,
    )


def _to_detail(incident: Incident) -> IncidentDetail:
    return IncidentDetail(
        id=incident.id,
        org_id=incident.org_id,
        title=incident.title,
        description=incident.description,
        severity=incident.severity,
        status=incident.status,
        affected_component=incident.affected_component,
        source=incident.source,
        declared_by_user_id=incident.declared_by_user_id,
        declared_by_email=incident.declared_by.email if incident.declared_by else None,
        incident_commander_id=incident.incident_commander_id,
        commander_email=incident.commander.email if incident.commander else None,
        responders=[
            ResponderPublic(user_id=r.user_id, email=r.user.email, assigned_at=r.assigned_at)
            for r in incident.responders
        ],
        created_at=incident.created_at,
        updated_at=incident.updated_at,
        resolved_at=incident.resolved_at,
    )


@router.get("", response_model=List[IncidentSummary])
def list_incidents(
    org_id: UUID,
    status_filter: Optional[str] = Query(default="active", alias="status"),
    severity: Optional[List[str]] = Query(default=None),
    membership: Membership = Depends(get_active_membership),
    db: Session = Depends(get_db),
) -> List[IncidentSummary]:
    """Any authenticated org role. `status` is `active` (default, = not
    resolved) | `all` | `resolved`; `severity` is a repeatable query param
    for a multi-select filter."""
    query = org_scoped_query(db, Incident, membership.org_id)
    if status_filter == "active":
        query = query.filter(Incident.status != "resolved")
    elif status_filter == "resolved":
        query = query.filter(Incident.status == "resolved")
    # status_filter == "all" (or anything else): no status filter applied.

    if severity:
        query = query.filter(Incident.severity.in_(severity))

    incidents = query.order_by(Incident.created_at.desc()).all()
    return [_to_summary(db, i) for i in incidents]


@router.post("", response_model=IncidentSummary, status_code=status.HTTP_201_CREATED)
def declare_incident(
    org_id: UUID,
    payload: IncidentCreateRequest,
    db: Session = Depends(get_db),
    membership: Membership = Depends(require_role(*MUTATOR_ROLES)),
) -> IncidentSummary:
    """Responder/Org Admin only (INC-15-17). Always starts in
    `investigating` with `source='manual'`, regardless of request body
    (INC-08/23/24) — no commander/responders are auto-assigned (INC-32)."""
    incident = Incident(
        org_id=membership.org_id,
        title=payload.title,
        description=payload.description,
        severity=payload.severity,
        affected_component=payload.affected_component,
        status="investigating",
        source="manual",
        declared_by_user_id=membership.user_id,
    )
    db.add(incident)
    db.commit()
    db.refresh(incident)

    record_timeline_entry(
        db,
        org_id=membership.org_id,
        incident_id=incident.id,
        entry_type="status_change",
        payload={"from": None, "to": "investigating", "reason": "declared"},
        author_user_id=membership.user_id,
    )
    return _to_summary(db, incident)


@router.get("/{incident_id}", response_model=IncidentDetail)
def get_incident(
    org_id: UUID,
    incident_id: UUID,
    membership: Membership = Depends(get_active_membership),
    db: Session = Depends(get_db),
) -> IncidentDetail:
    """Any authenticated org role; 404 cross-org (INC-27)."""
    incident = _get_incident_or_404(db, membership.org_id, incident_id)
    return _to_detail(incident)


@router.patch("/{incident_id}", response_model=IncidentDetail)
def update_incident(
    org_id: UUID,
    incident_id: UUID,
    payload: IncidentUpdateRequest,
    db: Session = Depends(get_db),
    membership: Membership = Depends(require_role(*MUTATOR_ROLES)),
) -> IncidentDetail:
    """Responder/Org Admin only. Title/severity/description/component are
    editable any time, not just at creation (INC-06); a severity change
    appends a timeline entry."""
    incident = _get_incident_or_404(db, membership.org_id, incident_id)

    if payload.title is not None:
        incident.title = payload.title.strip()
    if payload.affected_component is not None:
        incident.affected_component = payload.affected_component.strip()
    if payload.description is not None:
        incident.description = payload.description.strip()
    if payload.severity is not None and payload.severity != incident.severity:
        old_severity = incident.severity
        incident.severity = payload.severity
        record_timeline_entry(
            db,
            org_id=membership.org_id,
            incident_id=incident.id,
            entry_type="responder_action",
            payload={"action": "severity_changed", "from": old_severity, "to": payload.severity},
            author_user_id=membership.user_id,
        )

    db.commit()
    db.refresh(incident)
    return _to_detail(incident)


@router.post("/{incident_id}/transition", response_model=IncidentDetail)
def transition_incident(
    org_id: UUID,
    incident_id: UUID,
    payload: TransitionRequest,
    db: Session = Depends(get_db),
    membership: Membership = Depends(require_role(*MUTATOR_ROLES)),
) -> IncidentDetail:
    """Responder/Org Admin only. Validated fixed-order, single-step
    transition (409 on invalid); sets `resolved_at` on reaching `resolved`
    (the trigger point the Postmortem module keys off of, INC-12)."""
    incident = _get_incident_or_404(db, membership.org_id, incident_id)
    validate_transition(incident.status, payload.to_status)

    old_status = incident.status
    incident.status = payload.to_status
    if payload.to_status == "resolved":
        from datetime import datetime, timezone

        incident.resolved_at = datetime.now(timezone.utc)

    db.commit()
    db.refresh(incident)

    record_timeline_entry(
        db,
        org_id=membership.org_id,
        incident_id=incident.id,
        entry_type="status_change",
        payload={"from": old_status, "to": payload.to_status},
        author_user_id=membership.user_id,
    )

    if payload.to_status == "resolved":
        # Postmortem / Documentation module hook (postmortem-documentation-
        # plan.md Section 3): auto-generate the draft postmortem the moment
        # the incident reaches `resolved`, after the resolution's own
        # status_change entry has been recorded so it's included in the
        # seeded timeline. Idempotent — see
        # `postmortem_service.generate_draft` — so a retried transition can
        # never create a second row (PM-03).
        from app.core.postmortem_service import generate_draft

        generate_draft(db, incident.id)

    return _to_detail(incident)


@router.post("/{incident_id}/commander", response_model=IncidentDetail)
def assign_commander(
    org_id: UUID,
    incident_id: UUID,
    payload: CommanderAssignRequest,
    db: Session = Depends(get_db),
    membership: Membership = Depends(require_role(*MUTATOR_ROLES)),
) -> IncidentDetail:
    """Responder/Org Admin only. Candidate must be an org member (400
    otherwise, INC-30) holding Responder or Org Admin role (400 otherwise,
    INC-28)."""
    incident = _get_incident_or_404(db, membership.org_id, incident_id)
    candidate = _member_or_400(db, membership.org_id, payload.user_id)
    if candidate.role not in {Role.RESPONDER.value, Role.ORG_ADMIN.value}:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Incident Commander must hold the Responder or Org Admin role.",
        )

    incident.incident_commander_id = payload.user_id
    db.commit()
    db.refresh(incident)

    record_timeline_entry(
        db,
        org_id=membership.org_id,
        incident_id=incident.id,
        entry_type="responder_action",
        payload={"action": "commander_assigned", "user_id": str(payload.user_id)},
        author_user_id=membership.user_id,
    )
    return _to_detail(incident)


@router.delete("/{incident_id}/commander", response_model=IncidentDetail)
def unassign_commander(
    org_id: UUID,
    incident_id: UUID,
    db: Session = Depends(get_db),
    membership: Membership = Depends(require_role(*MUTATOR_ROLES)),
) -> IncidentDetail:
    incident = _get_incident_or_404(db, membership.org_id, incident_id)
    incident.incident_commander_id = None
    db.commit()
    db.refresh(incident)

    record_timeline_entry(
        db,
        org_id=membership.org_id,
        incident_id=incident.id,
        entry_type="responder_action",
        payload={"action": "commander_unassigned"},
        author_user_id=membership.user_id,
    )
    return _to_detail(incident)


@router.post(
    "/{incident_id}/responders", response_model=IncidentDetail, status_code=status.HTTP_201_CREATED
)
def add_responder(
    org_id: UUID,
    incident_id: UUID,
    payload: ResponderAssignRequest,
    db: Session = Depends(get_db),
    membership: Membership = Depends(require_role(*MUTATOR_ROLES)),
) -> IncidentDetail:
    """Responder/Org Admin only. Candidate must be any org member (400
    otherwise, INC-30). Idempotent: adding an already-added responder is a
    no-op rather than a 409, per the plan."""
    incident = _get_incident_or_404(db, membership.org_id, incident_id)
    _member_or_400(db, membership.org_id, payload.user_id)

    existing = next((r for r in incident.responders if r.user_id == payload.user_id), None)
    if existing is None:
        responder = IncidentResponder(
            incident_id=incident.id,
            org_id=membership.org_id,
            user_id=payload.user_id,
            assigned_by_user_id=membership.user_id,
        )
        db.add(responder)
        db.commit()
        db.refresh(incident)

        record_timeline_entry(
            db,
            org_id=membership.org_id,
            incident_id=incident.id,
            entry_type="responder_action",
            payload={"action": "responder_added", "user_id": str(payload.user_id)},
            author_user_id=membership.user_id,
        )
    return _to_detail(incident)


@router.delete("/{incident_id}/responders/{user_id}", status_code=status.HTTP_204_NO_CONTENT)
def remove_responder(
    org_id: UUID,
    incident_id: UUID,
    user_id: UUID,
    db: Session = Depends(get_db),
    membership: Membership = Depends(require_role(*MUTATOR_ROLES)),
) -> None:
    incident = _get_incident_or_404(db, membership.org_id, incident_id)
    responder = (
        db.query(IncidentResponder)
        .filter(
            IncidentResponder.incident_id == incident.id,
            IncidentResponder.user_id == user_id,
            IncidentResponder.org_id == membership.org_id,
        )
        .first()
    )
    if responder is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Responder not found")

    db.delete(responder)
    db.commit()

    record_timeline_entry(
        db,
        org_id=membership.org_id,
        incident_id=incident.id,
        entry_type="responder_action",
        payload={"action": "responder_removed", "user_id": str(user_id)},
        author_user_id=membership.user_id,
    )


@webhook_router.post("", response_model=IncidentSummary, status_code=status.HTTP_201_CREATED)
def declare_incident_via_webhook(
    payload: WebhookIncidentCreateRequest,
    db: Session = Depends(get_db),
) -> IncidentSummary:
    """Generic inbound webhook (incident-lifecycle-plan.md "Inbound
    webhook"): no JWT/session, authenticated by a per-org API key instead.
    Always creates in `investigating` with `source='api'` (INC-23-26), same
    validation as manual creation (all four fields required, severity
    restricted to the fixed scale)."""
    org = db.query(Organization).filter(Organization.api_key == payload.api_key).first()
    if org is None:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid API key")

    incident = Incident(
        org_id=org.id,
        title=payload.title,
        description=payload.description,
        severity=payload.severity,
        affected_component=payload.affected_component,
        status="investigating",
        source="api",
        declared_by_user_id=None,
    )
    db.add(incident)
    db.commit()
    db.refresh(incident)

    record_timeline_entry(
        db,
        org_id=org.id,
        incident_id=incident.id,
        entry_type="status_change",
        payload={"from": None, "to": "investigating", "reason": "declared_via_api"},
        author_user_id=None,
    )
    return _to_summary(db, incident)
