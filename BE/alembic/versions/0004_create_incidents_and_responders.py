"""create incidents and incident_responders tables

Revision ID: 0004
Revises: 0003
Create Date: 2026-12-18

Incident Lifecycle module (plans/incident-lifecycle-plan.md Section 2):
the core `incidents` table (fixed SEV1-4 severity and fixed-order status
via CHECK constraints, never a configurable lookup table) plus the
`incident_responders` many-to-many join table.
"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

# revision identifiers, used by Alembic.
revision: str = "0004"
down_revision: Union[str, None] = "0003"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "incidents",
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
        sa.Column("title", sa.String(length=300), nullable=False),
        sa.Column("description", sa.Text(), nullable=False),
        sa.Column("severity", sa.String(length=10), nullable=False),
        sa.Column(
            "status", sa.String(length=20), nullable=False, server_default="investigating"
        ),
        sa.Column("affected_component", sa.String(length=200), nullable=False),
        sa.Column("source", sa.String(length=10), nullable=False, server_default="manual"),
        sa.Column(
            "declared_by_user_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column(
            "incident_commander_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("resolved_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
        sa.CheckConstraint(
            "severity IN ('SEV1', 'SEV2', 'SEV3', 'SEV4')", name="ck_incidents_severity"
        ),
        sa.CheckConstraint(
            "status IN ('investigating', 'identified', 'monitoring', 'resolved')",
            name="ck_incidents_status",
        ),
        sa.CheckConstraint("source IN ('manual', 'api')", name="ck_incidents_source"),
    )
    op.create_index("idx_incidents_org_id", "incidents", ["org_id"])
    op.create_index("idx_incidents_org_status", "incidents", ["org_id", "status"])
    op.create_index("idx_incidents_org_severity", "incidents", ["org_id", "severity"])
    op.create_index("idx_incidents_org_created_at", "incidents", ["org_id", "created_at"])

    op.create_table(
        "incident_responders",
        sa.Column(
            "id",
            postgresql.UUID(as_uuid=True),
            primary_key=True,
            server_default=sa.text("gen_random_uuid()"),
        ),
        sa.Column(
            "incident_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("incidents.id", ondelete="CASCADE"),
            nullable=False,
        ),
        # Denormalized for tenant-scoped queries/RLS without a join.
        sa.Column("org_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column(
            "user_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "assigned_by_user_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "assigned_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
        sa.UniqueConstraint(
            "incident_id", "user_id", name="uq_incident_responders_incident_id_user_id"
        ),
    )
    op.create_index(
        "idx_incident_responders_incident_id", "incident_responders", ["incident_id"]
    )


def downgrade() -> None:
    op.drop_index("idx_incident_responders_incident_id", table_name="incident_responders")
    op.drop_table("incident_responders")
    op.drop_index("idx_incidents_org_created_at", table_name="incidents")
    op.drop_index("idx_incidents_org_severity", table_name="incidents")
    op.drop_index("idx_incidents_org_status", table_name="incidents")
    op.drop_index("idx_incidents_org_id", table_name="incidents")
    op.drop_table("incidents")
