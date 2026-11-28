"""Ticket lifecycle and SLA routes."""
from datetime import datetime, timedelta, timezone
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.main import app
from app.api.deps import get_db, get_optional_current_user
from app.schemas.user import UserResponse
from app.db.base import Base
from app.models.department import Department
from app.models.team import MaintenanceTeam
from app.models.ticket import Ticket
from app.services.ticket_service import create_ticket as _create_ticket


def create_ticket(**kwargs):
    """Create a ticket that belongs to squad #1, the squad the test technician works in."""
    ticket = _create_ticket(**kwargs)
    ticket.assigned_team_id = 1
    kwargs["db"].commit()
    kwargs["db"].refresh(ticket)
    return ticket

# Setup in-memory SQLite for testing
from sqlalchemy.pool import StaticPool

SQLALCHEMY_DATABASE_URL = "sqlite:///:memory:"
engine = create_engine(
    SQLALCHEMY_DATABASE_URL,
    connect_args={"check_same_thread": False},
    poolclass=StaticPool,
)
TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)


@pytest.fixture(scope="function")
def db_session():
    Base.metadata.create_all(bind=engine)
    db = TestingSessionLocal()
    try:
        # Seed test department and team
        dept = Department(name="Electrical Services", description="Campus electrical")
        db.add(dept)
        db.commit()
        db.refresh(dept)

        team = MaintenanceTeam(name="Electrical Squad A", department_id=dept.id, active_ticket_count=1)
        db.add(team)
        db.commit()
        db.refresh(team)

        yield db
    finally:
        db.close()
        Base.metadata.drop_all(bind=engine)


@pytest.fixture(scope="function")
def client(db_session):
    def override_get_db():
        try:
            yield db_session
        finally:
            pass

    def override_current_user():
        return UserResponse(
            id=901,
            email="tech.ops@iiitnr.edu.in",
            name="Field Technician Ops",
            role="TECHNICIAN",
            team_id=1,
            is_active=True,
        )

    app.dependency_overrides[get_db] = override_get_db
    app.dependency_overrides[get_optional_current_user] = override_current_user
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.clear()


def test_status_update_success_and_validation(client, db_session):
    ticket = create_ticket(
        db=db_session,
        tracking_code="TICK-TEST-1",
        title="Flickering lights in lab",
        description="Lights are flickering",
        location="Lab 101",
        priority="HIGH",
    )

    # 1. Valid transition: SUBMITTED -> IN_PROGRESS
    res = client.patch(
        f"/api/v1/tickets/{ticket.id}/status",
        json={"status": "IN_PROGRESS", "notes": "Staff dispatched to site", "actor": "Field Tech A"}
    )
    assert res.status_code == 200
    data = res.json()
    assert data["status"] == "IN_PROGRESS"
    assert "Staff dispatched to site" in data["resolution_notes"]

    # 2. Illegal jump: IN_PROGRESS -> SUBMITTED (not allowed in FSA)
    res_bad = client.patch(
        f"/api/v1/tickets/{ticket.id}/status",
        json={"status": "SUBMITTED", "notes": "Rollback attempt"}
    )
    assert res_bad.status_code == 400
    assert "Invalid transition" in res_bad.json()["detail"]


def test_ticket_resolve_endpoint(client, db_session):
    ticket = create_ticket(
        db=db_session,
        tracking_code="TICK-TEST-2",
        title="Broken water pipe",
        description="Water gushing",
        location="Hostel 3",
        priority="CRITICAL",
    )

    # Move to IN_PROGRESS first
    client.patch(
        f"/api/v1/tickets/{ticket.id}/status",
        json={"status": "IN_PROGRESS", "notes": "Technician on site"}
    )

    # Resolve with < 10 characters should fail schema validation (HTTP 422)
    res_short = client.post(
        f"/api/v1/tickets/{ticket.id}/resolve",
        json={"resolution_notes": "Fixed it"}
    )
    assert res_short.status_code == 422

    # Resolve with >= 10 chars
    res_valid = client.post(
        f"/api/v1/tickets/{ticket.id}/resolve",
        json={
            "resolution_notes": "Replaced burst copper section and pressure-tested line.",
            "parts_replaced": "1m copper pipe, 2x couplers",
            "technician_name": "Dave Miller"
        }
    )
    assert res_valid.status_code == 200
    data = res_valid.json()
    assert data["status"] == "RESOLVED"
    assert data["resolved_at"] is not None
    assert "Work Summary" in data["resolution_notes"]
    assert "Dave Miller" in data["resolution_notes"]


def test_ticket_escalate_endpoint(client, db_session):
    ticket = create_ticket(
        db=db_session,
        tracking_code="TICK-TEST-3",
        title="Ceiling fan sparking",
        description="Sparking and smoke",
        location="Room 12",
        priority="HIGH",
    )

    # Move to IN_PROGRESS first
    client.patch(
        f"/api/v1/tickets/{ticket.id}/status",
        json={"status": "IN_PROGRESS", "notes": "Evaluating"}
    )

    # Escalate
    res = client.post(
        f"/api/v1/tickets/{ticket.id}/escalate",
        json={
            "escalation_reason": "Sparking poses immediate fire hazard, need Senior Electrician.",
            "supervisor_id": "SUPERVISOR-42"
        }
    )
    assert res.status_code == 200
    data = res.json()
    assert data["status"] == "ESCALATED"
    assert "ESCALATION:" in data["resolution_notes"]
    assert "SUPERVISOR-42" in data["resolution_notes"]


def test_get_active_sla_breaches_endpoint(client, db_session):
    # Ticket 1: Breached (created 30 hours ago, MEDIUM priority = 24h deadline)
    past_time = datetime.now(timezone.utc) - timedelta(hours=30)
    dept = db_session.query(Department).first()
    team = db_session.query(MaintenanceTeam).first()

    t_breached = create_ticket(
        db=db_session,
        tracking_code="TICK-BREACH-1",
        title="Overdue repair",
        description="Air conditioner leaking",
        location="Admin Block",
        priority="MEDIUM",
        department_id=dept.id,
        assigned_team_id=team.id,
        created_at=past_time,
    )

    # Ticket 2: Healthy (created 1 hour ago, LOW priority = 72h deadline)
    t_healthy = create_ticket(
        db=db_session,
        tracking_code="TICK-HEALTHY-1",
        title="Routine paint touchup",
        description="Scratched wall",
        location="Corridor A",
        priority="LOW",
        department_id=dept.id,
        assigned_team_id=team.id,
    )

    res = client.get("/api/v1/sla/breaches/active")
    assert res.status_code == 200
    breaches = res.json()
    assert len(breaches) == 1
    assert breaches[0]["tracking_code"] == "TICK-BREACH-1"
    assert breaches[0]["is_breached"] is True
    assert breaches[0]["overdue_seconds"] > 0
    assert breaches[0]["department_name"] == "Electrical Services"


def test_ticket_feedback_submission(client, db_session):
    ticket = create_ticket(
        db=db_session,
        tracking_code="TICK-FEEDBACK-1",
        title="Ceiling fan wobbling",
        description="Fan motor loose on ceiling rod",
        location="Hostel Block B, Room 102",
        priority="MEDIUM",
        student_name="Aarav Sharma",
        student_email="aarav.sharma@campus.edu",
    )
    ticket.status = "RESOLVED"
    db_session.commit()

    res = client.post(
        f"/api/v1/tickets/{ticket.tracking_code}/feedback",
        json={"rating": 5, "comments": "Swift repair and polite staff", "student_name": "Aarav Sharma"},
    )
    assert res.status_code == 200
    data = res.json()
    assert data["feedback_rating"] == 5
    assert data["feedback_comments"] == "Swift repair and polite staff"
    assert "[FEEDBACK:" in data["resolution_notes"]


def test_ticket_list_role_filters(client, db_session):
    team = db_session.query(MaintenanceTeam).first()

    # Create ticket for Aarav Sharma with team
    t1 = create_ticket(
        db=db_session,
        tracking_code="TICK-FILT-1",
        title="Flickering corridor tube",
        description="Tube light flashing",
        location="Hostel Block B",
        priority="LOW",
        assigned_team_id=team.id,
        student_name="Aarav Sharma",
        student_email="aarav.sharma@campus.edu",
    )

    # Create ticket for Priya Nair without team
    t2 = create_ticket(
        db=db_session,
        tracking_code="TICK-FILT-2",
        title="Water filter tap loose",
        description="Tap dripping continuously",
        location="Dining Hall",
        priority="MEDIUM",
        student_name="Priya Nair",
        student_email="priya.nair@campus.edu",
    )

    # Filter by student email
    res_student = client.get("/api/v1/tickets/?student_email=aarav.sharma@campus.edu")
    assert res_student.status_code == 200
    codes = [item["tracking_code"] for item in res_student.json()]
    assert "TICK-FILT-1" in codes
    assert "TICK-FILT-2" not in codes

    # Filter by team ID
    res_team = client.get(f"/api/v1/tickets/?team_id={team.id}")
    assert res_team.status_code == 200
    team_codes = [item["tracking_code"] for item in res_team.json()]
    assert "TICK-FILT-1" in team_codes



def test_technician_escalate_and_admin_reassign(client, db_session):
    """Verify technician can escalate misrouted ticket from any active status and admin can reassign."""
    dept1 = db_session.query(Department).first()
    team1 = db_session.query(MaintenanceTeam).first()

    dept2 = Department(name="Carpentry Services", description="Campus woodwork and sports fixtures")
    db_session.add(dept2)
    db_session.commit()
    db_session.refresh(dept2)

    team2 = MaintenanceTeam(name="Structural Fixtures Crew", department_id=dept2.id, active_ticket_count=0)
    db_session.add(team2)
    db_session.commit()
    db_session.refresh(team2)

    # 1. Create ticket assigned to team1 (e.g. Wi-Fi squad)
    ticket = create_ticket(
        db=db_session,
        tracking_code="TICK-SBKH-TEST",
        title="the net is broken in vollball courte",
        description="the net holder broke in vollball courte",
        location="Volleyball Court",
        priority="MEDIUM",
        department_id=dept1.id,
        assigned_team_id=team1.id,
    )
    assert ticket.status == "SUBMITTED"

    # 2. Technician escalates directly with misrouted reason
    esc_res = client.post(
        f"/api/v1/tickets/{ticket.id}/escalate",
        json={
            "escalation_reason": "Misrouted ticket: The reported issue is sports/carpentry, not IT Support. [Recommended Squad Target: Structural Fixtures Crew]",
            "supervisor_id": "Parvinder Singh"
        }
    )
    assert esc_res.status_code == 200
    esc_data = esc_res.json()
    assert esc_data["status"] == "ESCALATED"
    assert "Misrouted ticket" in esc_data["resolution_notes"]
    assert "Parvinder Singh" in esc_data["resolution_notes"]

    # 3. Admin reassigns to Carpentry (Structural Fixtures Crew)
    from app.api.deps import get_current_user, get_optional_current_user
    admin_mock = lambda: UserResponse(
        id=1, email="admin@iiitnr.edu.in", name="Admin User", role="ADMIN", is_active=True
    )
    app.dependency_overrides[get_current_user] = admin_mock
    app.dependency_overrides[get_optional_current_user] = admin_mock
    reassign_res = client.patch(
        f"/api/v1/tickets/{ticket.id}/reassign",
        json={
            "team_id": team2.id,
            "reason": "Reassigned misrouted sports net ticket from Network Squad to Structural Fixtures Crew"
        }
    )
    assert reassign_res.status_code == 200
    reassign_data = reassign_res.json()
    assert reassign_data["status"] == "success"
    assert reassign_data["new_team_id"] == team2.id

    # 4. Verify refreshed ticket: un-escalated to ASSIGNED and reassigned to Carpentry
    db_session.refresh(ticket)
    assert ticket.status == "ASSIGNED"
    assert ticket.assigned_team_id == team2.id
    assert ticket.department_id == dept2.id
    assert "[REASSIGNMENT:" in ticket.resolution_notes


def test_technician_cannot_touch_other_squads_ticket(client, db_session):
    """A technician from squad #1 gets 403 on status/resolve/escalate for a ticket owned by another squad."""
    other = MaintenanceTeam(name="Plumbing Squad B", department_id=1, active_ticket_count=0)
    db_session.add(other)
    db_session.commit()
    db_session.refresh(other)
    ticket = create_ticket(
        db=db_session, tracking_code="TICK-SCOPE-1", title="Leaking tap in hostel",
        description="Tap keeps leaking in washroom", location="Hostel A", priority="LOW",
    )
    ticket.assigned_team_id = other.id
    db_session.commit()

    assert client.patch(f"/api/v1/tickets/{ticket.id}/status",
                        json={"status": "IN_PROGRESS", "notes": "taking this one"}).status_code == 403
    assert client.post(f"/api/v1/tickets/{ticket.id}/resolve",
                       json={"resolution_notes": "Replaced the washer fully"}).status_code == 403
    assert client.post(f"/api/v1/tickets/{ticket.id}/escalate",
                       json={"escalation_reason": "Needs supervisor"}).status_code == 403


def test_status_resolved_sets_resolved_at(client, db_session):
    ticket = create_ticket(
        db=db_session, tracking_code="TICK-RES-1", title="Broken switch board",
        description="Switch board cracked", location="Lab 3", priority="MEDIUM",
    )
    assert client.patch(f"/api/v1/tickets/{ticket.id}/status", json={"status": "IN_PROGRESS", "notes": "started work"}).status_code == 200
    res = client.patch(f"/api/v1/tickets/{ticket.id}/status", json={"status": "RESOLVED", "notes": "Replaced the switch board"})
    assert res.status_code == 200
    assert res.json()["resolved_at"] is not None
