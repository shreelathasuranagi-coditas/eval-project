import uuid
from datetime import datetime

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, Index, String, UniqueConstraint, func
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base
from app.models.role import Role


class Membership(Base):
    """The many-to-many join between `users` and `organizations`; also the
    anchor table for the Roles & Permissions module.

    `role` is stored as `String(32)` rather than a native DB enum (simpler
    migrations, same enforcement) but is constrained to exactly the three
    `Role` enum values via `CheckConstraint` below, mirrored by
    `CHECK (role IN ('org_admin','responder','viewer'))` added in
    `alembic/versions/0003_add_membership_role_check.py`. `app.models.role.Role`
    is the single source of truth — every Pydantic schema and permission
    dependency reads/validates against it rather than a free-text string.
    """

    __tablename__ = "memberships"
    __table_args__ = (
        UniqueConstraint("org_id", "user_id", name="uq_memberships_org_id_user_id"),
        Index("idx_memberships_user_id", "user_id"),
        Index("idx_memberships_org_id", "org_id"),
        CheckConstraint(
            f"role IN ({', '.join(repr(r.value) for r in Role)})",
            name="ck_memberships_role",
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    org_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("organizations.id", ondelete="CASCADE"),
        nullable=False,
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
    )
    role: Mapped[str] = mapped_column(String(32), nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )

    organization: Mapped["Organization"] = relationship(back_populates="memberships")
    user: Mapped["User"] = relationship()  # noqa: F821

    def __repr__(self) -> str:  # pragma: no cover
        return f"<Membership org_id={self.org_id} user_id={self.user_id} role={self.role}>"
