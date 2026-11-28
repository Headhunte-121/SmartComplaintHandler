"""End-to-end workflows for every role, driven through the HTTP API."""
import os
import sys

from fastapi.testclient import TestClient

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from app.core.database import SessionLocal  # noqa: E402
from app.db.seed import ensure_schema, seed_database  # noqa: E402
from app.main import app  # noqa: E402
from app.models.department import Department  # noqa: E402
from app.models.ticket import Ticket  # noqa: E402
import seed_demo  # noqa: E402

PW = "workflow-test-password"
seed_demo.DEMO_PASSWORD = PW
client = TestClient(app, raise_server_exceptions=False)


def _setup():
    ensure_schema()
    db = SessionLocal()
    try:
        if db.query(Department).count() == 0:
            seed_database(db)
        depts = seed_demo.seed_accounts(db)
        db.query(Ticket).delete()
        db.commit()
        seed_demo.seed_sample_tickets(db, depts)
    finally:
        db.close()


def _login(email):
    r = client.post("/api/v1/auth/login", json={"email": email, "password": PW})
    assert r.status_code == 200, (email, r.text)
    return {"Authorization": "Bearer " + r.json()["access_token"]}


def test_end_to_end_workflows():
    _setup()

    # --- Workflow 1: student files a complaint and tracks it
    student = _login("aarav24101@iiitnr.edu.in")
    r = client.post("/api/v1/tickets/", headers=student, json={
        "title": "Sparking from the wall socket",
        "description": "The wall socket near my bed is sparking and there is a burning smell.",
        "location": "Ramanujan House (Boys Hostel 3), Room 204"})
    assert r.status_code == 201, r.text
    t = r.json()
    assert t["priority"] in ("CRITICAL", "HIGH"), t["priority"]          # hazard keywords escalate priority
    assert t["department_name"] == "Electrical"
    assert t["assigned_team_id"] is not None and t["sla_deadline"]
    code, tid = t["tracking_code"], t["id"]
    tr = client.get(f"/api/v1/tickets/{code}", headers=student)
    assert tr.status_code == 200 and tr.json()["status"] == "SUBMITTED"
    mine = client.get("/api/v1/tickets/", headers=student).json()
    assert code in [x["tracking_code"] for x in mine]
    assert all(x["student_email"] == "aarav24101@iiitnr.edu.in" for x in mine)

    # --- Workflow 2: technician (department-wide) sees it and works it: start -> hold -> resume -> resolve
    tech = _login("tech.ramesh@iiitnr.edu.in")
    me = client.get("/api/v1/auth/me", headers=tech).json()
    queue = client.get("/api/v1/tickets/", headers=tech, params={"department_id": me["department_id"], "limit": 100}).json()
    assert code in [x["tracking_code"] for x in queue]
    assert client.patch(f"/api/v1/tickets/{tid}/status", headers=tech, json={"status": "IN_PROGRESS", "notes": "On site now"}).status_code == 200
    assert client.patch(f"/api/v1/tickets/{tid}/status", headers=tech, json={"status": "ON_HOLD", "notes": "Waiting for a new socket"}).status_code == 200
    assert client.patch(f"/api/v1/tickets/{tid}/status", headers=tech, json={"status": "IN_PROGRESS", "notes": "Part arrived"}).status_code == 200
    r = client.post(f"/api/v1/tickets/{tid}/resolve", headers=tech, json={"resolution_notes": "Replaced the socket and tested the circuit", "parts_replaced": "16A socket"})
    assert r.status_code == 200 and r.json()["status"] == "RESOLVED" and r.json()["resolved_at"]
    other = _login("tech.suresh@iiitnr.edu.in")  # plumber must not touch an electrical ticket
    assert client.patch(f"/api/v1/tickets/{tid}/status", headers=other, json={"status": "CLOSED"}).status_code in (403, 400)

    # --- Workflow 3: student sees resolution and rates it
    tr = client.get(f"/api/v1/tickets/{code}", headers=student).json()
    assert tr["status"] == "RESOLVED" and "Replaced the socket" in tr["resolution_notes"]
    r = client.post(f"/api/v1/tickets/{code}/feedback", headers=student, json={"rating": 5, "comments": "Fast and tidy"})
    assert r.status_code == 200 and r.json()["feedback_rating"] == 5
    assert client.post(f"/api/v1/tickets/{code}/feedback", headers=student, json={"rating": 1}).status_code == 409

    # --- Workflow 4: admin operations desk
    admin = _login("admin@iiitnr.edu.in")
    allt = client.get("/api/v1/tickets/", headers=admin, params={"limit": 1000}).json()
    by_status = {x["status"] for x in allt}
    assert {"SUBMITTED", "IN_PROGRESS", "ON_HOLD", "RESOLVED", "ESCALATED"} <= by_status, by_status
    assert client.get("/api/v1/teams/workloads", headers=admin).status_code == 200
    assert client.get("/api/v1/sla/breaches", headers=admin).status_code == 200
    open_t = next(x for x in allt if x["status"] == "SUBMITTED")
    r = client.patch(f"/api/v1/tickets/{open_t['id']}/priority", headers=admin, json={"new_priority": "CRITICAL", "override_reason": "Safety risk reported by warden"})
    assert r.status_code == 200 and r.json()["priority"] == "CRITICAL"
    teams = client.get("/api/v1/teams/workloads", headers=admin).json()
    target = next(x for x in teams if x["team_id"] != open_t["assigned_team_id"])
    r = client.patch(f"/api/v1/tickets/{open_t['id']}/reassign", headers=admin, json={"team_id": target["team_id"], "reason": "Closer squad is free"})
    assert r.status_code == 200
    r = client.post(f"/api/v1/tickets/{open_t['id']}/escalate", headers=admin, json={"escalation_reason": "Needs supervisor attention"})
    assert r.status_code == 200 and r.json()["status"] == "ESCALATED"
    r = client.patch(f"/api/v1/tickets/{open_t['id']}/status", headers=admin, json={"status": "IN_PROGRESS", "notes": "Cleared by admin"})
    assert r.status_code == 200

    # --- Workflow 5: super admin console, staff directory, squads, telemetry, map
    sup = _login("superadmin@iiitnr.edu.in")
    k = client.get("/api/v1/superadmin/telemetry", headers=sup).json()["kpis"]
    assert k["total_tickets"] >= 6 and k["resolved_tickets"] >= 2
    staff = client.get("/api/v1/auth/admins", headers=sup).json()
    assert len(staff) >= 8
    r = client.post("/api/v1/auth/admins", headers=sup, json={"name": "New Technician", "email": "new.tech@iiitnr.edu.in", "role": "TECHNICIAN", "department_name": "Electrical", "department_id": 1})
    assert r.status_code == 201
    new_id = r.json()["id"]
    assert client.patch(f"/api/v1/auth/admins/{new_id}/squad", headers=sup, json={"team_id": 1}).status_code == 200
    assert client.delete(f"/api/v1/auth/admins/{new_id}", headers=sup).status_code == 200
    assert client.get("/api/v1/campus/buildings").status_code == 200 and len(client.get("/api/v1/campus/buildings").json()) >= 10
    assert client.get("/api/v1/campus/roads").status_code == 200

    # --- Workflow 6: role isolation that must hold
    assert client.get("/api/v1/teams/workloads", headers=student).status_code == 403
    assert client.get("/api/v1/superadmin/telemetry", headers=admin).status_code == 200
    assert client.get("/api/v1/auth/admins", headers=student).status_code == 403
