"""
SmartComplaintHandler - Ticket Service Orchestrator
Blueprint Reference: V1/M2/backend/04_ticket_service.md, V1/M3/backend/04_service_integration.md, & V1/M5/backend/04_service_integration.md
Role: Coordinates complaint creation, dynamic taxonomy classification, priority calculation, squad dispatch, SLA management, and administrative overrides.
"""
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional, Union
from fastapi import HTTPException, status as http_status
from sqlalchemy.orm import Session, joinedload

from app.models.ticket import Ticket
from app.models.department import Department
from app.models.team import MaintenanceTeam
from app.schemas.ticket import TicketCreate
from app.schemas.priority import PriorityOverrideRequest
from app.utils.code_generator import generate_unique_tracking_code
from app.services.priority_engine import (
    calculate_priority,
    PRIORITY_CRITICAL,
    PRIORITY_HIGH,
    PRIORITY_MEDIUM,
    PRIORITY_LOW,
)
from app.services.classifier import classify_ticket
from app.services.ai_triage_service import classify_and_triage_with_ai
from app.services.sla_engine import (
    calculate_sla_deadline,
    calculate_sla_remaining_seconds,
    is_sla_breached,
    get_sla_status,
)
from app.services.lifecycle import (
    STATUS_SUBMITTED,
    STATUS_ASSIGNED,
    STATUS_IN_PROGRESS,
    STATUS_ESCALATED,
    STATUS_ON_HOLD,
    STATUS_RESOLVED,
    validate_transition,
    format_audit_log_entry,
)

# Optional dispatch engine integration for automated team assignment
try:
    from app.services.dispatch_engine import select_optimal_team
except ImportError:
    select_optimal_team = None


def ensure_ticket_scope(current_user: Any, ticket: Ticket) -> None:
    """
    Technicians may only act on tickets belonging to their own squad (or, when they have no squad,
    their own department). Admins and Super Admins are unrestricted.
    """
    if current_user is None or (current_user.role or "").upper() != "TECHNICIAN":
        return
    team_id = getattr(current_user, "team_id", None)
    dept_id = getattr(current_user, "department_id", None)
    if team_id is not None:
        allowed = ticket.assigned_team_id == team_id
    else:
        allowed = dept_id is not None and ticket.department_id == dept_id
    if not allowed:
        raise HTTPException(
            status_code=http_status.HTTP_403_FORBIDDEN,
            detail="Access denied: technicians can only modify tickets assigned to their own squad.",
        )


def create_ticket(
    db: Session,
    ticket_in: Optional[Union[TicketCreate, str]] = None,
    tracking_code: Optional[str] = None,
    title: Optional[str] = None,
    description: Optional[str] = None,
    location: Optional[str] = None,
    priority: Optional[str] = None,
    department_id: Optional[int] = None,
    assigned_team_id: Optional[int] = None,
    created_at: Optional[datetime] = None,
    student_name: Optional[str] = None,
    student_email: Optional[str] = None,
) -> Ticket:
    """
    Ingest a new grievance ticket. Dynamically calculates classification and urgency priority
    if not explicitly passed, stamps SLA deadline, and persists to SQLite.
    
    Supports both:
    1. create_ticket(db, ticket_in=TicketCreate(...))
    2. create_ticket(db, tracking_code="...", title="...", description="...", location="...", ...)
    """
    # Handle polymorphic arguments
    if isinstance(ticket_in, TicketCreate):
        title = ticket_in.title
        description = ticket_in.description
        location = ticket_in.location
        if ticket_in.student_name:
            student_name = ticket_in.student_name
        if ticket_in.student_email:
            student_email = ticket_in.student_email
    elif isinstance(ticket_in, str) and tracking_code is None:
        # Legacy signature: create_ticket(db, tracking_code, title, ...)
        tracking_code = ticket_in

    now = created_at or datetime.now(timezone.utc)

    # 1. Collision-free tracking code
    final_code = tracking_code or generate_unique_tracking_code(db)

    # 2. Automated domain taxonomy classification & priority via AI (with cache & local fallback)
    final_priority = str(priority).upper() if priority else None
    ai_sla_hours = None

    if (department_id is None or not final_priority) and title and description:
        ai_triage = classify_and_triage_with_ai(title, description)
        if department_id is None:
            department_id = ai_triage.get("department_id")
        if not final_priority:
            final_priority = str(ai_triage.get("priority") or PRIORITY_MEDIUM).upper()
        ai_sla_hours = ai_triage.get("sla_hours")

    if not final_priority:
        final_priority = PRIORITY_MEDIUM

    if department_id is None and title and description:
        classification = classify_ticket(title, description)
        department_id = classification.get("department_id")

    # 4. Workload-balanced dispatch if available and unassigned
    if assigned_team_id is None and department_id is not None and select_optimal_team:
        try:
            team = select_optimal_team(
                db=db,
                department_id=department_id,
                priority=final_priority,
                location=location or ""
            )
            if team:
                assigned_team_id = team.id
        except Exception:
            assigned_team_id = None

    # 5. SLA Deadline calculation based on assigned priority (with dynamic AI custom_hours)
    calculated_deadline = calculate_sla_deadline(
        created_at=now,
        priority=final_priority,
        custom_hours=ai_sla_hours
    )

    db_ticket = Ticket(
        tracking_code=final_code,
        title=title or "Untitled Incident",
        description=description or "",
        location=location or "Campus",
        priority=final_priority,
        status=STATUS_SUBMITTED,
        department_id=department_id,
        assigned_team_id=assigned_team_id,
        created_at=now,
        sla_deadline=calculated_deadline,
        resolution_notes=None,
        student_name=student_name,
        student_email=student_email,
    )

    try:
        db.add(db_ticket)
        db.commit()
        db.refresh(db_ticket)
        return db_ticket
    except Exception:
        db.rollback()
        raise


def override_ticket_priority(
    db: Session,
    ticket_id: int,
    override_data: PriorityOverrideRequest,
    actor: str = "Supervisor",
) -> Optional[Ticket]:
    """
    Administrative priority override by authorized facility supervisor.
    Validates ticket existence, updates priority, recalculates SLA deadline,
    and appends an immutable, tamper-evident audit note with timestamp.
    """
    ticket = db.query(Ticket).filter(Ticket.id == ticket_id).first()
    if not ticket:
        return None

    new_p = (
        override_data.new_priority.value
        if hasattr(override_data.new_priority, "value")
        else str(override_data.new_priority)
    ).upper()

    old_priority = ticket.priority
    ticket.priority = new_p

    # Recalculate SLA deadline using ticket creation time and new priority
    base_time = ticket.created_at
    if base_time and base_time.tzinfo is None:
        base_time = base_time.replace(tzinfo=timezone.utc)
    ticket.sla_deadline = calculate_sla_deadline(created_at=base_time, priority=new_p)

    timestamp = datetime.now(timezone.utc).isoformat()
    audit_entry = (
        f"[PRIORITY_OVERRIDE: {timestamp} | Actor: {actor} | "
        f"{old_priority} -> {new_p} | Reason: {override_data.override_reason.strip()}]"
    )

    ticket.resolution_notes = (
        (ticket.resolution_notes + "\n" + audit_entry)
        if ticket.resolution_notes
        else audit_entry
    )

    try:
        db.commit()
        db.refresh(ticket)
        return ticket
    except Exception:
        db.rollback()
        raise


def list_tickets(
    db: Session,
    skip: int = 0,
    limit: int = 100,
    priority: Optional[str] = None,
    department_id: Optional[int] = None,
    status: Optional[str] = None,
    student_email: Optional[str] = None,
    assigned_team_id: Optional[int] = None,
) -> List[Ticket]:
    """
    Query tickets with optional priority, department, status, student, and team filters.
    """
    query = db.query(Ticket).options(
        joinedload(Ticket.department),
        joinedload(Ticket.assigned_team),
    )
    if priority:
        query = query.filter(Ticket.priority == priority.strip().upper())
    if department_id is not None:
        query = query.filter(Ticket.department_id == department_id)
    if status:
        query = query.filter(Ticket.status == status.strip().upper())
    if student_email:
        query = query.filter(Ticket.student_email == student_email.strip().lower())
    if assigned_team_id is not None:
        query = query.filter(Ticket.assigned_team_id == assigned_team_id)
    return query.order_by(Ticket.created_at.desc()).offset(skip).limit(limit).all()


def submit_ticket_feedback(
    db: Session,
    ticket_identifier: Union[int, str],
    rating: int,
    comments: Optional[str] = None,
    student_name: Optional[str] = None,
) -> Optional[Ticket]:
    """
    Records student satisfaction rating (1-5) and feedback review upon resolution.
    Appends audit trail entry into ticket notes.
    """
    if isinstance(ticket_identifier, int) or (isinstance(ticket_identifier, str) and ticket_identifier.isdigit()):
        ticket = db.query(Ticket).filter(Ticket.id == int(ticket_identifier)).first()
    else:
        ticket = db.query(Ticket).filter(Ticket.tracking_code == str(ticket_identifier).strip().upper()).first()

    if not ticket:
        return None

    ticket.feedback_rating = rating
    ticket.feedback_comments = comments
    ticket.feedback_submitted_at = datetime.now(timezone.utc)
    if student_name and (not ticket.student_name or ticket.student_name == "Anonymous"):
        ticket.student_name = student_name

    timestamp = datetime.now(timezone.utc).isoformat()
    feedback_audit = (
        f"[FEEDBACK: {timestamp} | Student: {student_name or ticket.student_name or 'Student'} | "
        f"Rating: {rating}/5 | Comments: {comments or 'No written comments'}]"
    )
    ticket.resolution_notes = (
        (ticket.resolution_notes + "\n" + feedback_audit)
        if ticket.resolution_notes
        else feedback_audit
    )

    try:
        db.commit()
        db.refresh(ticket)
        return ticket
    except Exception:
        db.rollback()
        raise



def update_ticket_status(
    db: Session,
    ticket_id: int,
    new_status: str,
    staff_notes: Optional[str] = None,
    actor: str = "Staff",
) -> Optional[Ticket]:
    """
    Advance ticket lifecycle status with state machine transition validation and audit trail.
    """
    ticket = db.query(Ticket).filter(Ticket.id == ticket_id).first()
    if not ticket:
        return None

    target = new_status.strip().upper()
    validate_transition(current_status=ticket.status, target_status=target, notes=staff_notes)

    audit_entry = format_audit_log_entry(
        previous_status=ticket.status,
        new_status=target,
        actor=actor,
        notes=staff_notes,
    )

    ticket.status = target
    if target in (STATUS_RESOLVED, "CLOSED") and not ticket.resolved_at:
        ticket.resolved_at = datetime.now(timezone.utc)
    ticket.resolution_notes = (
        (ticket.resolution_notes + "\n" + audit_entry)
        if ticket.resolution_notes
        else audit_entry
    )

    try:
        db.commit()
        db.refresh(ticket)
        return ticket
    except Exception:
        db.rollback()
        raise


def resolve_ticket(
    db: Session,
    ticket_id: int,
    resolution_notes: str,
    parts_replaced: Optional[str] = None,
    technician: Optional[str] = None,
) -> Optional[Ticket]:
    """
    Formally resolve a ticket, validating substantive closure notes and recording SLA compliance.
    """
    ticket = db.query(Ticket).filter(Ticket.id == ticket_id).first()
    if not ticket:
        return None

    validate_transition(
        current_status=ticket.status,
        target_status=STATUS_RESOLVED,
        notes=resolution_notes,
    )

    now = datetime.now(timezone.utc)
    ticket.resolved_at = now
    ticket.status = STATUS_RESOLVED

    # Evaluate if SLA was met or breached upon resolution
    is_met = True
    if ticket.sla_deadline:
        deadline = ticket.sla_deadline
        if deadline.tzinfo is None:
            deadline = deadline.replace(tzinfo=timezone.utc)
        is_met = now <= deadline

    closure_report = (
        f"[RESOLVED: {now.isoformat()} | Technician: {technician or 'Unassigned'} | SLA Met: {is_met} | "
        f"Parts Replaced: {parts_replaced.strip() if parts_replaced else 'None'} | "
        f"Work Summary: {resolution_notes.strip()}]"
    )

    ticket.resolution_notes = (
        (ticket.resolution_notes + "\n" + closure_report)
        if ticket.resolution_notes
        else closure_report
    )

    try:
        db.commit()
        db.refresh(ticket)
        return ticket
    except Exception:
        db.rollback()
        raise


def escalate_ticket(
    db: Session,
    ticket_id: int,
    reason: str,
    supervisor_id: Optional[str] = None,
) -> Optional[Ticket]:
    """
    Elevate a high-risk or stagnant complaint to ESCALATED with documented justification.
    """
    ticket = db.query(Ticket).filter(Ticket.id == ticket_id).first()
    if not ticket:
        return None

    validate_transition(
        current_status=ticket.status,
        target_status=STATUS_ESCALATED,
        notes=reason,
    )

    now = datetime.now(timezone.utc)
    ticket.status = STATUS_ESCALATED

    audit_entry = (
        f"[ESCALATION: {now.isoformat()} | Supervisor: {supervisor_id or 'Staff'} | "
        f"Reason: {reason.strip()}]"
    )

    ticket.resolution_notes = (
        (ticket.resolution_notes + "\n" + audit_entry)
        if ticket.resolution_notes
        else audit_entry
    )

    try:
        db.commit()
        db.refresh(ticket)
        return ticket
    except Exception:
        db.rollback()
        raise


def get_active_sla_breaches(
    db: Session,
    threshold_ratio: float = 0.20,
) -> List[Dict[str, Any]]:
    """
    Query all open, active tickets and return those breached or nearing deadline breach.
    """
    active_statuses = [STATUS_SUBMITTED, STATUS_ASSIGNED, STATUS_IN_PROGRESS, STATUS_ESCALATED, STATUS_ON_HOLD]
    tickets = (
        db.query(Ticket)
        .options(
            joinedload(Ticket.department),
            joinedload(Ticket.assigned_team),
        )
        .filter(Ticket.status.in_(active_statuses))
        .filter(Ticket.sla_deadline != None)
        .all()
    )

    now = datetime.now(timezone.utc)
    results: List[Dict[str, Any]] = []

    for ticket in tickets:
        sla_info = get_sla_status(
            sla_deadline=ticket.sla_deadline,
            priority=ticket.priority,
            current_time=now,
            warning_threshold_ratio=threshold_ratio,
        )

        if sla_info["status"] in ("BREACHED", "WARNING"):
            dept_name = ticket.department.name if ticket.department else None
            team_name = ticket.assigned_team.name if ticket.assigned_team else None
            results.append({
                "ticket_id": ticket.id,
                "tracking_code": ticket.tracking_code,
                "title": ticket.title,
                "location": ticket.location,
                "department_name": dept_name,
                "assigned_team_name": team_name,
                "priority": ticket.priority,
                "sla_deadline": ticket.sla_deadline,
                "remaining_seconds": sla_info["remaining_seconds"],
                "overdue_seconds": sla_info["overdue_seconds"],
                "is_breached": sla_info["is_breached"],
                "status": ticket.status,
            })

    results.sort(
        key=lambda item: (
            0 if item["is_breached"] else 1,
            -item["overdue_seconds"] if item["is_breached"] else item["remaining_seconds"],
        )
    )

    return results
