import uuid
from datetime import datetime

from sqlalchemy import DateTime, String, func, text
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base

# Minimal stand-in for an org-settings/API-key management feature, which
# doesn't exist yet as its own module: the Incident Lifecycle module's
# generic inbound webhook (`POST /api/incidents`) needs *some* per-org
# API-key auth mechanism (incident-lifecycle-plan.md Section 3), so a single
# auto-generated key per org is added here rather than inventing a whole
# key-management UI/rotation flow out of scope for this module.


class Organization(Base):
    """A tenant. Every tenant-owned row elsewhere in the system (incidents,
    tasks, postmortems, ...) hangs off `org_id` referencing this table.

    `settings` is a flexible JSONB bag (status page name, etc.) — its actual
    fields are owned by later modules (Roles & Permissions / org-settings
    UI), not this one.
    """

    __tablename__ = "organizations"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    name: Mapped[str] = mapped_column(String(200), nullable=False)
    slug: Mapped[str] = mapped_column(String(220), unique=True, nullable=False, index=True)
    settings: Mapped[dict] = mapped_column(
        JSONB, nullable=False, default=dict, server_default="{}"
    )
    api_key: Mapped[str] = mapped_column(
        String(64),
        unique=True,
        nullable=False,
        default=lambda: uuid.uuid4().hex,
        server_default=text("replace(gen_random_uuid()::text, '-', '')"),
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
        onupdate=func.now(),
    )

    memberships: Mapped[list["Membership"]] = relationship(  # noqa: F821
        back_populates="organization", cascade="all, delete-orphan"
    )

    def __repr__(self) -> str:  # pragma: no cover
        return f"<Organization id={self.id} slug={self.slug}>"
