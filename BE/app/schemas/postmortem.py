from datetime import datetime
from typing import Any, Dict, List, Literal, Optional
from uuid import UUID

from pydantic import BaseModel, Field, field_validator

TimelineSource = Literal["status_transition", "responder_action", "manual_update", "team_note"]


class PostmortemActorPublic(BaseModel):
    id: UUID
    name: str


class PostmortemTimelineEntry(BaseModel):
    """One element of the `timeline` JSONB array
    (postmortem-documentation-plan.md Section 2)."""

    id: str
    source: TimelineSource
    timestamp: datetime
    label: str
    actor: Optional[PostmortemActorPublic] = None
    seeded: bool = True
    edited: bool = False


class PostmortemActionItem(BaseModel):
    id: str
    text: str
    created_at: datetime

    @field_validator("text")
    @classmethod
    def text_not_blank(cls, v: str) -> str:
        if not v or not v.strip():
            raise ValueError("Action item text is required.")
        return v.strip()


class PostmortemUpdateRequest(BaseModel):
    """`PATCH /api/incidents/{incident_id}/postmortem` body — partial,
    per-section (postmortem-documentation-plan.md "supports autosave-per-
    section semantics"). No `approve`/`publish` field exists (PM-19/20)."""

    summary: Optional[str] = None
    root_cause: Optional[str] = None
    impact: Optional[str] = None
    timeline: Optional[List[PostmortemTimelineEntry]] = None
    action_items: Optional[List[PostmortemActionItem]] = None


class PostmortemPublic(BaseModel):
    id: UUID
    incident_id: UUID
    summary: str
    root_cause: str
    impact: str
    timeline: List[Dict[str, Any]]
    action_items: List[Dict[str, Any]]
    generated_at: datetime
    created_at: datetime
    updated_at: datetime
    summary_updated_by: Optional[UUID]
    summary_updated_by_email: Optional[str]
    summary_updated_at: Optional[datetime]
    root_cause_updated_by: Optional[UUID]
    root_cause_updated_by_email: Optional[str]
    root_cause_updated_at: Optional[datetime]
    impact_updated_by: Optional[UUID]
    impact_updated_by_email: Optional[str]
    impact_updated_at: Optional[datetime]

    model_config = {"from_attributes": True}


class PostmortemUnavailable(BaseModel):
    """`GET .../postmortem` response when the incident isn't resolved yet
    (PM-01/02) — every role, no bypass."""

    available: Literal[False] = False
    status: str
