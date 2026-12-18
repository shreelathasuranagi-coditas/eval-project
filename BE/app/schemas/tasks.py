from datetime import datetime
from typing import Literal, Optional
from uuid import UUID

from pydantic import BaseModel, Field, field_validator

TaskStatus = Literal["to_do", "in_progress", "done"]


class TaskAssigneePublic(BaseModel):
    id: UUID
    email: str


class TaskCreateRequest(BaseModel):
    """`POST /api/incidents/{incident_id}/tasks` body (TASK-10/11/21)."""

    title: str = Field(min_length=1)
    description: Optional[str] = None
    assignee_id: UUID
    status: TaskStatus = "to_do"
    due_at: Optional[datetime] = None

    @field_validator("title")
    @classmethod
    def title_not_blank(cls, v: str) -> str:
        if not v or not v.strip():
            raise ValueError("Title is required.")
        return v.strip()


class TaskUpdateRequest(BaseModel):
    """`PATCH .../tasks/{task_id}` body — all optional (partial update).
    Status transitions are unrestricted among the three values (TASK-22)."""

    title: Optional[str] = Field(default=None, min_length=1)
    description: Optional[str] = None
    assignee_id: Optional[UUID] = None
    status: Optional[TaskStatus] = None
    due_at: Optional[datetime] = None

    @field_validator("title")
    @classmethod
    def title_not_blank(cls, v: Optional[str]) -> Optional[str]:
        if v is not None and not v.strip():
            raise ValueError("Title is required.")
        return v.strip() if v is not None else v


class TaskPublic(BaseModel):
    id: UUID
    incident_id: UUID
    title: str
    description: Optional[str]
    assignee: TaskAssigneePublic
    status: TaskStatus
    due_at: Optional[datetime]
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}
