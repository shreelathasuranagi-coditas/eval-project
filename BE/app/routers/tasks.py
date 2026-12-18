"""Task Tracking module (plans/task-tracking-plan.md).

Owns the `tasks` table and the incident-scoped task CRUD routes. Tasks are
never reachable except through their parent incident (TASK-01/23) — there
is deliberately no `org_id` segment in this router's prefix (unlike
`app/routers/incidents.py`); the incident's `org_id` is resolved from the
incident row itself and checked against the caller's membership, same
"cross-org looks like not-found" stance used elsewhere in this codebase.

Broadcasts `task.created`/`task.updated`/`task.deleted` over the Timeline
module's existing per-incident WebSocket channel
(`app.core.websocket_manager.manager` / `schedule_broadcast`) rather than
building a separate task channel (task-tracking-plan.md Section 3).
"""
from typing import List, Optional
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import get_current_user
from app.core.websocket_manager import manager, schedule_broadcast
from app.models.incident import Incident, IncidentResponder
from app.models.membership import Membership
from app.models.role import Role
from app.models.task import TASK_STATUSES, Task
from app.models.user import User
from app.schemas.tasks import TaskAssigneePublic, TaskCreateRequest, TaskPublic, TaskUpdateRequest

router = APIRouter(prefix="/api/incidents/{incident_id}/tasks", tags=["tasks"])


def _get_incident_and_membership(
    db: Session, incident_id: UUID, current_user: User
) -> tuple[Incident, Membership]:
    """Resolves the parent incident and the caller's membership in its org.

    404 — never 403 — for "incident doesn't exist" and "incident exists in
    an org the caller isn't a member of" alike, mirroring
    `get_active_membership`/`_get_incident_or_404` elsewhere in this
    codebase (avoids leaking cross-tenant existence).
    """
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


def require_incident_write_access(
    incident_id: UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> tuple[Incident, Membership]:
    """Shared permission dependency for the three mutating task endpoints
    (task-tracking-plan.md "Permission helper"):

    - Org Admin: any incident in their org.
    - Responder: only if a participant (responder) on this incident, OR the
      incident's commander — "part of this incident" (TASK-25/26).
    - Viewer: always 403 (TASK-27/28).
    """
    incident, membership = _get_incident_and_membership(db, incident_id, current_user)

    if membership.role == Role.ORG_ADMIN.value:
        return incident, membership

    if membership.role == Role.RESPONDER.value:
        is_participant = (
            incident.incident_commander_id == membership.user_id
            or db.query(IncidentResponder)
            .filter(
                IncidentResponder.incident_id == incident.id,
                IncidentResponder.user_id == membership.user_id,
            )
            .first()
            is not None
        )
        if is_participant:
            return incident, membership
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only responders assigned to this incident may manage its tasks.",
        )

    # Viewer (or any other role).
    raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Insufficient permissions")


def _get_task_or_404(db: Session, incident_id: UUID, task_id: UUID) -> Task:
    task = (
        db.query(Task)
        .filter(Task.id == task_id, Task.incident_id == incident_id)
        .first()
    )
    if task is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Task not found")
    return task


def _validate_assignee(db: Session, org_id: UUID, assignee_id: UUID) -> None:
    member = (
        db.query(Membership)
        .filter(Membership.org_id == org_id, Membership.user_id == assignee_id)
        .first()
    )
    if member is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Assignee must be a member of this incident's organization.",
        )


def _to_public(task: Task) -> TaskPublic:
    return TaskPublic(
        id=task.id,
        incident_id=task.incident_id,
        title=task.title,
        description=task.description,
        assignee=TaskAssigneePublic(id=task.assignee.id, email=task.assignee.email),
        status=task.status,
        due_at=task.due_at,
        created_at=task.created_at,
        updated_at=task.updated_at,
    )


def _broadcast(event_type: str, incident_id: UUID, task: Optional[Task]) -> None:
    message = {
        "type": event_type,
        "incident_id": str(incident_id),
        "data": _to_public(task).model_dump(mode="json") if task is not None else None,
    }
    schedule_broadcast(manager.broadcast_to_incident(incident_id, message))


@router.get("", response_model=List[TaskPublic])
def list_tasks(
    incident_id: UUID,
    status_filter: Optional[str] = Query(default=None, alias="status"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> List[TaskPublic]:
    """Any authenticated org member (Org Admin, Responder, Viewer) — read
    access per TASK-29."""
    _get_incident_and_membership(db, incident_id, current_user)

    query = db.query(Task).filter(Task.incident_id == incident_id)
    if status_filter:
        if status_filter not in TASK_STATUSES:
            raise HTTPException(status_code=422, detail="Invalid status filter value.")
        query = query.filter(Task.status == status_filter)

    tasks = query.order_by(Task.created_at.asc()).all()
    return [_to_public(t) for t in tasks]


@router.post("", response_model=TaskPublic, status_code=status.HTTP_201_CREATED)
def create_task(
    incident_id: UUID,
    payload: TaskCreateRequest,
    db: Session = Depends(get_db),
    access: tuple[Incident, Membership] = Depends(require_incident_write_access),
) -> TaskPublic:
    incident, membership = access
    _validate_assignee(db, incident.org_id, payload.assignee_id)

    task = Task(
        org_id=incident.org_id,
        incident_id=incident.id,
        title=payload.title,
        description=payload.description,
        assignee_id=payload.assignee_id,
        status=payload.status,
        due_at=payload.due_at,
        created_by=membership.user_id,
    )
    db.add(task)
    db.commit()
    db.refresh(task)

    _broadcast("task.created", incident.id, task)
    return _to_public(task)


@router.patch("/{task_id}", response_model=TaskPublic)
def update_task(
    incident_id: UUID,
    task_id: UUID,
    payload: TaskUpdateRequest,
    db: Session = Depends(get_db),
    access: tuple[Incident, Membership] = Depends(require_incident_write_access),
) -> TaskPublic:
    incident, _membership = access
    task = _get_task_or_404(db, incident_id, task_id)

    if payload.title is not None:
        task.title = payload.title
    if payload.description is not None:
        task.description = payload.description
    if payload.assignee_id is not None:
        _validate_assignee(db, incident.org_id, payload.assignee_id)
        task.assignee_id = payload.assignee_id
    if payload.status is not None:
        # Direct status jumps are always valid — no ordering enforced (TASK-22).
        task.status = payload.status
    if "due_at" in payload.model_fields_set:
        task.due_at = payload.due_at

    db.commit()
    db.refresh(task)

    _broadcast("task.updated", incident.id, task)
    return _to_public(task)


@router.delete("/{task_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_task(
    incident_id: UUID,
    task_id: UUID,
    db: Session = Depends(get_db),
    access: tuple[Incident, Membership] = Depends(require_incident_write_access),
) -> None:
    incident, _membership = access
    task = _get_task_or_404(db, incident_id, task_id)

    db.delete(task)
    db.commit()

    # Deleted-task events carry only the id since the row is gone.
    schedule_broadcast(
        manager.broadcast_to_incident(
            incident.id,
            {"type": "task.deleted", "incident_id": str(incident.id), "data": {"id": str(task_id)}},
        )
    )
