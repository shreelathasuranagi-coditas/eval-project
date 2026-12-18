import uuid
from datetime import datetime
from typing import Optional

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, Index, String, Text, UniqueConstraint, func
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base

# Fixed, non-configurable value sets (incident-lifecycle-plan.md Section 2) —
# enforced here via CHECK constraints (not a lookup table) so they can never
# be made configurable by data, mirrored by the Pydantic Literal/enum schemas
# in app/schemas/incidents.py and by alembic/versions/0004_*.
SEVERITIES = ("SEV1", "SEV2", "SEV3", "SEV4")
# Fixed, ordered sequence — app/routers/incidents.py::validate_transition is
# the single place that walks this order; never compare statuses elsewhere.
STATUSES = ("investigating", "identified", "monitoring", "resolved")
SOURCES = ("manual", "api")


class Incident(Base):
    """The core incident record (incident-lifecycle-plan.md Section 2).

    `org_id` is the mandatory tenant-scoping column — every query against
    this table must go through `app.core.tenancy.org_scoped_query` (or
    equivalent org_id-first filtering), never `Incident.id == ...` alone
    (INC-27 / cross-org 404, not 403).
    """

    __tablename__ = "incidents"
    __table_args__ = (
        CheckConstraint(
            f"severity IN ({', '.join(repr(s) for s in SEVERITIES)})",
            name="ck_incidents_severity",
        ),
        CheckConstraint(
            f"status IN ({', '.join(repr(s) for s in STATUSES)})",
            name="ck_incidents_status",
        ),
        CheckConstraint(
            f"source IN ({', '.join(repr(s) for s in SOURCES)})",
            name="ck_incidents_source",
        ),
        Index("idx_incidents_org_id", "org_id"),
        Index("idx_incidents_org_status", "org_id", "status"),
        Index("idx_incidents_org_severity", "org_id", "severity"),
        Index("idx_incidents_org_created_at", "org_id", "created_at"),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    org_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("organizations.id", ondelete="CASCADE"), nullable=False
    )
    title: Mapped[str] = mapped_column(String(300), nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    severity: Mapped[str] = mapped_column(String(10), nullable=False)
    status: Mapped[str] = mapped_column(
        String(20), nullable=False, default="investigating", server_default="investigating"
    )
    affected_component: Mapped[str] = mapped_column(String(200), nullable=False)
    source: Mapped[str] = mapped_column(
        String(10), nullable=False, default="manual", server_default="manual"
    )
    # Nullable: API-created incidents may have no authenticated declaring user.
    declared_by_user_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    # Must be an org member; app-layer check (app/routers/incidents.py)
    # restricts candidates to Responder/Org Admin role.
    incident_commander_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    resolved_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now(), onupdate=func.now()
    )

    responders: Mapped[list["IncidentResponder"]] = relationship(
        back_populates="incident", cascade="all, delete-orphan"
    )
    declared_by: Mapped[Optional["User"]] = relationship(  # noqa: F821
        foreign_keys=[declared_by_user_id]
    )
    commander: Mapped[Optional["User"]] = relationship(  # noqa: F821
        foreign_keys=[incident_commander_id]
    )

    def __repr__(self) -> str:  # pragma: no cover
        return f"<Incident id={self.id} org_id={self.org_id} status={self.status}>"


class IncidentResponder(Base):
    """Join table for the many-to-many "responders added to an incident"
    relationship — separate from the single `incident_commander_id` FK on
    `Incident` since any number of responders can be added.
    """

    __tablename__ = "incident_responders"
    __table_args__ = (
        UniqueConstraint(
            "incident_id", "user_id", name="uq_incident_responders_incident_id_user_id"
        ),
        Index("idx_incident_responders_incident_id", "incident_id"),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    incident_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("incidents.id", ondelete="CASCADE"), nullable=False
    )
    # Denormalized for tenant-scoped queries/RLS without a join.
    org_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    assigned_by_user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    assigned_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )

    incident: Mapped["Incident"] = relationship(back_populates="responders")
    user: Mapped["User"] = relationship(foreign_keys=[user_id])  # noqa: F821

    def __repr__(self) -> str:  # pragma: no cover
        return f"<IncidentResponder incident_id={self.incident_id} user_id={self.user_id}>"
