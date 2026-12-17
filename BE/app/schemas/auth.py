from typing import List
from uuid import UUID

from pydantic import BaseModel, EmailStr, Field, field_validator


class SignupRequest(BaseModel):
    email: EmailStr
    # Spec (AUTH-04) only requires a non-empty password server-side; the
    # "8+ characters" copy on the signup screen is a hint, not an enforced
    # password-strength policy (design doc: "spec doesn't mandate a policy").
    password: str = Field(min_length=1, max_length=128)

    @field_validator("password")
    @classmethod
    def password_not_blank(cls, v: str) -> str:
        if not v.strip():
            raise ValueError("Password is required.")
        return v


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1)


class UserPublic(BaseModel):
    """Public-safe user representation — NEVER includes password/password_hash."""

    id: UUID
    email: str

    model_config = {"from_attributes": True}


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"


class SignupResponse(TokenResponse):
    user: UserPublic


class OrganizationMembership(BaseModel):
    """Shape of one entry in `/api/auth/me`'s `organizations` list, produced
    by joining `memberships` -> `organizations` (see `GET /api/auth/me` and
    `GET /api/orgs` in app/routers/organizations.py, which reuses this same
    schema). Field names (`org_id`, `name`, `role`) are load-bearing — the
    frontend Org Selector / switcher / redirect logic depends on them.
    """

    org_id: UUID
    name: str
    role: str


class MeResponse(BaseModel):
    id: UUID
    email: str
    organizations: List[OrganizationMembership] = Field(default_factory=list)
