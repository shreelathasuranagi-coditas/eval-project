import re
from typing import List

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import get_current_user
from app.core.tenancy import get_active_membership, org_scoped_query
from app.models.membership import Membership
from app.models.organization import Organization
from app.models.role import Role
from app.models.user import User
from app.schemas.auth import OrganizationMembership
from app.schemas.organizations import MemberPublic, OrgCreateRequest, OrgCreateResponse, OrgDetail

router = APIRouter(prefix="/api/orgs", tags=["organizations"])

# The creator of a new org always becomes org_admin in the same transaction —
# see app.models.role.Role for the authoritative role enum (Roles & Permissions module).
ORG_ADMIN_ROLE = Role.ORG_ADMIN.value


def _slugify(name: str) -> str:
    slug = re.sub(r"[^a-z0-9]+", "-", name.strip().lower()).strip("-")
    return slug or "org"


def _unique_slug(db: Session, name: str) -> str:
    base = _slugify(name)
    slug = base
    suffix = 2
    while db.query(Organization).filter(Organization.slug == slug).first() is not None:
        slug = f"{base}-{suffix}"
        suffix += 1
    return slug


@router.post("", response_model=OrgCreateResponse, status_code=status.HTTP_201_CREATED)
def create_organization(
    payload: OrgCreateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> OrgCreateResponse:
    """Creates a new organization; the caller becomes `org_admin` in the
    same transaction (TEN-01/02/03 — independent orgs, no shared state)."""
    org = Organization(name=payload.name, slug=_unique_slug(db, payload.name))
    db.add(org)
    db.flush()  # assigns org.id before the membership row references it, same transaction

    membership = Membership(org_id=org.id, user_id=current_user.id, role=ORG_ADMIN_ROLE)
    db.add(membership)
    db.commit()
    db.refresh(org)

    return OrgCreateResponse(org=OrgDetail.model_validate(org), role=ORG_ADMIN_ROLE)


@router.get("", response_model=List[OrganizationMembership])
def list_my_organizations(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> List[OrganizationMembership]:
    """Lists the current user's organizations — powers the switcher and the
    post-login redirect decision (0 / 1 / 2+ orgs). Deliberately scoped by
    `user_id`, not `org_id` — this is the one endpoint that is NOT org-scoped
    by design, since its whole purpose is listing across orgs."""
    rows = (
        db.query(Membership, Organization)
        .join(Organization, Membership.org_id == Organization.id)
        .filter(Membership.user_id == current_user.id)
        .all()
    )
    return [
        OrganizationMembership(org_id=org.id, name=org.name, role=membership.role)
        for membership, org in rows
    ]


@router.get("/{org_id}", response_model=OrgDetail)
def get_organization(
    membership: Membership = Depends(get_active_membership),
    db: Session = Depends(get_db),
) -> OrgDetail:
    """404 if the caller isn't a member of `org_id` (enforced by
    `get_active_membership` before this handler body ever runs)."""
    org = db.query(Organization).filter(Organization.id == membership.org_id).first()
    if org is None:  # pragma: no cover — defensive; FK guarantees this can't happen
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Organization not found")
    return OrgDetail.model_validate(org)


@router.get("/{org_id}/members", response_model=List[MemberPublic])
def list_members(
    membership: Membership = Depends(get_active_membership),
    db: Session = Depends(get_db),
) -> List[MemberPublic]:
    """Lists members of `org_id`. Requires membership (any role) — Roles &
    Permissions module layers role-gated member-management endpoints
    (invite/remove/change-role) on top of this same `get_active_membership`
    dependency."""
    memberships = org_scoped_query(db, Membership, membership.org_id).all()
    return [
        MemberPublic(user_id=m.user.id, email=m.user.email, role=m.role, joined_at=m.created_at)
        for m in memberships
    ]
