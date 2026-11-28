"""
Authentication, authorisation and security tests: institutional domain enforcement, password hashing,
JWT access and refresh tokens (including key rotation), Google sign-in verification, role-based access,
CORS and security headers, login lockout, and isolation between students.
"""
from pathlib import Path
import uuid
from fastapi.testclient import TestClient

from app.core.config import settings
from app.core.security import create_access_token, decode_access_token
from app.main import app
from app.services.user_service import reset_rate_limiters

client = TestClient(app, raise_server_exceptions=False)


def _mint_role_token(email: str, role: str, name: str = "Test User") -> str:
    return create_access_token(
        data={
            "sub": email,
            "name": name,
            "role": role,
            "department_name": "Computer Science & Engineering",
            "identifier": f"ID-{role}",
        }
    )


def test_login_student_standard():
    reset_rate_limiters()
    payload = {"email": "student26100@iiitnr.edu.in", "password": "securepassword123", "remember_me": False}
    resp = client.post("/api/v1/auth/login", json=payload)
    assert resp.status_code == 200
    data = resp.json()
    assert "access_token" in data
    assert "refresh_token" in data
    assert data["token_type"] == "bearer"
    assert data["expires_in_days"] == 1
    assert data["user"]["role"] == "STUDENT"
    assert data["user"]["email"] == "student26100@iiitnr.edu.in"
    assert "Test Student" in data["user"]["name"]
    assert "Batch" in data["user"]["identifier"]


def _ensure_local_admin(password: str) -> None:
    """Seed the local DB and give the seeded admin a known password (tests never touch production)."""
    from app.core.database import SessionLocal
    from app.core.security import hash_password
    from app.db.seed import ensure_schema, seed_database
    from app.models.user import User

    ensure_schema()
    db = SessionLocal()
    try:
        admin = db.query(User).filter(User.email == "admin@iiitnr.edu.in").first()
        if admin is None:
            seed_database(db)
            admin = db.query(User).filter(User.email == "admin@iiitnr.edu.in").first()
        admin.hashed_password = hash_password(password)
        admin.is_active = True
        admin.failed_login_attempts = 0
        admin.locked_until = None
        db.commit()
    finally:
        db.close()


def test_login_with_persistent_remember_me():
    reset_rate_limiters()
    _ensure_local_admin("admin-test-password")
    payload = {"email": "admin@iiitnr.edu.in", "password": "admin-test-password", "remember_me": True}
    resp = client.post("/api/v1/auth/login", json=payload)
    assert resp.status_code == 200
    data = resp.json()
    assert "access_token" in data
    assert "refresh_token" in data
    assert data["expires_in_days"] == 30


def test_login_non_institutional_rejected():
    payload = {"email": "student@gmail.com", "password": "password123"}
    resp = client.post("/api/v1/auth/login", json=payload)
    assert resp.status_code == 422


def test_register_refresh_change_password_and_me_lifecycle():
    reset_rate_limiters()
    unique_roll = str(uuid.uuid4().hex[:3])
    reg_email = f"student26{unique_roll}@iiitnr.edu.in"
    reg_payload = {
        "name": "Priya Sharma",
        "email": reg_email,
        "password": "mysecretpassword123",
        "department_name": "Computer Science & Engineering",
        "phone": "+91-9876543210",
        "remember_me": True,
    }

    resp_reg = client.post("/api/v1/auth/register", json=reg_payload)
    assert resp_reg.status_code == 201
    auth_data = resp_reg.json()
    assert "access_token" in auth_data
    assert "refresh_token" in auth_data
    assert auth_data["expires_in_days"] == 30
    assert auth_data["user"]["email"] == reg_email
    assert auth_data["user"]["role"] == "STUDENT"
    token = auth_data["access_token"]
    refresh_token = auth_data["refresh_token"]

    resp_dup = client.post("/api/v1/auth/register", json=reg_payload)
    assert resp_dup.status_code == 409

    resp_me = client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert resp_me.status_code == 200
    me_data = resp_me.json()
    assert me_data["email"] == reg_email
    assert me_data["name"] == "Priya Sharma"

    resp_refresh = client.post(
        "/api/v1/auth/refresh",
        json={"refresh_token": refresh_token, "remember_me": True},
    )
    assert resp_refresh.status_code == 200
    refreshed = resp_refresh.json()
    assert "access_token" in refreshed
    assert refreshed["user"]["email"] == reg_email

    resp_pw = client.post(
        "/api/v1/auth/change-password",
        headers={"Authorization": f"Bearer {token}"},
        json={"current_password": "mysecretpassword123", "new_password": "updatedpassword456"},
    )
    assert resp_pw.status_code == 200

    resp_login = client.post("/api/v1/auth/login", json={"email": reg_email, "password": "updatedpassword456"})
    assert resp_login.status_code == 200

    resp_bad = client.post("/api/v1/auth/login", json={"email": reg_email, "password": "mysecretpassword123"})
    assert resp_bad.status_code == 401


def test_list_and_create_and_delete_admin():
    superadmin_token = _mint_role_token("superadmin@iiitnr.edu.in", "SUPER_ADMIN", "Chief Admin")
    superadmin_headers = {"Authorization": f"Bearer {superadmin_token}"}
    resp = client.get("/api/v1/auth/admins", headers=superadmin_headers)
    assert resp.status_code == 200
    admins = resp.json()
    assert len(admins) >= 1

    new_admin = {
        "name": "Prof. Alok Sharma",
        "email": "alok.admin@iiitnr.edu.in",
        "role": "ADMIN",
        "department_name": "IT Support",
        "phone": "+91-9876543210",
    }
    resp_create = client.post("/api/v1/auth/admins", headers=superadmin_headers, json=new_admin)
    assert resp_create.status_code == 201
    created = resp_create.json()
    assert created["email"] == "alok.admin@iiitnr.edu.in"
    user_id = created["id"]

    resp_delete = client.delete(f"/api/v1/auth/admins/{user_id}", headers=superadmin_headers)
    assert resp_delete.status_code == 200


def test_purge_tickets():
    superadmin_token = _mint_role_token("superadmin@iiitnr.edu.in", "SUPER_ADMIN", "Chief Admin")
    superadmin_headers = {"Authorization": f"Bearer {superadmin_token}"}
    resp = client.post("/api/v1/auth/purge-tickets", headers=superadmin_headers)
    assert resp.status_code == 200
    data = resp.json()
    assert "purged_count" in data


def test_google_auth_success():
    payload = {
        "email": "student26100@iiitnr.edu.in",
        "name": "Test Student",
        "picture": "https://lh3.googleusercontent.com/a/default-user",
        "hd": "iiitnr.edu.in",
        "remember_me": True,
    }
    resp = client.post("/api/v1/auth/google", json=payload)
    assert resp.status_code == 200
    data = resp.json()
    assert "access_token" in data
    assert "refresh_token" in data
    assert data["expires_in_days"] == 30
    assert data["user"]["email"] == "student26100@iiitnr.edu.in"
    assert data["user"]["name"] == "Test Student"
    assert data["user"]["department_name"] == "Computer Science & Engineering"
    assert data["user"]["avatar_url"] == "https://lh3.googleusercontent.com/a/default-user"


def test_google_auth_non_iiitnr_rejected():
    payload = {
        "email": "student@gmail.com",
        "name": "Random User",
        "remember_me": True,
    }
    resp = client.post("/api/v1/auth/google", json=payload)
    assert resp.status_code == 403
    assert "strictly restricted to official @iiitnr.edu.in" in resp.json()["detail"]


def test_jwt_secret_key_rotation():
    """Tokens signed with the previous key stay valid after the signing key is rotated."""
    old_secret = settings.SECRET_KEY
    token_before_rotation = create_access_token({"sub": "student26100@iiitnr.edu.in", "role": "STUDENT"})

    try:
        settings.PREVIOUS_SECRET_KEY = old_secret
        settings.SECRET_KEY = "rotated-test-signing-key-0123456789abcdef"

        decoded = decode_access_token(token_before_rotation)
        assert decoded is not None
        assert decoded["sub"] == "student26100@iiitnr.edu.in"

        import jwt
        forged = jwt.encode(
            {"sub": "superadmin@iiitnr.edu.in", "role": "SUPER_ADMIN", "type": "access"},
            "attacker-key-32-bytes-minimum-padding-1234",
            algorithm="HS256",
        )
        assert decode_access_token(forged) is None
    finally:
        settings.SECRET_KEY = old_secret
        settings.PREVIOUS_SECRET_KEY = None


def test_admin_routes_require_staff_roles():
    """Anonymous callers and students cannot use administrative routes."""
    student_token = _mint_role_token("student26100@iiitnr.edu.in", "STUDENT", "Test Student")
    superadmin_token = _mint_role_token("superadmin@iiitnr.edu.in", "SUPER_ADMIN", "Chief Admin")
    student_headers = {"Authorization": f"Bearer {student_token}"}
    superadmin_headers = {"Authorization": f"Bearer {superadmin_token}"}

    assert client.get("/api/v1/auth/admins", headers=student_headers).status_code == 403
    assert client.post(
        "/api/v1/auth/admins",
        headers=student_headers,
        json={"name": "Rogue", "email": "rogue.admin@iiitnr.edu.in", "role": "ADMIN"},
    ).status_code == 403
    assert client.post("/api/v1/auth/purge-tickets", headers=student_headers).status_code == 403
    assert client.patch(
        "/api/v1/tickets/1/reassign",
        headers=student_headers,
        json={"team_id": 1, "reason": "Unauthorized student reassign"},
    ).status_code == 403
    assert client.post(
        "/api/v1/tickets/1/resolve",
        headers=student_headers,
        json={"resolution_notes": "Student trying to close ticket without permission"},
    ).status_code == 403

    # Unauthenticated requests are strictly rejected with 401 Unauthorized
    assert client.get("/api/v1/auth/admins").status_code == 401
    assert client.post("/api/v1/auth/purge-tickets").status_code == 401
    assert client.get("/api/v1/teams/workloads").status_code == 401
    assert client.get("/api/v1/sla/breaches").status_code == 401

    assert client.get("/api/v1/auth/admins", headers=superadmin_headers).status_code == 200


def test_google_strict_verification_blocks_spoofed_payloads():
    """In strict mode, unverified Google payloads are rejected."""
    prev_strict = settings.GOOGLE_STRICT_TOKEN_VERIFY
    try:
        settings.GOOGLE_STRICT_TOKEN_VERIFY = True
        resp = client.post(
            "/api/v1/auth/google",
            json={"email": "superadmin@iiitnr.edu.in", "name": "Spoofer", "hd": "iiitnr.edu.in"},
        )
        assert resp.status_code == 401

        resp_forged = client.post(
            "/api/v1/auth/google",
            json={"credential": "eyJhbGciOiJub25lIn0.eyJlbWFpbCI6InN1cGVyYWRtaW5AaWlpdG5yLmVkdS5pbiJ9."},
        )
        assert resp_forged.status_code in (401, 503)
    finally:
        settings.GOOGLE_STRICT_TOKEN_VERIFY = prev_strict


def test_cors_security_headers_and_health_check():
    """Only allowed origins receive CORS headers, security headers are present and the health check works."""
    resp = client.get("/health", headers={"Origin": "https://evil-phishing.com"})
    assert resp.status_code == 200
    assert resp.json()["status"] == "healthy"
    assert resp.headers.get("X-Content-Type-Options") == "nosniff"
    assert resp.headers.get("X-Frame-Options") == "DENY"
    assert resp.headers.get("Referrer-Policy") == "strict-origin-when-cross-origin"
    assert resp.headers.get("Content-Security-Policy") == "default-src 'self'; frame-ancestors 'none'; object-src 'none';"
    assert resp.headers.get("Permissions-Policy") == "geolocation=(), camera=(), microphone=()"
    assert resp.headers.get("Access-Control-Allow-Origin") != "https://evil-phishing.com"

    resp_vercel = client.get("/health", headers={"Origin": "https://smart-complaint-handler.vercel.app"})
    assert resp_vercel.headers.get("Access-Control-Allow-Origin") == "https://smart-complaint-handler.vercel.app"


def test_repeated_failed_logins_lock_the_account():
    """Repeated failed password attempts lock the account (429)."""
    reset_rate_limiters()
    unique_id = uuid.uuid4().hex[:4]
    email = f"lockout26{unique_id}@iiitnr.edu.in"

    reg = client.post(
        "/api/v1/auth/register",
        json={"name": "Lockout Test", "email": email, "password": "correctpassword123"},
    )
    assert reg.status_code == 201

    for _ in range(5):
        r = client.post("/api/v1/auth/login", json={"email": email, "password": "wrongpassword"})
        assert r.status_code == 401

    r_locked = client.post("/api/v1/auth/login", json={"email": email, "password": "correctpassword123"})
    assert r_locked.status_code == 429
    assert "locked" in r_locked.json()["detail"].lower()

    reset_rate_limiters()


def test_students_are_isolated_from_each_other():
    """A student cannot impersonate, list or rate another student's complaints, and page size is capped."""
    student_a_token = _mint_role_token("studenta26100@iiitnr.edu.in", "STUDENT", "Student A")
    student_b_token = _mint_role_token("studentb26101@iiitnr.edu.in", "STUDENT", "Student B")
    headers_a = {"Authorization": f"Bearer {student_a_token}"}
    headers_b = {"Authorization": f"Bearer {student_b_token}"}

    resp_create = client.post(
        "/api/v1/tickets/",
        headers=headers_a,
        json={
            "title": "Water cooler leaking on floor 2",
            "description": "Continuous water leak near the electrical conduit on the second floor.",
            "location": "Hostel H1 Floor 2",
            "student_name": "Spoofed Name",
            "student_email": "studentb26101@iiitnr.edu.in",
        },
    )
    assert resp_create.status_code == 201
    created_ticket = resp_create.json()
    assert created_ticket["student_email"] == "studenta26100@iiitnr.edu.in"
    assert created_ticket["student_name"] == "Student A"

    resp_idor_list = client.get(
        "/api/v1/tickets/?student_email=studenta26100@iiitnr.edu.in",
        headers=headers_b,
    )
    assert resp_idor_list.status_code == 403

    resp_idor_feedback = client.post(
        f"/api/v1/tickets/{created_ticket['id']}/feedback",
        headers=headers_b,
        json={"rating": 1, "comments": "Sabotaging another student's ticket rating"},
    )
    assert resp_idor_feedback.status_code == 403

    resp_dos = client.get("/api/v1/tickets/?limit=50000", headers=headers_a)
    assert resp_dos.status_code == 422


def test_frontend_auth_guards():
    """The production frontend ignores locally stored client IDs and detects expired tokens."""
    frontend_dir = Path(__file__).resolve().parent.parent.parent / "frontend" / "src"
    login_code = (frontend_dir / "pages" / "Login.jsx").read_text(encoding="utf-8")
    register_code = (frontend_dir / "pages" / "Register.jsx").read_text(encoding="utf-8")
    client_code = (frontend_dir / "api" / "client.js").read_text(encoding="utf-8")

    assert "GOOGLE_CLIENT_ID_PATTERN" in login_code
    assert "IS_PROD_BUILD" in login_code
    assert "GOOGLE_CLIENT_ID_PATTERN" in register_code
    assert "IS_PROD_BUILD" in register_code
    assert "export function isTokenExpired" in client_code


def test_iiitnr_hostel_room_persistence_and_zone_dispatch():
    """
    IIIT Naya Raipur Campus Map, Hostels & Student Room Persistence Verification:
    1. Student registration persists authentic IIIT-NR `hostel_name` (Ramanujan House) and `room_number` (Wing A, Room 204).
    2. `GET /api/v1/auth/me` returns the student's saved hostel and room number.
    3. `PATCH /api/v1/auth/profile` updates the student's hostel (Bhabha House) and room number (Wing B, Room 312).
    4. `compute_zone_affinity_bonus` matches authentic IIIT-NR hostels (Ramanujan, Bhabha, Bose, Raman, Shabhari)
       and academic/lab buildings (VLSI Lab, Room 131C, Smart E-Classroom E-101).
    """
    from app.services.dispatch_engine import compute_zone_affinity_bonus

    unique_suffix = uuid.uuid4().hex[:4]
    test_email = f"aarav26{unique_suffix}@iiitnr.edu.in"

    reg_resp = client.post(
        "/api/v1/auth/register",
        json={
            "name": "Aarav Verma",
            "email": test_email,
            "password": "StrongPassword123!",
            "hostel_name": "Ramanujan House (Boys Hostel 1)",
            "room_number": "Wing A, Room 204",
            "remember_me": True,
        },
    )
    assert reg_resp.status_code == 201
    reg_data = reg_resp.json()
    assert reg_data["user"]["hostel_name"] == "Ramanujan House (Boys Hostel 1)"
    assert reg_data["user"]["room_number"] == "Wing A, Room 204"
    token = reg_data["access_token"]

    me_resp = client.get(
        "/api/v1/auth/me",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert me_resp.status_code == 200
    me_data = me_resp.json()
    assert me_data["hostel_name"] == "Ramanujan House (Boys Hostel 1)"
    assert me_data["room_number"] == "Wing A, Room 204"

    patch_resp = client.patch(
        "/api/v1/auth/profile",
        headers={"Authorization": f"Bearer {token}"},
        json={
            "hostel_name": "Bhabha House (Boys Hostel 2)",
            "room_number": "Wing B, Room 312",
            "phone": "+91-9876543210",
        },
    )
    assert patch_resp.status_code == 200
    patched_user = patch_resp.json()
    assert patched_user["hostel_name"] == "Bhabha House (Boys Hostel 2)"
    assert patched_user["room_number"] == "Wing B, Room 312"
    assert patched_user["phone"] == "+91-9876543210"

    # Verify IIIT-NR Zone Affinity matching
    assert compute_zone_affinity_bonus("Ramanujan House (Boys Hostel 1), Wing A, Room 204", "Hostel Electrical Squad 1") == 1
    assert compute_zone_affinity_bonus("Shabhari House (Girls Hostel 2), Wing B, Room 118", "Hostel Plumbing Squad 2") == 1
    assert compute_zone_affinity_bonus("Academic Block, VLSI Lab (Room 202)", "Academic Power Crew") == 1
    assert compute_zone_affinity_bonus("Academic Block, Room 131C Data Centre", "Academic Network Squad") == 1


def test_unregistered_login_blocked_and_registration_allowed():
    reset_rate_limiters()
    random_id = str(uuid.uuid4().hex[:4])
    unregistered_email = f"unknown26{random_id}@iiitnr.edu.in"

    # 1. Unregistered user attempting password login must be rejected
    resp_pw_login = client.post(
        "/api/v1/auth/login",
        json={"email": unregistered_email, "password": "somepassword123"},
    )
    assert resp_pw_login.status_code == 401
    assert "invalid institutional email or password" in resp_pw_login.json()["detail"].lower()

    # 2. Unregistered user attempting Google login is auto-provisioned Just-In-Time
    resp_google_login = client.post(
        "/api/v1/auth/google",
        json={
            "email": unregistered_email,
            "name": "New Student",
            "hd": "iiitnr.edu.in",
            "is_registration": False,
        },
    )
    assert resp_google_login.status_code == 200
    google_data = resp_google_login.json()
    assert google_data["user"]["email"] == unregistered_email
    assert google_data["user"]["auth_provider"] == "google"
    assert google_data["user"]["has_password"] is False
    google_token = google_data["access_token"]

    # 3. Google user trying password login without a password set is rejected with actionable error
    resp_pw_blocked = client.post(
        "/api/v1/auth/login",
        json={"email": unregistered_email, "password": "anyrandompassword123"},
    )
    assert resp_pw_blocked.status_code == 401
    # Same generic message as an unknown email: no account enumeration
    assert resp_pw_blocked.json()["detail"] == resp_pw_login.json()["detail"]

    # 4. Google user initializes password in profile without current_password
    resp_set_pw = client.post(
        "/api/v1/auth/change-password",
        headers={"Authorization": f"Bearer {google_token}"},
        json={"new_password": "newpassword123"},
    )
    assert resp_set_pw.status_code == 200
    updated_user = resp_set_pw.json()
    assert updated_user["auth_provider"] == "both"
    assert updated_user["has_password"] is True

    # 5. Now user can log in with their newly set password
    resp_pw_success = client.post(
        "/api/v1/auth/login",
        json={"email": unregistered_email, "password": "newpassword123"},
    )
    assert resp_pw_success.status_code == 200
    assert resp_pw_success.json()["user"]["email"] == unregistered_email

    # 6. User can also still log in via Google SSO (dual login)
    resp_google_dual = client.post(
        "/api/v1/auth/google",
        json={
            "email": unregistered_email,
            "name": "New Student",
            "hd": "iiitnr.edu.in",
        },
    )
    assert resp_google_dual.status_code == 200
    assert resp_google_dual.json()["user"]["auth_provider"] == "both"


def test_privilege_escalation_on_registration_blocked():
    """
    Verify that self-registering an account with an email prefix like 'rogue.admin@iiitnr.edu.in'
    or 'fake.director@iiitnr.edu.in' CANNOT acquire ADMIN or SUPER_ADMIN role.
    It must strictly receive role='STUDENT'.
    """
    reset_rate_limiters()
    rogue_email = f"rogue.admin{uuid.uuid4().hex[:10]}@iiitnr.edu.in"
    resp = client.post(
        "/api/v1/auth/register",
        json={
            "name": "Rogue Attacker",
            "email": rogue_email,
            "password": "Password123!",
            "remember_me": False,
        },
    )
    assert resp.status_code == 201
    data = resp.json()
    assert data["user"]["role"] == "STUDENT"
    assert data["user"]["role"] != "ADMIN"
    assert data["user"]["role"] != "SUPER_ADMIN"


def test_public_tracking_masks_student_pii():
    """
    Public Ticket Tracking Privacy & PII Protection:
    1. Submitting a grievance records the student's name and email in the database.
    2. An unauthenticated public visitor querying /api/v1/tickets/{tracking_code}
       receives masked student name (e.g. 'D*****h P***l') and email (e.g. 'd*********2@iiitnr.edu.in').
    3. An unrelated student querying the ticket also receives masked PII.
    4. The authentic ticket owner (or Admin/SuperAdmin) receives unmasked student PII.
    """
    student_a_email = f"devansh26{uuid.uuid4().hex[:4]}@iiitnr.edu.in"
    student_b_email = f"other26{uuid.uuid4().hex[:4]}@iiitnr.edu.in"
    student_a_token = _mint_role_token(student_a_email, "STUDENT", "Devansh Patel")
    student_b_token = _mint_role_token(student_b_email, "STUDENT", "Other Student")
    admin_token = _mint_role_token("admin@iiitnr.edu.in", "ADMIN", "Facilities Admin")

    resp_create = client.post(
        "/api/v1/tickets/",
        headers={"Authorization": f"Bearer {student_a_token}"},
        json={
            "title": "Air conditioner tripping breaker in Room 302",
            "description": "Short circuiting MCB whenever compressor starts.",
            "location": "Hostel Ramanujan Block B, Room 302",
            "student_name": "Devansh Patel",
            "student_email": student_a_email,
        },
    )
    assert resp_create.status_code == 201
    created = resp_create.json()
    tracking_code = created["tracking_code"]

    # 1. Unauthenticated public visitor tracking ticket
    resp_anon = client.get(f"/api/v1/tickets/{tracking_code}")
    assert resp_anon.status_code == 200
    anon_data = resp_anon.json()
    assert anon_data["tracking_code"] == tracking_code
    assert anon_data["title"] == "Air conditioner tripping breaker in Room 302"
    assert anon_data["student_name"] != "Devansh Patel"
    assert anon_data["student_name"].startswith("D") and anon_data["student_name"].endswith("l")
    assert "*" in anon_data["student_name"]
    assert anon_data["student_email"] != student_a_email
    assert "*" in anon_data["student_email"]
    assert anon_data["student_email"].endswith("@iiitnr.edu.in")

    # 2. Unrelated student tracking ticket
    resp_student_b = client.get(
        f"/api/v1/tickets/{tracking_code}",
        headers={"Authorization": f"Bearer {student_b_token}"},
    )
    assert resp_student_b.status_code == 200
    b_data = resp_student_b.json()
    assert b_data["student_name"] == anon_data["student_name"]
    assert b_data["student_email"] == anon_data["student_email"]

    # 3. Authentic ticket owner tracking ticket
    resp_owner = client.get(
        f"/api/v1/tickets/{tracking_code}",
        headers={"Authorization": f"Bearer {student_a_token}"},
    )
    assert resp_owner.status_code == 200
    owner_data = resp_owner.json()
    assert owner_data["student_name"] == "Devansh Patel"
    assert owner_data["student_email"] == student_a_email

    # 4. Facilities Admin tracking ticket
    resp_admin = client.get(
        f"/api/v1/tickets/{tracking_code}",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp_admin.status_code == 200
    admin_data = resp_admin.json()
    assert admin_data["student_name"] == "Devansh Patel"
    assert admin_data["student_email"] == student_a_email


def test_cross_site_vercel_deployment_and_api_security():
    """
    Verification of Decoupled Multi-Site Vercel Architecture & Zero-Trust API Security:
    1. Legitimate frontend origin on Vercel sends preflight OPTIONS and receives status 200 with credentials.
    2. Legitimate preview branches (smart-complaint-*.vercel.app) pass CORS.
    3. Unrelated / malicious Vercel apps (e.g. attacker-phishing.vercel.app) are rejected by CORS.
    4. Custom institutional domains in CORS_ORIGINS (e.g. https://complaints.iiitnr.ac.in) are allowed.
    5. Wildcard header support in preflight (Authorization, X-AI-API-Key, Content-Type) succeeds.
    6. /api/v1/auth/me rejects unauthenticated callers with 401 and validates JWT Bearer tokens.
    """
    # 1. Preflight OPTIONS from legitimate frontend deployment
    resp_options = client.options(
        "/api/v1/tickets/",
        headers={
            "Origin": "https://smart-complaint-handler.vercel.app",
            "Access-Control-Request-Method": "POST",
            "Access-Control-Request-Headers": "authorization,content-type,x-ai-api-key",
        },
    )
    assert resp_options.status_code == 200
    assert resp_options.headers.get("access-control-allow-origin") == "https://smart-complaint-handler.vercel.app"
    assert resp_options.headers.get("access-control-allow-credentials") == "true"

    # 2. Preview branch on Vercel matching project pattern
    resp_preview = client.get(
        "/health",
        headers={"Origin": "https://smart-complaint-pr-42.vercel.app"},
    )
    assert resp_preview.headers.get("access-control-allow-origin") == "https://smart-complaint-pr-42.vercel.app"

    # 3. Unrelated malicious Vercel site is rejected
    resp_malicious_vercel = client.get(
        "/health",
        headers={"Origin": "https://attacker-phishing.vercel.app"},
    )
    assert resp_malicious_vercel.headers.get("access-control-allow-origin") != "https://attacker-phishing.vercel.app"

    # 4. Custom institutional domain support via CORS_ORIGINS
    prev_origins = settings.CORS_ORIGINS
    try:
        settings.CORS_ORIGINS = "https://complaints.iiitnr.ac.in,http://localhost:5173"
        resp_custom = client.get(
            "/health",
            headers={"Origin": "https://complaints.iiitnr.ac.in"},
        )
        assert resp_custom.headers.get("access-control-allow-origin") == "https://complaints.iiitnr.ac.in"
    finally:
        settings.CORS_ORIGINS = prev_origins

    # 5. /api/v1/auth/me authentication guard
    resp_unauth_me = client.get("/api/v1/auth/me")
    assert resp_unauth_me.status_code == 401

    token = _mint_role_token("teststudent@iiitnr.edu.in", "STUDENT", "Test Student")
    resp_auth_me = client.get(
        "/api/v1/auth/me",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert resp_auth_me.status_code == 200
    assert resp_auth_me.json()["email"] == "teststudent@iiitnr.edu.in"


def test_account_linking_email_first_then_google():
    """
    Verify reverse account linking:
    User registers with Email + Password first, then later signs in with Google SSO.
    System cryptographically links the identities into dual-provider ('both'),
    retaining original password, complaints, and profile data intact.
    """
    reset_rate_limiters()
    random_id = str(uuid.uuid4().hex[:5])
    test_email = f"linking{random_id}@iiitnr.edu.in"

    # 1. Register with email and password
    reg_resp = client.post(
        "/api/v1/auth/register",
        json={
            "name": "Linking Student",
            "email": test_email,
            "password": "Password12345",
            "department_name": "Data Science & Artificial Intelligence",
        },
    )
    assert reg_resp.status_code == 201
    assert reg_resp.json()["user"]["auth_provider"] == "password"
    assert reg_resp.json()["user"]["has_password"] is True

    # 2. Later, user clicks 'Sign in with Google' with the same institutional email
    google_resp = client.post(
        "/api/v1/auth/google",
        json={
            "email": test_email,
            "name": "Linking Student (Google)",
            "picture": "https://lh3.googleusercontent.com/a/google-avatar",
            "hd": "iiitnr.edu.in",
        },
    )
    assert google_resp.status_code == 200
    linked_user = google_resp.json()["user"]
    assert linked_user["auth_provider"] == "both"
    assert linked_user["has_password"] is True
    assert linked_user["avatar_url"] == "https://lh3.googleusercontent.com/a/google-avatar"

    # 3. User can still log in with their original password
    pw_resp = client.post(
        "/api/v1/auth/login",
        json={"email": test_email, "password": "Password12345"},
    )
    assert pw_resp.status_code == 200
    assert pw_resp.json()["user"]["auth_provider"] == "both"


def test_password_change_requires_current_password_if_set():
    """
    Verify that an account that ALREADY has a password set MUST provide a valid current_password
    when updating it, while Google-only accounts do not require current_password.
    """
    reset_rate_limiters()
    random_id = str(uuid.uuid4().hex[:5])
    test_email = f"pwguard{random_id}@iiitnr.edu.in"

    # 1. Register user with password
    reg_resp = client.post(
        "/api/v1/auth/register",
        json={
            "name": "Password Guard Student",
            "email": test_email,
            "password": "InitialPassword123",
        },
    )
    assert reg_resp.status_code == 201
    token = reg_resp.json()["access_token"]

    # 2. Attempt change without current_password -> must fail
    resp_no_current = client.post(
        "/api/v1/auth/change-password",
        headers={"Authorization": f"Bearer {token}"},
        json={"new_password": "NewSecretPassword123"},
    )
    assert resp_no_current.status_code == 400
    assert "current password" in resp_no_current.json()["detail"].lower()

    # 3. Attempt change with incorrect current_password -> must fail
    resp_wrong_current = client.post(
        "/api/v1/auth/change-password",
        headers={"Authorization": f"Bearer {token}"},
        json={"current_password": "WrongPassword999", "new_password": "NewSecretPassword123"},
    )
    assert resp_wrong_current.status_code == 400
    assert "current password is incorrect" in resp_wrong_current.json()["detail"].lower()

    # 4. Attempt change with correct current_password -> succeeds
    resp_correct = client.post(
        "/api/v1/auth/change-password",
        headers={"Authorization": f"Bearer {token}"},
        json={"current_password": "InitialPassword123", "new_password": "NewSecretPassword123"},
    )
    assert resp_correct.status_code == 200
    assert resp_correct.json()["has_password"] is True




