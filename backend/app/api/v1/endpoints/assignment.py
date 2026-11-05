"""
SmartComplaintHandler - Workload & Dispatch Endpoints
Blueprint Reference: V1/M4/backend/05_assignment_endpoints.md
Role: REST routes for viewing squad workloads (/teams/workloads) and RBAC-protected ticket reassignment (/tickets/{ticket_id}/reassign).
"""
from datetime import datetime, timezone
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func
from sqlalchemy.orm import Session, joinedload

from app.api.deps import get_db, require_roles
from app.models.team import MaintenanceTeam
from app.models.ticket import Ticket
from app.models.user import User
from app.schemas.assignment import ReassignTeamRequest, TeamWorkloadResponse
from app.schemas.user import UserResponse
from app.services.lifecycle import validate_transition

router = APIRouter()


@router.get("/teams", response_model=List[TeamWorkloadResponse])
@router.get("/teams/workloads", response_model=List[TeamWorkloadResponse])
def get_workloads(
    current_user: Optional[UserResponse] = Depends(require_roles(["ADMIN", "SUPER_ADMIN", "TECHNICIAN"])),
    db: Session = Depends(get_db),
):
    """
    Returns active ticket counts across all squads for workload inspection.
    """
    active_statuses = ["SUBMITTED", "IN_PROGRESS", "ESCALATED", "ON_HOLD", "ASSIGNED"]

    teams = (
        db.query(MaintenanceTeam)
        .options(joinedload(MaintenanceTeam.department))
        .all()
    )
    counts_by_team = dict(
        db.query(Ticket.assigned_team_id, func.count(Ticket.id))
        .filter(
            Ticket.assigned_team_id.isnot(None),
            Ticket.status.in_(active_statuses),
        )
        .group_by(Ticket.assigned_team_id)
        .all()
    )

    assigned_tech_counts = dict(
        db.query(User.team_id, func.count(User.id))
        .filter(
            User.team_id.isnot(None),
            User.role.in_(["TECHNICIAN", "ADMIN"]),
            User.is_active.is_(True),
        )
        .group_by(User.team_id)
        .all()
    )

    dept_tech_counts = dict(
        db.query(User.department_id, func.count(User.id))
        .filter(
            User.department_id.isnot(None),
            User.role.in_(["TECHNICIAN", "ADMIN"]),
            User.is_active.is_(True),
        )
        .group_by(User.department_id)
        .all()
    )

    res = []
    for team in teams:
        t_count = assigned_tech_counts.get(team.id)
        if not t_count:
            dept_c = dept_tech_counts.get(team.department_id, 0)
            t_count = max(1, dept_c) if dept_c > 0 else 1

        res.append(
            TeamWorkloadResponse(
                team_id=team.id,
                team_name=team.name,
                department_name=team.department.name if team.department else "General",
                active_ticket_count=counts_by_team.get(team.id, 0),
                assigned_technicians=t_count,
            )
        )

    return res


@router.patch("/tickets/{ticket_id}/reassign")
def reassign_team(
    ticket_id: int,
    payload: ReassignTeamRequest,
    current_user: Optional[UserResponse] = Depends(require_roles(["ADMIN", "SUPER_ADMIN"])),
    db: Session = Depends(get_db),
):
    """
    Reassigns a ticket to a new squad with documented justification (Admin / Super Admin only).
    """
    ticket = db.query(Ticket).filter(Ticket.id == ticket_id).first()
    if not ticket:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Ticket with ID {ticket_id} not found",
        )

    if ticket.status in ("RESOLVED", "CLOSED", "CANCELLED"):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Cannot reassign a ticket in {ticket.status} state.",
        )

    target_team = db.query(MaintenanceTeam).filter(MaintenanceTeam.id == payload.team_id).first()
    if not target_team:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Team with ID {payload.team_id} not found",
        )

    old_team_name = ticket.assigned_team.name if ticket.assigned_team else "Unassigned"
    ticket.assigned_team_id = target_team.id
    if target_team.department_id:
        ticket.department_id = target_team.department_id
    if ticket.status == 'ESCALATED':
        validate_transition(ticket.status, 'ASSIGNED')
        ticket.status = 'ASSIGNED'

    now = datetime.now(timezone.utc).isoformat()
    actor_label = current_user.name or current_user.email if current_user else "Supervisor"
    audit_entry = (
        f"[REASSIGNMENT: {now} | Actor: {actor_label} | "
        f"{old_team_name} -> {target_team.name} | Reason: {payload.reason.strip()}]"
    )
    ticket.resolution_notes = (
        (ticket.resolution_notes + "\n" + audit_entry)
        if ticket.resolution_notes
        else audit_entry
    )

    db.commit()
    db.refresh(ticket)

    return {
        "status": "success",
        "ticket_id": ticket_id,
        "new_team_id": payload.team_id,
        "new_team_name": target_team.name,
        "reason": payload.reason,
    }
