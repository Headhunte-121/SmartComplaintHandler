# Architecture

## Layers

The backend is split into three layers, each with one job:

| Layer | Location | Responsibility |
| :--- | :--- | :--- |
| Endpoints | `backend/app/api/v1/endpoints/` | HTTP concerns: authentication, status codes, request and response models |
| Services | `backend/app/services/` | Business rules, reusable and testable without HTTP |
| Models | `backend/app/models/` | Database tables |

Pydantic schemas in `backend/app/schemas/` validate input and shape output. The same SQLAlchemy models run on PostgreSQL and SQLite.

## Data model

```
departments 1 ── * maintenance_teams 1 ── * tickets * ── 1 departments
                           │
                           └── * users
campus_buildings, campus_roads      map data (JSON geometry)
```

- **users**: identity, role, department and squad, residence, sign-in metadata and lockout counters.
- **tickets**: tracking code, description, location, priority, status, department, squad, timestamps, SLA deadline, feedback, and an append-only activity log.

A ticket references its requester by email, so ticket history survives account changes.

## Life of a complaint

1. The submit page posts to `POST /api/v1/tickets/`.
2. The endpoint authenticates the caller. For students, the requester identity always comes from the token.
3. `ticket_service.create_ticket` triages the text, selects a squad, calculates the SLA deadline and generates a tracking code.
4. Technicians and admins move the ticket through its lifecycle; every transition is validated and logged.
5. After resolution the requester rates the repair.

## Core algorithms

### Triage (`ai_triage_service`, `classifier`, `priority_engine`)

If an LLM API key is configured, the complaint is classified by the model, which must answer with structured JSON. On any error, or without a key, local rules take over:

- **Department**: keyword scoring per department, with title matches weighted double. No match falls back to General Administration.
- **Priority**: an ordered rule ladder using whole-word matching. Safety hazards give `CRITICAL`, major service disruptions `HIGH`, cosmetic issues `LOW`, everything else `MEDIUM`.

### Dispatch (`dispatch_engine`)

Critical tickets go straight to the department's emergency squad where one exists. Otherwise the active squad with the fewest open tickets wins, with a small preference for squads that specialise in the location's zone. Ties are broken deterministically.

### SLA (`sla_engine`)

| Priority | Time to resolve |
| :--- | :--- |
| CRITICAL | 2 hours |
| HIGH | 8 hours |
| MEDIUM | 24 hours |
| LOW | 72 hours |

A ticket is in warning state when 20% or less of its time remains, and breached once the deadline passes.

### Lifecycle (`lifecycle`)

Statuses are `SUBMITTED`, `ASSIGNED`, `IN_PROGRESS`, `ON_HOLD`, `ESCALATED`, `RESOLVED`, `CLOSED` and `CANCELLED`. Allowed transitions are defined in a single table (`VALID_TRANSITIONS`). Resolving requires closure notes, cancelling requires a reason, and `CLOSED` and `CANCELLED` are final.

## Security model

- Passwords are hashed with bcrypt.
- Sessions use signed JWT access and refresh tokens.
- Every protected route declares its allowed roles; technicians are additionally limited to their own squad, or their department when they have no squad.
- Repeated failed sign-ins lock an account temporarily.
- Google sign-in is verified server-side and restricted to the institute domain.
- Error responses never expose internals, and standard security headers are set on every response.

## Frontend

A React single-page application. `AuthProvider` holds the session, the router sends each role to its workspace and guards pages, and one Axios client attaches tokens and refreshes them when they expire. Each backend area has a small client module in `frontend/src/api/`.
