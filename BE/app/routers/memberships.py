"""Member-management endpoints (invite / remove / change-role) layered on
top of the Tenancy Model's `GET /api/orgs/{org_id}/members` (which stays in
app/routers/organizations.py, unchanged, since it's open to any member).

Invite-flow choice (roles-permissions-plan.md Section 2 calls this out as an
implementation choice, not a hard requirement): this implements the
**simple synchronous path** — inviting an email that already has an
IncidentIQ account creates a `memberships` row immediately; inviting an
email with no account returns 404 asking the admin to have that person sign
up first. No `invitations` table, no pending/invited membership state, no
outbound email sending. This keeps the single `memberships` row remain the
sole source of truth for "is this person in this org, and with what role,"
consistent with the tenancy model's design.
"""
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.permissions import require_role
from app.core.tenancy import org_scoped_query
from app.models.membership import Membership
from app.models.role import Role
from app.models.user import User
from app.schemas.organizations import InviteMemberRequest, MemberPublic, RoleUpdateRequest

router = APIRouter(prefix="/api/orgs/{org_id}/members", tags=["members"])


def _sole_remaining_org_admin(db: Session, org_id: UUID, target: Membership) -> bool:
    """True if `target` is currently an org_admin AND is the only one left in
    `org_id` — the guardrail both DELETE and PATCH .../role must honor
    (roles-permissions-plan.md "Last-remaining-Org-Admin")."""
    if target.role != Role.ORG_ADMIN.value:
        return False
    admin_count = (
        org_scoped_query(db, Membership, org_id)
        .filter(Membership.role == Role.ORG_ADMIN.value)
        .count()
    )
    return admin_count <= 1


@router.post("/invite", response_model=MemberPublic, status_code=status.HTTP_201_CREATED)
def invite_member(
    org_id: UUID,
    payload: InviteMemberRequest,
    db: Session = Depends(get_db),
    _admin: Membership = Depends(require_role(Role.ORG_ADMIN)),
) -> MemberPublic:
    """org_admin only (ROLE-08). See module docstring for the invite-flow
    choice: this requires the invited email to already belong to an
    IncidentIQ account."""
    email = payload.email.strip().lower()
    user = db.query(User).filter(User.email == email).first()
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="No IncidentIQ account exists for that email yet. Ask them to sign up first, "
            "then invite them again.",
        )

    existing = (
        org_scoped_query(db, Membership, org_id).filter(Membership.user_id == user.id).first()
    )
    if existing is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This user is already a member of this organization.",
        )

    membership = Membership(org_id=org_id, user_id=user.id, role=payload.role.value)
    db.add(membership)
    db.commit()
    db.refresh(membership)
    return MemberPublic(
        user_id=user.id, email=user.email, role=membership.role, joined_at=membership.created_at
    )


@router.delete("/{user_id}", status_code=status.HTTP_204_NO_CONTENT)
def remove_member(
    org_id: UUID,
    user_id: UUID,
    db: Session = Depends(get_db),
    _admin: Membership = Depends(require_role(Role.ORG_ADMIN)),
) -> None:
    """org_admin only (ROLE-09). 404 if `user_id` isn't a member of `org_id`
    (consistent with the tenancy layer's "never confirm cross-org existence"
    stance); 409 if removing would leave the org with zero org_admins."""
    target = (
        org_scoped_query(db, Membership, org_id).filter(Membership.user_id == user_id).first()
    )
    if target is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Member not found")

    if _sole_remaining_org_admin(db, org_id, target):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An organization must have at least one Org Admin.",
        )

    db.delete(target)
    db.commit()


@router.patch("/{user_id}/role", response_model=MemberPublic)
def update_member_role(
    org_id: UUID,
    user_id: UUID,
    payload: RoleUpdateRequest,
    db: Session = Depends(get_db),
    _admin: Membership = Depends(require_role(Role.ORG_ADMIN)),
) -> MemberPublic:
    """org_admin only (ROLE-04/10). `payload.role` is already validated
    against the `Role` enum by Pydantic (422 on anything else, ROLE-06);
    409 if this would demote the sole remaining org_admin."""
    target = (
        org_scoped_query(db, Membership, org_id).filter(Membership.user_id == user_id).first()
    )
    if target is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Member not found")

    if payload.role != Role.ORG_ADMIN and _sole_remaining_org_admin(db, org_id, target):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An organization must have at least one Org Admin.",
        )

    target.role = payload.role.value
    db.commit()
    db.refresh(target)
    return MemberPublic(
        user_id=target.user_id, email=target.user.email, role=target.role, joined_at=target.created_at
    )
