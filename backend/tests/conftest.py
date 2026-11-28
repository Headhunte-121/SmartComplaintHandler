"""Test isolation: run the suite against a throwaway SQLite file, never a developer or production database."""
import os
import tempfile

import pytest

_TEST_DB = os.path.join(tempfile.gettempdir(), "smart_complaints_pytest.db")
if os.path.exists(_TEST_DB):
    os.remove(_TEST_DB)
os.environ["DATABASE_URL"] = f"sqlite:///{_TEST_DB}"


@pytest.fixture(scope="session", autouse=True)
def test_accounts():
    """Create the student and admin accounts that the API tests sign in with."""
    from app.core.database import SessionLocal
    from app.core.security import hash_password
    from app.db.seed import ensure_schema, seed_database
    from app.models.department import Department
    from app.models.user import User

    ensure_schema()
    db = SessionLocal()
    try:
        if db.query(Department).count() == 0:
            seed_database(db)
        accounts = (
            ("student26100@iiitnr.edu.in", "Test Student", "STUDENT", "securepassword123",
             "Computer Science & Engineering", "Ramanujan House (Boys Hostel 3)", "Room 204"),
            ("admin@iiitnr.edu.in", "Test Admin", "ADMIN", "adminpassword123",
             "General Administration", None, None),
        )
        for email, name, role, password, department, hostel, room in accounts:
            user = db.query(User).filter(User.email == email).first()
            if user is None:
                user = User(email=email)
                db.add(user)
            user.name = name
            user.role = role
            user.hashed_password = hash_password(password)
            user.auth_provider = "password"
            user.department_name = department
            user.hostel_name = hostel
            user.room_number = room
            user.email_verified = True
            user.is_active = True
            user.failed_login_attempts = 0
            user.locked_until = None
        db.commit()
    finally:
        db.close()
