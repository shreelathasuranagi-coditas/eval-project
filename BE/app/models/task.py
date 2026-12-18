import uuid
from datetime import datetime
from typing import Optional

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, Index, String, Text, func
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base

# Fixed, non-configurable value set (task-tracking-plan.md Section 2) —
# enforced via a CHECK constraint, mirrored by the Pydantic Literal in
# app/schemas/tasks.py and by alembic/versions/0007_create_tasks.py.
# Deliberately no parent_task_id/labels/tags/template_id/recurrence columns
# anywhere on this model (TASK-07/08/16).
TASK_STATUSES = ("to_do", "in_progress", "done")


class Task(Base):
    """A single resolution action item scoped to one incident
    (task-tracking-plan.md Section 2). Tasks only ever exist in the context
    of their parent incident — there is no standalone task lookup route and
    no cross-incident aggregated view (TASK-01/03/04/23).
    """

    __tablename__ = "tasks"
    __table_args__ = (
        CheckConstraint(
            f"status IN ({', '.join(repr(s) for s in TASK_STATUSES)})",
            name="ck_tasks_status",
        ),
        CheckConstraint("length(trim(title)) > 0", name="ck_tasks_title_not_blank"),
        Index("idx_tasks_incident_id", "incident_id"),
        Index("idx_tasks_org_id", "org_id"),
        Index("idx_tasks_assignee_id", "assignee_id"),
        Index("idx_tasks_incident_status", "incident_id", "status"),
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
    title: Mapped[str] = mapped_column(Text, nullable=False)
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    assignee_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    status: Mapped[str] = mapped_column(
        String(20), nullable=False, default="to_do", server_default="to_do"
    )
    due_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    created_by: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now(), onupdate=func.now()
    )

    assignee: Mapped["User"] = relationship(foreign_keys=[assignee_id])  # noqa: F821
    creator: Mapped["User"] = relationship(foreign_keys=[created_by])  # noqa: F821

    def __repr__(self) -> str:  # pragma: no cover
        return f"<Task id={self.id} incident_id={self.incident_id} status={self.status}>"
