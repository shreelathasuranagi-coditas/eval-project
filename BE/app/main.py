import asyncio
import logging

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.core.config import settings
from app.core.websocket_manager import set_main_loop
from app.routers import (
    auth,
    incidents,
    memberships,
    organizations,
    postmortems,
    status_page,
    tasks,
    timeline,
)

# NOTE: default uvicorn/FastAPI access logs only log method/path/status, never
# request bodies — keep it that way so password/password_hash never reach
# logs. Do not add request-body logging middleware without redacting
# `password`/`password_hash` fields first.
logging.basicConfig(level=logging.INFO)

app = FastAPI(title="IncidentIQ API", version="0.1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Auth module routes. No social-login or SSO/SAML routers exist or are
# imported anywhere in this app — absence is itself the implementation.
app.include_router(auth.router)

# Tenancy Model module routes (organizations + memberships).
app.include_router(organizations.router)

# Roles & Permissions module routes (invite/remove/change-role member management).
app.include_router(memberships.router)

# Incident Lifecycle module routes (declare/list/detail/transition/assign),
# plus the generic inbound webhook (its own API-key auth, no JWT).
app.include_router(incidents.router)
app.include_router(incidents.webhook_router)

# Incident Timeline & Communication module routes: internal timeline
# REST + WebSocket channels, plus the public per-org status page (its own
# router, no JWT dependency — same pattern as the inbound webhook above).
app.include_router(timeline.router)
app.include_router(timeline.ws_router)
app.include_router(status_page.router)

# Task Tracking module routes: incident-scoped task CRUD, broadcasting over
# the Timeline module's existing per-incident WebSocket channel.
app.include_router(tasks.router)

# Postmortem / Documentation module routes: per-incident postmortem
# document (lazily generated on resolution), no approval/publish workflow.
app.include_router(postmortems.router)


@app.on_event("startup")
async def _register_main_event_loop() -> None:
    """Lets `app/core/timeline_service.py::record_entry` (called from
    synchronous route handlers running in FastAPI's threadpool) schedule
    WebSocket broadcasts back onto the event loop actually serving
    connections. See `app/core/websocket_manager.py` for the full
    rationale."""
    set_main_loop(asyncio.get_running_loop())


@app.get("/api/health", tags=["health"])
def health() -> dict:
    return {"status": "ok"}
