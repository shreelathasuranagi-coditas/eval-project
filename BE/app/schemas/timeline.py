from datetime import datetime
from typing import Any, Dict, List, Literal, Optional
from uuid import UUID

from pydantic import BaseModel, Field, field_validator

EntryType = Literal["status_change", "responder_action", "manual_update"]


class TimelineEntryPublic(BaseModel):
    """Row shape for `GET .../timeline` — full internal detail, every entry
    type, regardless of publish flag (any authenticated org role may read
    this, including Viewer)."""

    id: UUID
    incident_id: UUID
    entry_type: EntryType
    author_user_id: Optional[UUID]
    author_email: Optional[str]
    payload: Dict[str, Any]
    published_to_status_page: bool
    occurred_at: datetime
    created_at: datetime

    model_config = {"from_attributes": True}


class PostUpdateRequest(BaseModel):
    """`POST .../timeline/updates` body. `publish_to_status_page` defaults
    to `False` — publishing is opt-in, never the incident-level default
    (TLC-27)."""

    text: str = Field(min_length=1)
    publish_to_status_page: bool = False

    @field_validator("text")
    @classmethod
    def text_not_blank(cls, v: str) -> str:
        if not v or not v.strip():
            raise ValueError("Update text is required.")
        return v.strip()


class StatusPagePublishedUpdate(BaseModel):
    """A single published manual update as shown on the public status page —
    deliberately a smaller shape than `TimelineEntryPublic`: no author, no
    entry_type, no internal id — just what the public should see."""

    occurred_at: datetime
    text: str


class StatusPageIncident(BaseModel):
    id: UUID
    title: str
    status: str
    severity: str
    component: str
    published_updates: List[StatusPagePublishedUpdate]


OverallStatus = Literal["operational", "degraded", "major_outage"]


class StatusPageResponse(BaseModel):
    """`GET /api/status/{org_slug}` — public, unauthenticated response.
    `incidents` holds active (non-resolved) incidents with at least one
    published update; `past_incidents` holds resolved incidents with at
    least one published update. Incidents with zero published updates never
    appear in either list (plan Section 4: "an incident with zero published
    updates does not appear on the status page at all")."""

    org_name: str
    overall_status: OverallStatus
    incidents: List[StatusPageIncident]
    past_incidents: List[StatusPageIncident]
