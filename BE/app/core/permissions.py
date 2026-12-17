"""Role-enforcement layer composing on top of the Tenancy Model's
`get_active_membership` (roles-permissions-plan.md Section 3).

This is the single choke point every role-gated route in this app (and in
later modules: Incident Lifecycle, Task Tracking, Postmortem/Documentation)
should depend on instead of comparing `membership.role` ad hoc.
"""
from fastapi import Depends, HTTPException, status

from app.core.tenancy import get_active_membership
from app.models.membership import Membership
from app.models.role import Role


def require_role(*allowed: Role):
    """Returns a FastAPI dependency that resolves `get_active_membership`
    first (so a non-member still gets 404, never 403 — tenancy-model-plan.md
    TEN-09/16) and then raises 403 if the caller's role in `org_id` isn't one
    of `allowed`.

    403 here is deliberately distinct from `get_active_membership`'s 404:
    by the time this check runs, the caller is a confirmed member of the
    org, just lacking sufficient privilege (ROLE-03/05/20-22/26-31).

    Usage:
        @router.post(..., dependencies=[Depends(require_role(Role.ORG_ADMIN))])
        # or, to also use the resolved membership in the handler body:
        def handler(membership: Membership = Depends(require_role(Role.ORG_ADMIN))): ...
    """

    def dependency(membership: Membership = Depends(get_active_membership)) -> Membership:
        if membership.role not in {r.value for r in allowed}:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Insufficient permissions",
            )
        return membership

    return dependency
