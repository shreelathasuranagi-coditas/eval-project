import uuid
from datetime import datetime
from typing import Any, Dict, Optional

from sqlalchemy import Boolean, CheckConstraint, DateTime, ForeignKey, Index, String, func, text
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base

# Fixed, non-configurable value set (incident-timeline-communication-plan.md
# Section 2) — the three sources a timeline entry can ever come from.
# Mirrored by the Pydantic Literal in app/schemas/timeline.py and by
# alembic/versions/0006_create_incident_timeline_entries.py.
ENTRY_TYPES = ("status_change", "responder_action", "manual_update")


class IncidentTimelineEntry(Base):
    """The single chronological, timestamped, attributed record of
    everything that happened on an incident (incident-timeline-communication-
    plan.md Section 2): automatic status-change entries, responder actions,
    and manually posted free-text updates.

    `org_id` is denormalized onto this table (same pattern as
    `IncidentResponder.org_id`) so tenant-scoped queries never need to join
    through `incidents` just to filter by org. `occurred_at` is the
    authoritative ordering timestamp and is always server-set (never
    client-supplied) — see `app/core/timeline_service.py::record_entry`,
    the only code path that ever inserts a row here.
    """

    __tablename__ = "incident_timeline_entries"
    __table_args__ = (
        CheckConstraint(
            f"entry_type IN ({', '.join(repr(t) for t in ENTRY_TYPES)})",
            name="ck_timeline_entry_type",
        ),
        # Manual updates must carry free text (TLC spec: "payload shapes by
        # entry_type" — manual_update: {"text": "..."})."?" is the Postgres
        # JSONB "does this key exist" operator.
        CheckConstraint(
            "entry_type <> 'manual_update' OR (payload ? 'text')",
            name="ck_timeline_manual_update_has_text",
        ),
        # Structural guarantee (not merely hidden client-side) that
        # status-change/responder-action rows can never be marked published —
        # only a manual_update can ever appear on the public status page.
        CheckConstraint(
            "(entry_type = 'manual_update') OR (published_to_status_page = false)",
            name="ck_timeline_published_only_manual_update",
        ),
        Index("idx_timeline_org_id", "org_id"),
        Index("idx_timeline_incident_occurred_at", "incident_id", "occurred_at"),
        Index(
            "idx_timeline_published",
            "incident_id",
            "published_to_status_page",
            postgresql_where=text("published_to_status_page = true"),
        ),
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
    entry_type: Mapped[str] = mapped_column(String(20), nullable=False)
    # Nullable only for system-generated entries with no human actor (none
    # expected in practice — see plan Section 2 note); the webhook-created
    # incident's declaration entry is the one real example (no JWT subject).
    author_user_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    payload: Mapped[Dict[str, Any]] = mapped_column(JSONB, nullable=False)
    published_to_status_page: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default="false"
    )
    occurred_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )

    author: Mapped[Optional["User"]] = relationship(foreign_keys=[author_user_id])  # noqa: F821

    def __repr__(self) -> str:  # pragma: no cover
        return (
            f"<IncidentTimelineEntry id={self.id} incident_id={self.incident_id} "
            f"entry_type={self.entry_type}>"
        )
