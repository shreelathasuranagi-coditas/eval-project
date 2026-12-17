from enum import Enum


class Role(str, Enum):
    """The three fixed, non-customizable organization roles (requirement.md
    Section 10 / roles-permissions-plan.md Section 2).

    Single source of truth for role values across the backend: the
    `memberships.role` column's CHECK constraint (see
    `alembic/versions/0003_add_membership_role_check.py`), the `Membership`
    model's declarative `CheckConstraint`, every Pydantic schema that
    accepts/returns a role, and the `require_role` permission dependency
    (`app/core/permissions.py`). No free-text role string should be written
    or compared anywhere else in the codebase — always go through this enum.
    """

    ORG_ADMIN = "org_admin"
    RESPONDER = "responder"
    VIEWER = "viewer"
