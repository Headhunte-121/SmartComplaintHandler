"""
SmartComplaintHandler - Demo Data Seeder
Role: Idempotently prepares a database for a live demo: one known-password account per role
      (super admin, admin, one technician per trade, three students) and, optionally, a handful of
      sample tickets in different lifecycle states so every dashboard has something to show.

Usage (from the backend/ folder):
    python seed_demo.py                       # accounts only
    python seed_demo.py --sample-tickets      # accounts + sample tickets (only if there are no tickets yet)
    python seed_demo.py --append-samples --keep-existing-passwords   # add demo data without touching existing accounts or tickets
    python seed_demo.py --reset-tickets --sample-tickets   # wipe tickets first, then add the samples

Safety: it refuses to run against a non-SQLite database (for example Supabase) unless you pass
--allow-remote, so a stray DATABASE_URL can never be modified by accident.

Demo technicians are deliberately NOT linked to a single squad. A technician without a squad can act on
every ticket of their own trade, so a ticket routed to any squad of that trade (including the emergency
squads that CRITICAL tickets go to) is always workable during the demo.
"""
import argparse
import os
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

DEMO_PASSWORD = "REDACTED_PASSWORD"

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
    # Filed 3 hours ago with a 2-hour CRITICAL SLA: shows the red "breached" states and the At risk tab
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
    depts = {d.name: d.id for d in db.query(Department).all()}
    for email, name, role, dept in STAFF:
        _upsert_user(db, email, name, role, dept, depts.get(dept), keep_existing=keep_existing)
    for email, name, hostel, room, dept in STUDENTS:
        _upsert_user(db, email, name, "STUDENT", dept, depts.get(dept), hostel=hostel, room=room, keep_existing=keep_existing)
    db.commit()
    return depts


def seed_sample_tickets(db, depts):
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
    parser = argparse.ArgumentParser(description="Prepare a database for the SmartComplaintHandler demo.")
    parser.add_argument("--sample-tickets", action="store_true", help="add sample tickets in different states")
    parser.add_argument("--reset-tickets", action="store_true", help="delete ALL tickets first")
    parser.add_argument("--append-samples", action="store_true",
                        help="add the sample tickets even if tickets already exist (existing tickets are kept)")
    parser.add_argument("--keep-existing-passwords", action="store_true",
                        help="do not modify accounts that already exist (their passwords stay as they are)")
    parser.add_argument("--allow-remote", action="store_true", help="allow running against a non-SQLite database")
    args = parser.parse_args()

    db_url = settings.DATABASE_URL
    if "sqlite" not in db_url and not args.allow_remote:
        print("Refusing to run: DATABASE_URL is not SQLite. Pass --allow-remote if you really mean it.")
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
                seed_sample_tickets(db, depts)
            else:
                print("Tickets already exist; skipping samples (use --reset-tickets to start clean).")
    finally:
        db.close()

    if args.keep_existing_passwords:
        print("\nDemo accounts (new ones use password %s; accounts that already existed keep their own password)" % DEMO_PASSWORD)
    else:
        print("\nDemo accounts (password for all: %s)" % DEMO_PASSWORD)
    for email, name, role, _ in STAFF:
        print(f"  {role:<12} {email:<30} {name}")
    for email, name, *_ in STUDENTS:
        print(f"  {'STUDENT':<12} {email:<30} {name}")


if __name__ == "__main__":
    main()
