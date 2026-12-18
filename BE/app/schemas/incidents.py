from datetime import datetime
from typing import List, Literal, Optional
from uuid import UUID

from pydantic import BaseModel, Field, field_validator

Severity = Literal["SEV1", "SEV2", "SEV3", "SEV4"]
Status = Literal["investigating", "identified", "monitoring", "resolved"]
Source = Literal["manual", "api"]


def _required_text(v: str, field_name: str) -> str:
    if not v or not v.strip():
        raise ValueError(f"{field_name} is required.")
    return v.strip()


class IncidentCreateRequest(BaseModel):
    """`POST /api/orgs/{org_id}/incidents` body — all four fields required,
    non-empty (INC-18-21). `severity` being typed `Literal[...]` rejects any
    value outside the fixed scale with a 422 before business logic runs
    (INC-05/07)."""

    title: str = Field(min_length=1, max_length=300)
    severity: Severity
    affected_component: str = Field(min_length=1, max_length=200)
    description: str = Field(min_length=1)

    @field_validator("title")
    @classmethod
    def title_not_blank(cls, v: str) -> str:
        return _required_text(v, "Title")

    @field_validator("affected_component")
    @classmethod
    def component_not_blank(cls, v: str) -> str:
        return _required_text(v, "Affected component")

    @field_validator("description")
    @classmethod
    def description_not_blank(cls, v: str) -> str:
        return _required_text(v, "Description")


class WebhookIncidentCreateRequest(IncidentCreateRequest):
    """`POST /api/incidents` body — same four fields plus the org-scoped
    API key (no session JWT for this endpoint)."""

    api_key: str = Field(min_length=1)


class IncidentUpdateRequest(BaseModel):
    """`PATCH /api/orgs/{org_id}/incidents/{id}` body — title/severity/
    description/affected_component are editable any time (INC-06); all
    optional so a partial edit doesn't require resending every field."""

    title: Optional[str] = Field(default=None, min_length=1, max_length=300)
    severity: Optional[Severity] = None
    affected_component: Optional[str] = Field(default=None, min_length=1, max_length=200)
    description: Optional[str] = Field(default=None, min_length=1)


class TransitionRequest(BaseModel):
    to_status: Status


class CommanderAssignRequest(BaseModel):
    user_id: UUID


class ResponderAssignRequest(BaseModel):
    user_id: UUID


class IncidentSummary(BaseModel):
    """Row shape for `GET /api/orgs/{org_id}/incidents` — the dashboard
    table (designs/screens/dashboard.html)."""

    id: UUID
    title: str
    severity: Severity
    status: Status
    affected_component: str
    source: Source
    incident_commander_id: Optional[UUID]
    commander_email: Optional[str]
    responder_count: int
    # Task Tracking module (plans/task-tracking-plan.md): live count of this
    # incident's tasks, backed by app/routers/incidents.py::_to_summary.
    task_count: int = 0
    created_at: datetime
    resolved_at: Optional[datetime]

    model_config = {"from_attributes": True}


class ResponderPublic(BaseModel):
    user_id: UUID
    email: str
    assigned_at: datetime


class IncidentDetail(BaseModel):
    id: UUID
    org_id: UUID
    title: str
    description: str
    severity: Severity
    status: Status
    affected_component: str
    source: Source
    declared_by_user_id: Optional[UUID]
    declared_by_email: Optional[str]
    incident_commander_id: Optional[UUID]
    commander_email: Optional[str]
    responders: List[ResponderPublic]
    created_at: datetime
    updated_at: datetime
    resolved_at: Optional[datetime]

    model_config = {"from_attributes": True}
