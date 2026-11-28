"""
Sample data seeder.

Creates one account per role (super admin, admin, a technician per trade and three students) and,
optionally, sample tickets in different lifecycle states.

Usage (from the backend/ folder):
    python seed_demo.py --password "<password>"                    # accounts only
    python seed_demo.py --sample-tickets --password "<password>"   # accounts and sample tickets (empty database)
    python seed_demo.py --reset-tickets --sample-tickets           # delete all tickets first, then add samples
    python seed_demo.py --append-samples --keep-existing-passwords # add samples, leave existing accounts untouched

No password is stored in the repository: pass --password, set DEMO_PASSWORD, or let the script generate
one and print it. The script refuses to run against a non-SQLite database unless --allow-remote is given.

Sample technicians are not linked to a single squad, so each can work every ticket of their trade.
"""
import argparse
import os
import secrets
import sys
from datetime import datetime, timedelta, timezone

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from app.core.config import settings  # noqa: E402
from app.core.database import SessionLocal  # noqa: E402
from app.core.security import hash_password  # noqa: E402
from app.db.seed import ensure_schema, seed_database  # noqa: E402
from app.models.department import Department  # noqa: E402
from app.models.ticket import Ticket  # noqa: E402
from app.models.user import User  # noqa: E402

# main() sets this from --password, the DEMO_PASSWORD environment variable, or a random value
DEMO_PASSWORD = os.getenv("DEMO_PASSWORD", "")

STAFF = [
    ("superadmin@iiitnr.edu.in", "Prof. (Dr.) Om Prakash Vyas (Director)", "SUPER_ADMIN", "Office of the Director"),
    ("admin@iiitnr.edu.in", "Rakesh Kumar Mishra (Estate Officer)", "ADMIN", "General Administration"),
    ("tech.ramesh@iiitnr.edu.in", "Ramesh Kumar (Electrical Tech Lead)", "TECHNICIAN", "Electrical"),
    ("tech.suresh@iiitnr.edu.in", "Suresh Patel (Plumbing Specialist)", "TECHNICIAN", "Plumbing"),
    ("tech.rajesh@iiitnr.edu.in", "Rajesh Baghel (Sanitation Supervisor)", "TECHNICIAN", "Sanitation"),
    ("tech.vikram@iiitnr.edu.in", "Vikram Sahu (Master Carpenter)", "TECHNICIAN", "Carpentry"),
    ("parvinder@iiitnr.edu.in", "Parvinder Singh (Network Engineer)", "TECHNICIAN", "IT Support"),
    ("tech.amit@iiitnr.edu.in", "Amit Sharma (Estate and Facility Tech)", "TECHNICIAN", "General Administration"),
]

STUDENTS = [
    ("aarav24101@iiitnr.edu.in", "Aarav Sharma", "Ramanujan House (Boys Hostel 3)", "Room 204",
     "Data Science & Artificial Intelligence"),
    ("diya24102@iiitnr.edu.in", "Diya Patel", "Bhabha House (Girls Hostel 2)", "Room 221",
     "Electronics & Communication Engineering"),
    ("rohan24100@iiitnr.edu.in", "Rohan Verma", "Raman House (Boys Hostel 1)", "Room 118",
     "Computer Science & Engineering"),
]

# (student index, title, description, location, trade, priority, final state, hours since it was filed)
SAMPLE_TICKETS = [
    (0, "Ceiling fan regulator broken", "The ceiling fan in my room stopped working and the regulator is hot to touch.",
     "Ramanujan House (Boys Hostel 3), Room 204", "Electrical", "HIGH", "SUBMITTED"),
    (1, "Washroom tap leaking continuously", "The tap in the washroom keeps leaking and the floor is always wet.",
     "Bhabha House (Girls Hostel 2), Room 221", "Plumbing", "MEDIUM", "IN_PROGRESS"),
    (2, "Wi-Fi not working on second floor", "No Wi-Fi signal in the second floor corridor since morning.",
     "Raman House (Boys Hostel 1), Floor 2", "IT Support", "HIGH", "ON_HOLD"),
    (0, "Garbage not collected near mess", "Garbage bins near the mess have not been cleared for two days.",
     "Ramanujan House (Boys Hostel 3), Mess", "Sanitation", "LOW", "RESOLVED_RATED"),
    (1, "Door lock jammed", "The door lock of my room is jammed and the key does not turn.",
     "Bhabha House (Girls Hostel 2), Room 221", "Carpentry", "MEDIUM", "ESCALATED", 5),
    # Filed 3 hours ago with a 2-hour CRITICAL SLA, so one ticket is already breached
    (2, "Water pipe burst in chemistry lab", "A pipe burst in Lab 2 and water is flooding the floor near the electrical panel.",
     "Science Block, Lab 2", "Plumbing", "CRITICAL", "SUBMITTED", 3),
]


def _upsert_user(db, email, name, role, dept_name, dept_id, *, hostel=None, room=None, keep_existing=False):
    user = db.query(User).filter(User.email == email).first()
    if user is not None and keep_existing:
        # Leave the real account exactly as it is (password, role, squad); only lift a lockout.
        user.failed_login_attempts = 0
        user.locked_until = None
        return user
    pw_hash = hash_password(DEMO_PASSWORD)
    if user is None:
        user = User(email=email)
        db.add(user)
    user.name = name
    user.role = role
    user.department_name = dept_name
    user.department_id = dept_id
    user.team_id = None
    user.team_name = None
    user.hostel_name = hostel
    user.room_number = room
    user.hashed_password = pw_hash
    user.auth_provider = "password"
    user.email_verified = True
    user.is_active = True
    user.failed_login_attempts = 0
    user.locked_until = None
    return user


def seed_accounts(db, keep_existing=False):
    if not DEMO_PASSWORD:
        raise ValueError("Set DEMO_PASSWORD before seeding accounts.")
    depts = {d.name: d.id for d in db.query(Department).all()}
    for email, name, role, dept in STAFF:
        _upsert_user(db, email, name, role, dept, depts.get(dept), keep_existing=keep_existing)
    for email, name, hostel, room, dept in STUDENTS:
        _upsert_user(db, email, name, "STUDENT", dept, depts.get(dept), hostel=hostel, room=room, keep_existing=keep_existing)
    db.commit()
    return depts


def seed_sample_tickets(db, depts, sla_buffer_hours=0):
    from app.schemas.ticket import TicketCreate
    from app.services.ticket_service import (
        create_ticket,
        escalate_ticket,
        resolve_ticket,
        submit_ticket_feedback,
        update_ticket_status,
    )

    for idx, title, desc, location, trade, priority, state, *rest in SAMPLE_TICKETS:
        hours_ago = rest[0] if rest else 0
        email, name = STUDENTS[idx][0], STUDENTS[idx][1]
        # Explicit department + priority keeps seeding offline (no AI provider call).
        ticket = create_ticket(
            db=db,
            ticket_in=TicketCreate(title=title, description=desc, location=location),
            department_id=depts[trade],
            priority=priority,
            created_at=(datetime.now(timezone.utc) - timedelta(hours=hours_ago)) if hours_ago else None,
            student_name=name,
            student_email=email,
        )
        if state in ("IN_PROGRESS", "ON_HOLD", "RESOLVED_RATED"):
            update_ticket_status(db, ticket.id, "IN_PROGRESS", "Work started on site.", actor="demo.seed")
        if state == "ON_HOLD":
            update_ticket_status(db, ticket.id, "ON_HOLD", "Work paused: waiting for a replacement access point.", actor="demo.seed")
        if state == "ESCALATED":
            escalate_ticket(db, ticket.id, "Lock mechanism needs a specialist and a spare part.", supervisor_id="demo.seed")
        if state == "RESOLVED_RATED":
            resolve_ticket(db, ticket.id, "Bins cleared and the area disinfected.", None, technician="Rajesh Baghel (Sanitation Supervisor)")
            submit_ticket_feedback(db, ticket.id, 5, "Quick and clean, thank you!", student_name=name)
        # Optionally push deadlines out so seeded tickets stay within SLA for longer.
        # The deliberately overdue CRITICAL ticket keeps its real (breached) deadline.
        intentionally_breached = priority == "CRITICAL" and hours_ago >= 3
        if sla_buffer_hours and not intentionally_breached and ticket.sla_deadline is not None:
            ticket.sla_deadline = ticket.sla_deadline + timedelta(hours=sla_buffer_hours)
            db.commit()
        print(f"  [+] {ticket.tracking_code}  {state:<14} {trade:<10} {title}")


def _sync_postgres_sequences(db):
    """Rows seeded with explicit ids can leave the id sequences behind, which makes inserts collide."""
    from sqlalchemy import text
    for table in ("departments", "maintenance_teams", "users", "tickets"):
        try:
            seq = db.execute(text(f"SELECT pg_get_serial_sequence('{table}', 'id')")).scalar()
            if seq:
                max_id = db.execute(text(f"SELECT COALESCE(MAX(id), 0) FROM {table}")).scalar() or 0
                if max_id > 0:
                    db.execute(text(f"SELECT setval('{seq}', {max_id})"))
                    db.commit()
        except Exception:
            db.rollback()


def main():
    parser = argparse.ArgumentParser(description="Create sample accounts and tickets.")
    parser.add_argument("--sample-tickets", action="store_true", help="add sample tickets in different states")
    parser.add_argument("--reset-tickets", action="store_true", help="delete ALL tickets first")
    parser.add_argument("--append-samples", action="store_true",
                        help="add the sample tickets even if tickets already exist (existing tickets are kept)")
    parser.add_argument("--keep-existing-passwords", action="store_true",
                        help="do not modify accounts that already exist (their passwords stay as they are)")
    parser.add_argument("--sla-buffer-hours", type=int, default=0,
                        help="extend the sample tickets' SLA deadlines by N hours")
    parser.add_argument("--password", help="password for the accounts this script creates (default: random)")
    parser.add_argument("--allow-remote", action="store_true", help="allow running against a non-SQLite database")
    args = parser.parse_args()

    db_url = settings.DATABASE_URL
    if "sqlite" not in db_url and not args.allow_remote:
        print("Refusing to run: DATABASE_URL is not SQLite. Pass --allow-remote if you really mean it.")
        sys.exit(2)

    global DEMO_PASSWORD
    DEMO_PASSWORD = args.password or DEMO_PASSWORD or secrets.token_urlsafe(9)
    if len(DEMO_PASSWORD) < 6:
        print("The password must be at least 6 characters.")
        sys.exit(2)

    ensure_schema()
    db = SessionLocal()
    try:
        if db.query(Department).count() == 0:
            seed_database(db)
        if "postgresql" in db_url:
            _sync_postgres_sequences(db)
        depts = seed_accounts(db, keep_existing=args.keep_existing_passwords)

        if args.reset_tickets:
            n = db.query(Ticket).delete()
            db.commit()
            print(f"Deleted {n} existing tickets.")

        if args.sample_tickets or args.append_samples:
            if args.append_samples or db.query(Ticket).count() == 0:
                print("Adding sample tickets:")
                seed_sample_tickets(db, depts, sla_buffer_hours=args.sla_buffer_hours)
            else:
                print("Tickets already exist; skipping samples (use --reset-tickets to start clean).")
    finally:
        db.close()

    if args.keep_existing_passwords:
        print("\nAccounts (new ones use password %s; accounts that already existed keep their own password)" % DEMO_PASSWORD)
    else:
        print("\nAccounts (password for all: %s)" % DEMO_PASSWORD)
    for email, name, role, _ in STAFF:
        print(f"  {role:<12} {email:<30} {name}")
    for email, name, *_ in STUDENTS:
        print(f"  {'STUDENT':<12} {email:<30} {name}")


if __name__ == "__main__":
    main()
