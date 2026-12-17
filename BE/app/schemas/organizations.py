from datetime import datetime
from typing import Any, Dict
from uuid import UUID

from pydantic import BaseModel, EmailStr, Field, field_validator

from app.models.role import Role


class OrgCreateRequest(BaseModel):
    name: str = Field(min_length=1, max_length=200)

    @field_validator("name")
    @classmethod
    def name_not_blank(cls, v: str) -> str:
        if not v.strip():
            raise ValueError("Organization name is required.")
        return v.strip()


class OrgDetail(BaseModel):
    id: UUID
    name: str
    slug: str
    created_at: datetime
    updated_at: datetime
    settings: Dict[str, Any]

    model_config = {"from_attributes": True}


class OrgCreateResponse(BaseModel):
    """`POST /api/orgs` response: the new org plus the caller's (always
    `org_admin`) role in it, so the frontend can seed OrgContext without a
    second round trip."""

    org: OrgDetail
    role: str


class MemberPublic(BaseModel):
    user_id: UUID
    email: str
    role: Role
    joined_at: datetime


class InviteMemberRequest(BaseModel):
    """`POST /api/orgs/{org_id}/members/invite` body. See
    `app/routers/memberships.py` for which invite flow this implements
    (synchronous, by-email-if-user-exists — no `invitations` table)."""

    email: EmailStr
    role: Role = Role.VIEWER  # least-privileged default, per the design doc


class RoleUpdateRequest(BaseModel):
    """`PATCH /api/orgs/{org_id}/members/{user_id}/role` body. `role` is
    typed as the `Role` enum so an unsupported value is rejected by Pydantic
    (422) before ever reaching the DB (ROLE-06)."""

    role: Role
