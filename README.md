# Smart Complaint Handler

A full-stack campus maintenance platform for IIIT Naya Raipur. Students report a problem, the system works out which department owns it and how urgent it is, dispatches it to a maintenance squad, starts an SLA clock, and keeps everyone informed until the repair is verified and rated.

## Features

- **Automatic triage** of free-text complaints into department and priority, using an optional LLM (Groq or Gemini) with a rule-based fallback that works fully offline.
- **Workload-aware dispatch** to the least loaded squad, with a direct route to emergency squads for critical hazards.
- **SLA tracking** with per-priority deadlines, live countdowns and breach alerts.
- **Controlled ticket lifecycle** enforced by a state machine, with an audit trail of every change.
- **Role-based workspaces** for students, technicians, facility admins and the super admin.
- **Public-safe tracking** by ticket code, with submitter details masked for other viewers.
- **Interactive campus map** built from the campus GIS data.
- **Institutional sign-in** with email and password or Google Workspace (`@iiitnr.edu.in`).

## Roles

| Role | Can do |
| :--- | :--- |
| Student | File complaints, track them, rate resolved work |
| Technician | Work the queue for their squad or trade: start, hold, escalate, resolve |
| Admin | Run the operations desk: reassign squads, override priority, handle escalations |
| Super admin | Everything above, plus staff management and campus-wide oversight |

## Architecture

```
React SPA  ──HTTPS/JSON──►  FastAPI  ──SQLAlchemy──►  PostgreSQL (production)
(Vite, Tailwind)            endpoints → services → models    SQLite (development, tests)
                                 │
                                 └── optional LLM triage, with local fallback
```

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for the data model, request flow and core algorithms.

## Tech stack

| Layer | Technology |
| :--- | :--- |
| Frontend | React 18, Vite, React Router, Tailwind CSS, Axios |
| Backend | Python, FastAPI, Pydantic v2, SQLAlchemy 2 |
| Database | PostgreSQL (Supabase) in production, SQLite locally |
| Auth | JWT access and refresh tokens, bcrypt, Google OAuth 2.0 |
| Hosting | Vercel (frontend and serverless API) |
| Testing | pytest |

## Getting started

### Prerequisites

- Python 3.10 or newer
- Node.js 18 or newer

### Backend

```bash
cd backend
python -m venv venv
source venv/bin/activate          # Windows: venv\Scripts\activate
pip install -r requirements-dev.txt
uvicorn app.main:app --reload --port 8000
```

On first start the API creates a local SQLite database and seeds departments, squads, staff records and campus map data. Interactive API docs are at <http://localhost:8000/docs>.

### Frontend

```bash
cd frontend
npm install
npm run dev
```

Open <http://localhost:5173>. The development server proxies `/api` to the backend.

On Windows, `start_dev.bat` starts both and `stop_all.bat` stops them.

### Sample data

No account has a built-in password. To create one account per role, plus a few sample tickets, run:

```bash
cd backend
python seed_demo.py --sample-tickets --password "choose-a-password"
```

If `--password` is omitted a random one is generated and printed. The script refuses to touch a non-SQLite database unless `--allow-remote` is passed.

## Configuration

Copy `backend/.env.example` to `backend/.env` and `frontend/.env.example` to `frontend/.env`, then adjust as needed. Nothing is required for local development.

| Variable | Purpose |
| :--- | :--- |
| `DATABASE_URL` | PostgreSQL connection string. Defaults to local SQLite. Required in production. |
| `SECRET_KEY` | Signing key for tokens. Required in production. |
| `REFRESH_SECRET_KEY` | Signing key for refresh tokens (optional). |
| `ENVIRONMENT` | `development` or `production`. |
| `CORS_ORIGINS` | Comma-separated list of allowed web origins. |
| `GOOGLE_CLIENT_ID` | Enables Google sign-in and token audience checks. |
| `GROQ_API_KEY`, `GEMINI_API_KEY` | Optional LLM triage. Without them the local classifier is used. |
| `VITE_API_BASE_URL` | Frontend: API base URL (default `/api/v1`). |
| `VITE_GOOGLE_CLIENT_ID` | Frontend: Google OAuth client ID. |

Never commit `.env` files or connection strings.

## Testing

```bash
cd backend
pytest
```

The suite runs against a temporary SQLite database. To check the frontend build:

```bash
cd frontend
npm run build
```

## API overview

All routes are under `/api/v1`.

| Area | Routes |
| :--- | :--- |
| Authentication | `/auth/register`, `/auth/login`, `/auth/google`, `/auth/refresh`, `/auth/me`, `/auth/profile` |
| Tickets | `/tickets`, `/tickets/{code}`, `/tickets/{id}/feedback`, `/tickets/triage-preview` |
| Lifecycle | `/tickets/{id}/status`, `/tickets/{id}/resolve`, `/tickets/{id}/escalate`, `/sla/breaches` |
| Dispatch | `/teams/workloads`, `/tickets/{id}/reassign`, `/tickets/{id}/priority` |
| Administration | `/auth/admins`, `/superadmin/telemetry` |
| Campus | `/campus/buildings`, `/campus/roads` |

## Project structure

```
backend/
  app/
    api/         HTTP routes and auth dependencies
    core/        settings, database engine, security
    models/      SQLAlchemy models
    schemas/     request and response models
    services/    triage, dispatch, SLA, lifecycle, users
    db/          schema setup and seed data
  tests/         automated tests
  seed_demo.py   sample data generator
frontend/
  src/
    pages/       one component per screen
    components/  shared UI
    api/         API clients
    context/     authentication and theme
api/             serverless entry point for root-level deployment
docs/            architecture notes
```

## Deployment

The frontend and the API deploy as separate Vercel projects. `frontend/` and `backend/` each have their own `vercel.json`, and the root `vercel.json` supports deploying the API from the repository root. Set the production variables above in the Vercel project settings and point the rewrite in `frontend/vercel.json` at your API URL.
