import uuid
from datetime import datetime
from typing import Any, List, Optional

from sqlalchemy import DateTime, ForeignKey, Index, String, Text, UniqueConstraint, func
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base


class Postmortem(Base):
    """Exactly one structured postmortem document per resolved incident
    (postmortem-documentation-plan.md Section 2).

    Five logical sections are modeled as fixed columns (`summary`,
    `root_cause`, `impact`, `timeline`, `action_items`) rather than a
    dynamic `sections` JSONB keyed by name — this structurally prevents
    adding/renaming/reordering sections (PM-17/18). There are deliberately
    no approval/reviewer/publish-flag columns anywhere on this model
    (PM-19/20).
    """

    __tablename__ = "postmortems"
    __table_args__ = (
        UniqueConstraint("incident_id", name="uq_postmortems_incident_id"),
        Index("idx_postmortems_org_id", "org_id"),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    org_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("organizations.id", ondelete="CASCADE"), nullable=False
    )
    incident_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("incidents.id", ondelete="CASCADE"), nullable=False
    )

    summary: Mapped[str] = mapped_column(Text, nullable=False, default="", server_default="")
    root_cause: Mapped[str] = mapped_column(Text, nullable=False, default="", server_default="")
    impact: Mapped[str] = mapped_column(Text, nullable=False, default="", server_default="")

    # list[{"id", "source", "timestamp", "label", "actor", "seeded", "edited"}]
    timeline: Mapped[List[Any]] = mapped_column(JSONB, nullable=False, default=list, server_default="[]")
    # list[{"id", "text", "created_at"}]
    action_items: Mapped[List[Any]] = mapped_column(JSONB, nullable=False, default=list, server_default="[]")

    generated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now(), onupdate=func.now()
    )

    summary_updated_by: Mapped[Optional[uuid.UUID]] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    summary_updated_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    root_cause_updated_by: Mapped[Optional[uuid.UUID]] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    root_cause_updated_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    impact_updated_by: Mapped[Optional[uuid.UUID]] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    impact_updated_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True
    )

    def __repr__(self) -> str:  # pragma: no cover
        return f"<Postmortem id={self.id} incident_id={self.incident_id}>"
