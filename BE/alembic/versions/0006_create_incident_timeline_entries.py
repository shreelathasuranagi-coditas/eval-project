"""create incident_timeline_entries table

Revision ID: 0006
Revises: 0005
Create Date: 2026-12-18

Incident Timeline & Communication module
(plans/incident-timeline-communication-plan.md Section 2): the single
chronological, attributed log of status changes, responder actions, and
manually posted updates for an incident, plus the per-update
"published to status page" flag the public status page endpoint reads from.
"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

# revision identifiers, used by Alembic.
revision: str = "0006"
down_revision: Union[str, None] = "0005"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "incident_timeline_entries",
        sa.Column(
            "id",
            postgresql.UUID(as_uuid=True),
            primary_key=True,
            server_default=sa.text("gen_random_uuid()"),
        ),
        sa.Column(
            "org_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("organizations.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "incident_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("incidents.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("entry_type", sa.String(length=20), nullable=False),
        sa.Column(
            "author_user_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("payload", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column(
            "published_to_status_page",
            sa.Boolean(),
            nullable=False,
            server_default=sa.text("false"),
        ),
        sa.Column(
            "occurred_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
        sa.CheckConstraint(
            "entry_type IN ('status_change', 'responder_action', 'manual_update')",
            name="ck_timeline_entry_type",
        ),
        sa.CheckConstraint(
            "entry_type <> 'manual_update' OR (payload ? 'text')",
            name="ck_timeline_manual_update_has_text",
        ),
        sa.CheckConstraint(
            "(entry_type = 'manual_update') OR (published_to_status_page = false)",
            name="ck_timeline_published_only_manual_update",
        ),
    )
    op.create_index(
        "idx_timeline_org_id", "incident_timeline_entries", ["org_id"]
    )
    op.create_index(
        "idx_timeline_incident_occurred_at",
        "incident_timeline_entries",
        ["incident_id", "occurred_at"],
    )
    op.create_index(
        "idx_timeline_published",
        "incident_timeline_entries",
        ["incident_id", "published_to_status_page"],
        postgresql_where=sa.text("published_to_status_page = true"),
    )


def downgrade() -> None:
    op.drop_index("idx_timeline_published", table_name="incident_timeline_entries")
    op.drop_index("idx_timeline_incident_occurred_at", table_name="incident_timeline_entries")
    op.drop_index("idx_timeline_org_id", table_name="incident_timeline_entries")
    op.drop_table("incident_timeline_entries")
