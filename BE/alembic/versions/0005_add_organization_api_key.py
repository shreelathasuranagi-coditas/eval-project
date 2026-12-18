"""add organizations.api_key for the inbound incident webhook

Revision ID: 0005
Revises: 0004
Create Date: 2026-12-18

Incident Lifecycle module: `POST /api/incidents` (the generic inbound
webhook) authenticates with a per-org API key rather than a session JWT
(incident-lifecycle-plan.md Section 3). No dedicated org-settings/API-key
module exists yet, so a single auto-generated key per org is added here as
a minimal stand-in — a future org-settings module can add rotation/
multiple-keys-per-org without changing this column's role as "the"
org-scoped shared secret for inbound integrations.
"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

# revision identifiers, used by Alembic.
revision: str = "0005"
down_revision: Union[str, None] = "0004"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "organizations",
        sa.Column(
            "api_key",
            sa.String(length=64),
            nullable=False,
            server_default=sa.text("replace(gen_random_uuid()::text, '-', '')"),
        ),
    )
    op.create_index("ix_organizations_api_key", "organizations", ["api_key"], unique=True)


def downgrade() -> None:
    op.drop_index("ix_organizations_api_key", table_name="organizations")
    op.drop_column("organizations", "api_key")
