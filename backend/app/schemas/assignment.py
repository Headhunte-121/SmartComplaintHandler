"""Request and response models for squad workload and reassignment."""
from pydantic import BaseModel, Field


class TeamWorkloadResponse(BaseModel):
    team_id: int
    team_name: str
    department_name: str
    active_ticket_count: int
    assigned_technicians: int = 1


class ReassignTeamRequest(BaseModel):
    team_id: int
    reason: str = Field(..., min_length=5, description="Justification for team reassignment")
