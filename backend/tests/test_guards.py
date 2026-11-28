"""Guards on direct ticket updates, reassignment, triage preview, API docs and account registration."""
import uuid

from fastapi.testclient import TestClient

from app.core.security import create_access_token
from app.main import app

client = TestClient(app, raise_server_exceptions=False)


def _headers(email: str, role: str, **extra) -> dict:
    token = create_access_token(data={"sub": email, "name": "Test Staff", "role": role, **extra})
    return {"Authorization": f"Bearer {token}"}


def _new_ticket() -> dict:
    uid = uuid.uuid4().hex[:5]
    res = client.post(
        "/api/v1/tickets/",
        headers=_headers(f"guard{uid}@iiitnr.edu.in", "STUDENT"),
        json={"title": "Fan not working", "description": "Ceiling fan stopped working in room", "location": "Hostel Room 204"},
    )
    assert res.status_code == 201
    return res.json()


def test_direct_update_appends_notes_and_validates_fields():
    admin = _headers("admin@iiitnr.edu.in", "ADMIN")
    ticket = _new_ticket()
    tid = ticket["id"]

    r = client.patch(f"/api/v1/tickets/{tid}", headers=admin, json={"resolution_notes": "Checked wiring on site"})
    assert r.status_code == 200
    r = client.patch(f"/api/v1/tickets/{tid}", headers=admin, json={"resolution_notes": "Second visit planned"})
    notes = r.json()["resolution_notes"]
    assert "Checked wiring on site" in notes and "Second visit planned" in notes  # nothing overwritten

    assert client.patch(f"/api/v1/tickets/{tid}", headers=admin, json={"priority": "BANANA"}).status_code == 400
    assert client.patch(f"/api/v1/tickets/{tid}", headers=admin, json={"assigned_team_id": 999999}).status_code == 404
    assert client.patch(f"/api/v1/tickets/{tid}", headers=admin, json={"department_id": 999999}).status_code == 404

    r = client.patch(f"/api/v1/tickets/{tid}", headers=admin, json={"priority": "CRITICAL"})
    assert r.status_code == 200 and r.json()["priority"] == "CRITICAL"
    assert "PRIORITY_CHANGE" in r.json()["resolution_notes"]


def test_technician_cannot_change_routing_fields():
    ticket = _new_ticket()
    tech = _headers("tech.x@iiitnr.edu.in", "TECHNICIAN", id=None)
    # Technician without a squad/department is out of scope for any ticket
    assert client.patch(f"/api/v1/tickets/{ticket['id']}", headers=tech, json={"priority": "LOW"}).status_code == 403


def test_reassign_rejects_terminal_ticket():
    admin = _headers("admin@iiitnr.edu.in", "ADMIN")
    ticket = _new_ticket()
    tid = ticket["id"]
    assert client.patch(f"/api/v1/tickets/{tid}/status", headers=admin, json={"status": "IN_PROGRESS", "notes": "started"}).status_code == 200
    assert client.patch(f"/api/v1/tickets/{tid}/status", headers=admin, json={"status": "RESOLVED", "notes": "Replaced the fan capacitor"}).status_code == 200
    r = client.patch(f"/api/v1/tickets/{tid}/reassign", headers=admin, json={"team_id": 1, "reason": "should be refused now"})
    assert r.status_code == 409


def test_triage_preview_requires_login():
    body = {"title": "Spark from socket", "description": "sparks and burning smell from the socket"}
    assert client.post("/api/v1/tickets/triage-preview", json=body).status_code == 401


def test_docs_page_is_not_blocked_by_api_csp_but_api_still_is():
    assert "content-security-policy" not in client.get("/docs").headers
    assert "default-src 'self'" in client.get("/health").headers["content-security-policy"]


def test_removed_otp_endpoints_return_404():
    assert client.post("/api/v1/auth/send-otp", json={"email": "a1@iiitnr.edu.in"}).status_code == 404
    assert client.post("/api/v1/auth/verify-otp", json={"email": "a1@iiitnr.edu.in", "otp": "123456"}).status_code == 404


def test_register_over_existing_passwordless_staff_is_refused():
    r = client.post("/api/v1/auth/register", json={"email": "admin@iiitnr.edu.in", "password": "takeover123"})
    assert r.status_code == 409
