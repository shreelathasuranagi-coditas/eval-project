"""Tenant-scoping primitives every tenant-scoped router must build on.

This is the single choke point for org scoping (tenancy-model-plan.md
section 3 / TEN-18): `get_active_membership` resolves the mandatory
`org_id` path parameter against the caller's `memberships` row, and
`org_scoped_query` is the shared query-building helper that every
tenant-owned table's service layer (incidents, tasks, postmortems, ...,
owned by later modules) should use instead of filtering by
`Model.id == ...` alone.
"""
from typing import Type, TypeVar
from uuid import UUID

from fastapi import Depends, HTTPException, Path, status
from sqlalchemy.orm import Query, Session

from app.core.database import get_db
from app.core.security import get_current_user
from app.models.membership import Membership
from app.models.user import User

ModelT = TypeVar("ModelT")


def get_active_membership(
    org_id: UUID = Path(
        ..., description="Organization ID — mandatory on every tenant-scoped route."
    ),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Membership:
    """FastAPI dependency resolving the caller's membership row for `org_id`.

    Raises 404 — never 403 — when no membership row exists for
    `(org_id, current_user.id)`. This is deliberate (tenancy-model-plan.md
    TEN-09/16): a generic "not found" can't be used by a caller to
    distinguish "this org doesn't exist" from "this org exists but you're
    not a member of it", which would otherwise leak information about
    other tenants.

    Every tenant-scoped router composes this dependency (directly, or via a
    further `require_role(...)` dependency added by the Roles & Permissions
    module) rather than reading `org_id` from anywhere but the URL path —
    there is no ambient/implicit "current org".
    """
    membership = (
        db.query(Membership)
        .filter(Membership.org_id == org_id, Membership.user_id == current_user.id)
        .first()
    )
    if membership is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Organization not found"
        )
    return membership


def org_scoped_query(db: Session, model: Type[ModelT], org_id: UUID) -> Query:
    """Shared query-building helper enforcing `org_id` as the mandatory
    FIRST filter for any tenant-owned table.

    Usage (by this and later modules):
        org_scoped_query(db, Incident, membership.org_id).filter(Incident.id == incident_id).first()

    Never write `db.query(Model).filter(Model.id == some_id)` alone for a
    tenant-owned model — that pattern is exactly what lets a guessed/foreign
    ID resolve across tenants (TEN-09). Route every read AND write
    (create/update/delete) for tenant-owned tables through this helper (or
    an equivalent base-repository method) so scoping can't be silently
    skipped on any one CRUD verb (TEN-18).
    """
    return db.query(model).filter(model.org_id == org_id)
