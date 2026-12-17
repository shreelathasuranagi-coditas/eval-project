from app.models.user import User  # noqa: F401
from app.models.organization import Organization  # noqa: F401
from app.models.membership import Membership  # noqa: F401

# NOTE (Roles & Permissions agent): this is where you'd import any new model
# (e.g. `invitations`) so Alembic's autogenerate / Base.metadata picks it up.
