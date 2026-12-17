"""add CHECK constraint on memberships.role

Revision ID: 0003
Revises: 0002
Create Date: 2026-12-17

Roles & Permissions module: constrains the previously free-text
`memberships.role` column to exactly the three fixed roles
(`org_admin`, `responder`, `viewer`) — the schema-level backstop behind
the Python `Role` enum (`app/models/role.py`) and Pydantic validation,
so no custom/unsupported role value can ever be persisted even via a
direct DB write or a bypassed API layer (ROLE-06).
"""
from typing import Sequence, Union

from alembic import op

# revision identifiers, used by Alembic.
revision: str = "0003"
down_revision: Union[str, None] = "0002"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_check_constraint(
        "ck_memberships_role",
        "memberships",
        "role IN ('org_admin', 'responder', 'viewer')",
    )


def downgrade() -> None:
    op.drop_constraint("ck_memberships_role", "memberships", type_="check")
