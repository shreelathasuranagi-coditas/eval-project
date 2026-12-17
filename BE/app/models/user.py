import uuid
from datetime import datetime

from sqlalchemy import DateTime, String, func
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base


class User(Base):
    """A tenant-independent user account.

    No `org_id` here by design — org association is entirely via the
    `memberships` table owned by the Tenancy Model module (see
    plans/tenancy-model-plan.md). This module only owns `users`.

    Case-insensitive uniqueness on `email` is enforced at the application
    layer (email is always lowercased before storage/lookup in
    app/routers/auth.py) plus a UNIQUE index on the already-lowercased
    column, which also doubles as the login lookup index.
    """

    __tablename__ = "users"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    email: Mapped[str] = mapped_column(String(320), unique=True, nullable=False, index=True)
    password_hash: Mapped[str] = mapped_column(String(255), nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
        onupdate=func.now(),
    )

    def __repr__(self) -> str:  # pragma: no cover
        # Deliberately excludes password_hash from repr so it never ends up in logs.
        return f"<User id={self.id} email={self.email}>"
