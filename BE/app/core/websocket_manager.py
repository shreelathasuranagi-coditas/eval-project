"""In-process WebSocket connection registry
(incident-timeline-communication-plan.md "WebSocket endpoint / channel
design"). A single-process `dict`-backed registry is sufficient per the
plan — "if horizontal scaling is ever needed, a Redis pub/sub backplane
would replace the in-process dict."

Two independent keyspaces:
  - per-incident channel (`incident_id -> sockets`) for the live timeline
    feed (`WS /ws/orgs/{org_id}/incidents/{id}`)
  - per-org channel (`org_id -> sockets`) for the incident-list/dashboard
    feed (`WS /ws/orgs/{org_id}/incidents`)

A socket is only ever registered under the org/incident it was authorized
for at connect time (the WS route validates membership *before* calling
`connect_incident`/`connect_org`), so cross-tenant broadcast leakage is
structurally impossible rather than filtered post-hoc (TLC-16/18).

Bridging sync -> async: `app/core/timeline_service.py::record_entry` is
called from synchronous FastAPI route handlers (same as the Incident
Lifecycle module's existing call sites in `app/routers/incidents.py`, which
this module must not have to modify). Broadcasting is inherently async
(`await websocket.send_json(...)`), so `schedule_broadcast` hands the
coroutine to the main event loop via `asyncio.run_coroutine_threadsafe`
rather than `record_entry` itself becoming async.
"""
import asyncio
import logging
from collections import defaultdict
from typing import Dict, Optional, Set, Tuple
from uuid import UUID

from fastapi import WebSocket

logger = logging.getLogger(__name__)


class ConnectionManager:
    def __init__(self) -> None:
        self._incident_sockets: Dict[UUID, Set[WebSocket]] = defaultdict(set)
        self._org_sockets: Dict[UUID, Set[WebSocket]] = defaultdict(set)
        # Metadata per socket so a membership revocation can target exactly
        # that user's connections without tearing down the whole org/incident
        # channel for everyone else.
        self._socket_meta: Dict[WebSocket, Tuple[UUID, UUID]] = {}

    async def connect_incident(
        self, org_id: UUID, incident_id: UUID, user_id: UUID, websocket: WebSocket
    ) -> None:
        await websocket.accept()
        self._incident_sockets[incident_id].add(websocket)
        self._socket_meta[websocket] = (org_id, user_id)

    async def connect_org(self, org_id: UUID, user_id: UUID, websocket: WebSocket) -> None:
        await websocket.accept()
        self._org_sockets[org_id].add(websocket)
        self._socket_meta[websocket] = (org_id, user_id)

    def disconnect_incident(self, incident_id: UUID, websocket: WebSocket) -> None:
        self._incident_sockets.get(incident_id, set()).discard(websocket)
        self._socket_meta.pop(websocket, None)

    def disconnect_org(self, org_id: UUID, websocket: WebSocket) -> None:
        self._org_sockets.get(org_id, set()).discard(websocket)
        self._socket_meta.pop(websocket, None)

    async def broadcast_to_incident(self, incident_id: UUID, message: dict) -> None:
        dead = []
        for ws in list(self._incident_sockets.get(incident_id, set())):
            try:
                await ws.send_json(message)
            except Exception:
                dead.append(ws)
        for ws in dead:
            self.disconnect_incident(incident_id, ws)

    async def broadcast_to_org(
        self,
        org_id: UUID,
        message: dict,
        still_valid_user_ids: Optional[Set[UUID]] = None,
    ) -> None:
        """`still_valid_user_ids`, when given, is the current set of member
        user_ids for `org_id` — any connected socket whose user is no longer
        in that set is closed (4403) instead of sent the message. This is
        the "checked on next broadcast" membership-revalidation sweep the
        plan calls out as sufficient for proactively closing sockets after a
        membership revocation."""
        dead = []
        for ws in list(self._org_sockets.get(org_id, set())):
            meta = self._socket_meta.get(ws)
            if still_valid_user_ids is not None and meta is not None and meta[1] not in still_valid_user_ids:
                try:
                    await ws.close(code=4403)
                except Exception:
                    pass
                dead.append(ws)
                continue
            try:
                await ws.send_json(message)
            except Exception:
                dead.append(ws)
        for ws in dead:
            self.disconnect_org(org_id, ws)


manager = ConnectionManager()

_main_loop: Optional[asyncio.AbstractEventLoop] = None


def set_main_loop(loop: asyncio.AbstractEventLoop) -> None:
    """Called once from `app/main.py`'s startup event so
    `schedule_broadcast` (invoked from worker-thread sync route handlers)
    can hand coroutines back to the event loop that's actually running the
    WebSocket connections."""
    global _main_loop
    _main_loop = loop


def schedule_broadcast(coro) -> None:
    """Fire-and-forget a broadcast coroutine from synchronous code. If no
    loop has been registered yet (e.g. during tests that import the app
    without running it under uvicorn), the coroutine is silently dropped —
    broadcasting is a live-UX nicety, not something request handling should
    ever fail on."""
    if _main_loop is None:
        coro.close()
        return
    asyncio.run_coroutine_threadsafe(coro, _main_loop)
