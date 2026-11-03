# Smart Complaint Handler (`SmartComplaintHandler`)

> Production-grade, closed-loop campus facility grievance automation platform featuring AI-assisted natural language triage, CSPRNG collision-resistant tracking, dynamic SLA countdown matrices, workload-balanced squad dispatch, an interactive 3D Campus Digital Twin, and granular Role-Based Access Control (RBAC) for the International Institute of Information Technology, Naya Raipur (IIIT-NR).

---

[![Production Status](https://img.shields.io/badge/Production-Live%20on%20Vercel-success.svg)](https://smart-complaint-handler-forntend-theta.vercel.app)
[![Python Version](https://img.shields.io/badge/Python-3.10%2B-blue.svg)](https://www.python.org/)
[![FastAPI Framework](https://img.shields.io/badge/FastAPI-0.109%2B-009688.svg)](https://fastapi.tiangolo.com/)
[![Database](https://img.shields.io/badge/Database-Supabase%20PostgreSQL%2015%2B-3ECF8E.svg)](https://supabase.com/)
[![Connection Pooling](https://img.shields.io/badge/Pooler-Supavisor%20Port%206543-orange.svg)](https://supabase.com/)
[![React Version](https://img.shields.io/badge/Frontend-React%2018.2%20%7C%20Vite%205.1-61DAFB.svg)](https://react.dev/)
[![Design System](https://img.shields.io/badge/Design%20System-Obsidian%20Dark%20Glass-090D14.svg)](https://tailwindcss.com/)
[![Authentication](https://img.shields.io/badge/Security-JWT%20HS256%20%2B%20Bcrypt-red.svg)](https://pyjwt.readthedocs.io/)
[![Google SSO](https://img.shields.io/badge/Google%20Workspace-OIDC%20%40iiitnr.edu.in-4285F4.svg)](https://developers.google.com/identity)

---

## Live Deployments & Endpoints

| Resource | Environment | URL | Description |
| :--- | :--- | :--- | :--- |
| **Web Application** | Production | [smart-complaint-handler-forntend-theta.vercel.app](https://smart-complaint-handler-forntend-theta.vercel.app) | Single-page application hosted on Vercel Global Edge CDN |
| **Backend REST API** | Production | [smart-complaint-handler-backend.vercel.app](https://smart-complaint-handler-backend.vercel.app) | FastAPI ASGI serverless runtime hosted on Vercel (`bom1` region) |
| **Interactive API Docs** | Production | [smart-complaint-handler-backend.vercel.app/docs](https://smart-complaint-handler-backend.vercel.app/docs) | Swagger UI with OpenAPI 3.0 schema and live request sandbox |
| **Health & DB Probe** | Production | [smart-complaint-handler-backend.vercel.app/health](https://smart-complaint-handler-backend.vercel.app/health) | Live latency, uptime verification, and Supabase PostgreSQL ping |

---

## Table of Contents

- [Executive Summary](#executive-summary)
- [System Architecture & Cloud Topology](#system-architecture--cloud-topology)
- [Core Platform Capabilities](#core-platform-capabilities)
  - [1. Closed-Loop Lifecycle State Machine](#1-closed-loop-lifecycle-state-machine)
  - [2. AI Natural Language Triage & Hazard Scoring](#2-ai-natural-language-triage--hazard-scoring)
  - [3. Workload-Balanced Squad Dispatching](#3-workload-balanced-squad-dispatching)
  - [4. Dynamic SLA Countdown Timers & Breach Engine](#4-dynamic-sla-countdown-timers--breach-engine)
  - [5. 3D Campus Digital Twin & Facility GIS Locator](#5-3d-campus-digital-twin--facility-gis-locator)
  - [6. Institutional RBAC & Multi-Role Command Portals](#6-institutional-rbac--multi-role-command-portals)
  - [7. Immutable Audit Trail & Closure Proof Documentation](#7-immutable-audit-trail--closure-proof-documentation)
- [Application Routes & Role Clearances](#application-routes--role-clearances)
- [Default Demonstration Credentials](#default-demonstration-credentials)
- [Local Installation & Development Setup](#local-installation--development-setup)
- [Environment Configuration](#environment-configuration)
- [API Reference](#api-reference)
- [Testing & Quality Verification](#testing--quality-verification)
- [Engineering Documentation Suite](#engineering-documentation-suite)

---

## Executive Summary

Traditional institutional facility management across university campuses relies on informal communication channels: chaotic WhatsApp groups, untracked emails, and physical paper slips. This produces lost complaints, zero SLA accountability, unmonitored life-safety hazards, and unbalanced staff workloads.

**SmartComplaintHandler** is an enterprise-grade facility operations and complaint automation platform engineered specifically for **IIIT Naya Raipur**. It replaces fragmented workflows with a deterministic, auditable software pipeline:

1. **Deterministic Intake**: Students log grievances with precise building, floor, wing, and room anchors across 17 campus facilities.
2. **AI Classification**: Natural language tokenization categorizes the problem into the correct trade domain (Electrical, Plumbing, IT, Sanitation, Carpentry, Civil) and stamps an authoritative urgency rating (`CRITICAL`, `HIGH`, `MEDIUM`, `LOW`).
3. **Automated Least-Loaded Dispatch**: Allocates jobs to the maintenance squad with the lowest active backlog.
4. **SLA Countdown Engine**: Binds time-to-resolve countdown timers (2h, 8h, 24h, 72h) with color-shifting visual indicators and supervisory breach alerts.
5. **Audited Field Resolution**: Field technicians document replaced spare parts and repair verification before tickets can be closed.
6. **Student Verification Loop**: Authenticated residents submit 1-to-5 star quality reviews and feedback upon resolution.

---

## System Architecture & Cloud Topology

The system operates across a decoupled, serverless edge architecture deployed in the **AWS Mumbai (`ap-south-1` / `bom1`)** geographic zone to achieve sub-100ms response times across India.

```mermaid
flowchart TD
    subgraph ClientDevices["1. Client Layer (Multi-Device Presentation)"]
        Resident["Student Resident Portal<br/><code>/student</code> & <code>/submit</code>"]
        Technician["Field Technician Terminal<br/><code>/technician</code>"]
        Operator["Operations Command Desk<br/><code>/operations</code> & <code>/squads</code>"]
        Executive["Directorate Command Center<br/><code>/superadmin</code> & <code>/map</code>"]
    end

    subgraph EdgeCDN["2. Presentation Hosting (Vercel Global Edge Network)"]
        SPA["Vite React 18 SPA Bundle<br/>Obsidian Dark Glass Design System<br/>Edge Compression & Asset Caching"]
        RouteGuards["Client-Side RBAC Guards<br/>(React Router v6)"]
    end

    subgraph ServerlessBackend["3. Application Tier (Vercel Serverless Functions)"]
        FastAPIApp["FastAPI ASGI App (<code>@vercel/python</code>)<br/>Region: bom1 (Mumbai)<br/>Route: /api/v1/*"]
        AuthSecurity["JWT HS256 Token Rotation<br/>Bcrypt Hashing & OIDC Verification"]
        AITriage["NLP Category Classifier &<br/>Hazard Scoring Automaton"]
        SLAMonitor["SLA Deadline Calculator &<br/>Breach Detection Service"]
    end

    subgraph CloudData["4. Persistence Tier (Supabase Cloud PostgreSQL)"]
        Pooler["Supavisor Transaction Connection Pooler<br/>Port: 6543 (SSL Required)"]
        PostgresTables["Relational PostgreSQL 15+ Schema<br/><code>users</code>, <code>tickets</code>, <code>maintenance_teams</code>, <code>departments</code><br/>Immutable Audit Records & Closure Proofs"]
    end

    Resident -->|HTTPS| SPA
    Technician -->|HTTPS| SPA
    Operator -->|HTTPS| SPA
    Executive -->|HTTPS| SPA

    SPA --> RouteGuards
    RouteGuards -->|REST API Calls (Axios with Bearer Token)| FastAPIApp

    FastAPIApp --> AuthSecurity
    FastAPIApp --> AITriage
    FastAPIApp --> SLAMonitor

    FastAPIApp -->|SQLAlchemy 2.0 ORM Queries| Pooler
    Pooler --> PostgresTables
```

---

## Core Platform Capabilities

### 1. Closed-Loop Lifecycle State Machine
Tickets navigate an enforced finite-state machine. Arbitrary status modifications are rejected at the database and API levels:

```
[SUBMITTED] ──(AI Triage / Dispatch)──> [ASSIGNED]
     │                                      │
     │                               (Technician Dispatched)
     │                                      ▼
     └───────────────────────────────> [IN_PROGRESS]
                                            │
                    ┌───────────────────────┴───────────────────────┐
                    ▼                                               ▼
               [ON_HOLD]                                       [ESCALATED]
         (Awaiting Spare Parts)                           (Supervisory Review)
                    │                                               │
                    └───────────────────────┬───────────────────────┘
                                            ▼
                                     [IN_PROGRESS]
                                            │
                                  (Verified Resolution)
                                            ▼
                                       [RESOLVED]
                                            │
                                  (Student Satisfaction)
                                            ▼
                                        [CLOSED]
```

* **`SUBMITTED`**: Ticket created with unique CSPRNG tracking code (`TICK-XXXX`).
* **`ASSIGNED`**: Routed to responsible campus squad; counted in technician active queue.
* **`IN_PROGRESS`**: Technician arrived on-site; diagnostic triage commenced.
* **`ON_HOLD`**: Paused with justification (e.g., awaiting specialized inventory from central store); protects technician metrics.
* **`ESCALATED`**: Flagged for supervisory intervention (e.g., cross-trade dependency, high-voltage risk).
* **`RESOLVED`**: Technical repair completed; mandatory closure notes and replaced spare parts recorded.
* **`CLOSED`**: Confirmed by student satisfaction rating (1-5 stars).

---

### 2. AI Natural Language Triage & Hazard Scoring
Incoming grievance descriptions are evaluated in real time:
* **Trade Domain Classification**: Maps natural language problem narratives to the appropriate maintenance department:
  * Electrical: Lighting, air conditioners, circuit breakers, power surges, phase loss.
  * Plumbing: Water leaks, pipe bursts, cooler breakdowns, low pressure, drainage clogs.
  * Sanitation: Restroom hygiene, trash accumulation, pest control, chemical spills.
  * Carpentry: Door handles, broken hinges, shattered window panes, damaged furniture.
  * IT Support: Ethernet sockets, Wi-Fi access points, optical fiber cuts, lab terminals.
  * General Administration: Structural damage, signage, elevator maintenance.
* **Life-Safety Hazard Detection**: Scans for high-consequence keywords (`"fire"`, `"sparking"`, `"gas leak"`, `"flooding near panel"`, `"electrocution"`) to immediately promote urgency to `CRITICAL`.
* **Semantic Deduplication**: Evaluates existing open tickets within the same building and floor to prevent redundant work orders during campus-wide incidents.

---

### 3. Workload-Balanced Squad Dispatching
The system dynamically allocates tasks across **8 specialized campus squads**:

| Squad ID | Squad Name | Department | Primary Jurisdiction |
| :---: | :--- | :--- | :--- |
| `1` | Substation High-Voltage Team | Electrical | Transformers, 11kV lines, central substation, academic power grids |
| `6` | Hostel Electrical Squad 1 | Electrical | Student hostels, room wiring, switchgear, air conditioners |
| `2` | Water Supply Emergency Team | Plumbing | Borewells, water treatment plants, main supply lines, campus labs |
| `7` | Hostel Plumbing Squad 2 | Plumbing | Hostel washrooms, water coolers, overhead tanks, drainage |
| `3` | Sanitation Rapid Response | Sanitation | Academic blocks, dining halls, public areas, waste segregation |
| `4` | Structural Fixtures Crew | Carpentry | Doors, windows, auditorium furniture, laboratory fittings |
| `5` | Network & Wi-Fi Squad | IT Support | Enterprise access points, server rooms, smart classrooms, hostel Wi-Fi |
| `8` | General Facilities & Civil Squad | General Administration | Campus civil maintenance, roads, sports complex, guest house |

Incoming tickets are dispatched using a **least-loaded algorithm** ($\min(\text{active\_work\_orders})$) filtered by trade qualification, preventing squad burnout and dispatch bottlenecks.

---

### 4. Dynamic SLA Countdown Timers & Breach Engine
Every ticket is bound to a strict institutional Service Level Agreement (SLA):

| Urgency Tier | SLA Duration | Criteria | UI Indicator |
| :---: | :---: | :--- | :--- |
| **CRITICAL** | **2 Hours** | Active safety hazard, total electrical blackout, severe water main burst | Flashing Red Badge |
| **HIGH** | **8 Hours** | Classroom or lab disruption, single-room circuit failure, cooler leak | Amber Badge |
| **MEDIUM** | **24 Hours** | Routine residential maintenance, door latch repair, faucet drip | Blue Badge |
| **LOW** | **72 Hours** | Cosmetic defects, minor furniture adjustments, non-blocking requests | Slate Badge |

* **Live Countdown Timers**: Renders remaining hours, minutes, and seconds dynamically in the browser.
* **Color Shifting**: Green ($>50\%$ remaining) $\to$ Amber ($<25\%$ remaining) $\to$ Red (Breached).
* **Automated Breach Auditing**: When `now() > sla_deadline` without a `RESOLVED` status, tickets are flagged as `OVERDUE` and highlighted on the Directorate executive radar.

---

### 5. 3D Campus Digital Twin & Facility GIS Locator
Built with a dark obsidian architectural GIS aesthetic (`#090d14` viewport):
* **17 Interactive Campus Structures**: Georeferenced coordinates for Academic Block, Ramanujan Hostel (Boys Hostel 1), Bhabha Hostel (Boys Hostel 2), Bose Hostel, Dining Hall, Sports Complex, Substation, Central Library, Shopping Complex, Amphitheater, and Laboratories.
* **Sub-Location Room Inspector**: Allows users to select floors, wings, and room numbers directly on the digital twin canvas.
* **Direct Fault Pinning**: Selecting any building node opens the grievance intake form pre-filled with the exact facility metadata.
* **Campus Status Radar**: Executive overlay displaying active incident density across buildings.

---

### 6. Institutional RBAC & Multi-Role Command Portals
Access control is enforced at both client route guards and backend API endpoints:

1. **Student Resident Portal (`/student`)**:
   - Submits grievances with mandatory residence binding (`Hostel Name` + `Room Number`).
   - Views personal submitted grievance history and live status progression.
   - Interactive 5-star service satisfaction rating and review gateway upon resolution.
2. **Field Technician Workstation (`/technician`)**:
   - Filtered exclusively to the technician's assigned squad.
   - Multi-squad switcher for cross-trade supervisors.
   - One-click actions: **Start Work** (`IN_PROGRESS`), **Hold for Parts** (`ON_HOLD`), **Resume Work**, **Escalate to Directorate** (`ESCALATED`), and **Verify Closure** (`RESOLVED`).
3. **Facility Operations Desk (`/operations`)**:
   - Workload balancer viewing live ticket queues across all 8 squads.
   - Squad reassignment dialog with mandatory justification logs.
   - Real-time SLA breach monitoring table.
4. **Directorate Executive Command Center (`/superadmin`)**:
   - High-level KPIs: Campus Resolution Rate, Active Emergencies, Open Incidents, Squads Online.
   - 7-Day daily intake volume and 24-hour surge distribution telemetry.
   - Administrative Urgency & SLA Override dialog.
   - Staff Directory & RBAC Manager (`/superadmin/staff`) with live squad reassignment and cryptographic password resetting.

---

### 7. Immutable Audit Trail & Closure Proof Documentation
All ticket actions are appended to an immutable, human-readable timeline displayed across `/track`, `/student`, `/technician`, and `/superadmin`:

```text
[TRANSITION: 2026-10-30T10:00:00Z | SUBMITTED -> ASSIGNED | Actor: AI Triage Engine | Notes: Classified as Electrical issue. Assigned to Hostel Electrical Squad 1.]
[PRIORITY_OVERRIDE: 2026-10-30T10:15:00Z | Actor: SuperAdmin | MEDIUM -> HIGH | Reason: Burning smell reported - safety hazard.]
[TRANSITION: 2026-10-30T10:30:00Z | ASSIGNED -> IN_PROGRESS | Actor: Ramesh Kumar | Notes: Technician arrived on-site. Started electrical inspection.]
[CLOSURE REPORT: 2026-10-30T12:00:00Z | Technician: Ramesh Kumar | SLA Met: True]
Work Summary: Replaced burnt 32A MCB breaker and faulty capacitor. Tested AC cooling under load.
Parts Replaced: 32A MCB, 45uF Capacitor
[STUDENT FEEDBACK: 2026-10-30T12:30:00Z | Student: Nikhil Gavel | Rating: 5 | Comments: Fast repair! AC is cooling well now and the breaker stopped tripping.]
```

Each block parses automatically into specialized visual cards featuring custom icons, trade badges, timestamps, and technician signatures.

---

## Application Routes & Role Clearances

| Path | Access Level | Description |
| :--- | :--- | :--- |
| `/login` | Public | Institutional authentication, Google Workspace OIDC SSO, and password reset |
| `/register` | Public | Account creation for institutional `@iiitnr.edu.in` holders |
| `/residence-info` | Student | Mandatory hostel house and room number onboarding for resident students |
| `/` | Authenticated | Dynamic role router (directs user to their role-specific dashboard) |
| `/student` | Student, Admin, SuperAdmin | Resident grievance roster, recent tickets, and feedback submission |
| `/submit` | Student, Admin, SuperAdmin | AI-powered complaint intake form with campus structure selector |
| `/track` | Public | Universal tracking desk with live SLA countdown clock and audit log |
| `/technician` | Technician Only | Field technician terminal with multi-squad switcher and closure proof tools |
| `/operations` | Admin, SuperAdmin | Operations desk, maintenance squad workload balancer, and breach monitor |
| `/squads` | Admin, SuperAdmin | Dedicated squad capacity overview and ticket transfer dialog |
| `/superadmin` | SuperAdmin Only | Directorate command center with macro KPI telemetry and urgency overrides |
| `/superadmin/staff` | SuperAdmin Only | Staff & user RBAC directory, squad assignments, and password administration |
| `/map` | Authenticated | 3D Campus Digital Twin GIS locator with building defect overlays |

---

## Default Demonstration Credentials

For evaluation and demonstration, the database is pre-seeded with verified test accounts across all 4 operational tiers:

| Persona | Email | Password | Role | Assigned Workspace |
| :--- | :--- | :--- | :--- | :--- |
| **Directorate (SuperAdmin)** | `superadmin@iiitnr.edu.in` | `REDACTED_PASSWORD` | `SUPER_ADMIN` | `/superadmin` & `/superadmin/staff` |
| **Facility Operations Admin** | `admin@iiitnr.edu.in` | `REDACTED_PASSWORD` | `ADMIN` | `/operations` & `/squads` |
| **Electrical Technician** | `tech@iiitnr.edu.in` | `REDACTED_PASSWORD` | `TECHNICIAN` | `/technician` (Hostel Electrical Squad 1) |
| **Plumbing Technician** | `plumber@iiitnr.edu.in` | `password` | `TECHNICIAN` | `/technician` (Hostel Plumbing Squad 2) |
| **Active Resident Student** | `student26100@iiitnr.edu.in` | *(Password login)* | `STUDENT` | `/student` (Raman House, Room 331) |
| **New Student (Onboarding)** | `teststudent26100@iiitnr.edu.in`| *(Password login)* | `STUDENT` | `/residence-info` (Triggers onboarding) |

### Golden Demo Ticket (`TICK-DEMO`)
A complete lifecycle ticket has been pre-staged in the database to showcase all features:
- **Code**: `TICK-DEMO`
- **Searchable at**: `/track?code=TICK-DEMO`
- **Features Demonstrated**: AI triage dispatch, SuperAdmin urgency override, technician arrival, closure report with replaced spare parts (`32A MCB`, `45uF Capacitor`), on-time SLA verification, and a 5-star student review.

---

## Local Installation & Development Setup

### System Prerequisites
- **Python**: Version `3.10` or higher
- **Node.js**: Version `18.0` or higher (with `npm`)
- **Git**: Version `2.30` or higher

### Step 1: Clone Repository
```bash
git clone https://github.com/Headhunte-121/SmartComplaintHandler.git
cd SmartComplaintHandler
```

### Step 2: Automated Launch (Windows)
Run the automated batch script to install dependencies, run migrations, and launch both servers simultaneously:
```cmd
run_all.bat
```
To terminate all background processes cleanly:
```cmd
stop_all.bat
```

### Step 3: Manual Execution (Cross-Platform)

#### Terminal 1 — Backend API (FastAPI)
```bash
cd backend
python -m venv venv

# Windows (PowerShell):
.\venv\Scripts\Activate.ps1
# macOS / Linux:
source venv/bin/activate

pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

#### Terminal 2 — Frontend UI (Vite + React)
```bash
cd frontend
npm install
npm run dev
```

### Step 4: Verify Local Services
- Frontend Client: [http://localhost:5173](http://localhost:5173)
- API Swagger UI: [http://localhost:8000/docs](http://localhost:8000/docs)
- Health Probe: [http://localhost:8000/health](http://localhost:8000/health)

---

## Environment Configuration

Create `.env` files in both the `backend/` and `frontend/` directories:

### Backend (`backend/.env`)
```ini
PROJECT_NAME="Smart Complaint Handler"
API_V1_STR="/api/v1"
ENVIRONMENT="production"
DEBUG=False

# Live Supabase Cloud PostgreSQL with Supavisor Connection Pooler
DATABASE_URL="postgresql://postgres.your-project-ref:REDACTED_DB_PASSWORD@aws-0-ap-south-1.pooler.supabase.com:6543/postgres?sslmode=require"

# JWT Cryptographic Signature Secret
JWT_SECRET_KEY="REDACTED_SECRET_KEY"
JWT_ALGORITHM="HS256"
ACCESS_TOKEN_EXPIRE_MINUTES=1440

# Groq Cloud AI Integration (Fallback to native heuristic classifier if omitted)
GROQ_API_KEY="your-groq-api-key"
DEFAULT_AI_PROVIDER="groq"
GROQ_MODEL="allam-2-7b"
```

### Frontend (`frontend/.env`)
```ini
# Production API endpoint (or blank to use relative proxy /api/v1)
VITE_API_BASE_URL="https://smart-complaint-handler-backend.vercel.app"

# Institutional Google Workspace OAuth 2.0 Client ID
VITE_GOOGLE_CLIENT_ID="your-client-id.apps.googleusercontent.com"
```

---

## API Reference

The backend provides complete OpenAPI 3.0 documentation at `/docs`. Primary endpoints include:

### Authentication & Profiles (`/api/v1/auth`)
- `POST /auth/login` — Authenticate with email/password; returns JWT access and refresh tokens.
- `POST /auth/register` — Create a new `@iiitnr.edu.in` student account.
- `POST /auth/google` — Exchange Google Workspace OIDC token for campus JWT session.
- `POST /auth/refresh` — Rotate expired access token using valid refresh token.
- `GET /auth/me` — Retrieve active user profile, assigned role, and residence details.
- `PATCH /auth/profile` — Update hostel name, room number, or phone.
- `POST /auth/change-password` — Update user password with bcrypt hashing.

### Complaint Tickets (`/api/v1/tickets`)
- `POST /tickets/` — File a new grievance with AI categorization and SLA binding.
- `GET /tickets/` — List tickets with filtering by status, priority, department, or squad (IDOR-protected).
- `GET /tickets/{tracking_code}` — Public tracking query by code (e.g., `TICK-LILW`).
- `PATCH /tickets/{ticket_id}/status` — Advance ticket lifecycle status with mandatory audit notes.
- `POST /tickets/{ticket_id}/override-priority` — Supervisory priority override with SLA recalculation.
- `POST /tickets/{ticket_id}/reassign` — Reassign ticket to another squad with audit logging.
- `POST /tickets/{ticket_id}/feedback` — Submit student 1-5 star rating and review.

### Operations & Squads (`/api/v1/teams`)
- `GET /teams/` — List all campus maintenance squads and assigned trades.
- `GET /teams/workloads` — Retrieve real-time active ticket counts and technician capacity per squad.

### Administrative Oversight (`/api/v1/admins`)
- `GET /admins/staff-directory` — Retrieve all registered personnel with role badges and squad IDs.
- `PATCH /admins/{user_id}/squad` — Assign or transfer a technician to a maintenance squad.
- `POST /admins/set-password` — Administrative password update for any user.

---

## Testing & Quality Verification

Run automated test suites to verify system integrity before deploying:

```bash
# 1. Backend Closed-Loop Integration Test (Intake -> Routing -> Triage -> Dispatch -> SLA -> Resolution)
cd backend
.\venv\Scripts\activate
pytest tests/test_closed_loop.py -v

# 2. Frontend Production Rollup Build Verification
cd ../frontend
npm run build
```

---

## Engineering Documentation Suite

Comprehensive technical manuals and architectural blueprints are maintained under the `docs/` directory:

- [**Live 5-Person Walkthrough Guide**](docs/WALKTHROUGH_GUIDE.md) — Screen-by-screen presentation script and feature checklist.
- [**Technology Stack & Deployment Architecture**](docs/TECH_STACK_AND_DEPLOYMENT.md) — Comprehensive technical reference covering libraries, cloud services, and Vercel/Supabase configurations.
- [**Product Design Report (PDR)**](docs/PRODUCT_DESIGN_REPORT_PDR.md) — Formal engineering report with requirements, persona definitions, NFRs, and ER diagrams.
- [**Master Developer Guide Curriculum**](docs/developer_guide/README.md) — 34-manual textbook covering Python, FastAPI, React 18, SQL, automata theory, and web security.
- [**Repository File Architecture**](docs/FILE_ARCHITECTURE_GUIDE.md) — Complete file inventory across backend, frontend, and database models.

---

## Institutional License & Ownership

Developed for the **International Institute of Information Technology, Naya Raipur (IIIT-NR)**.  
Licensed under the **MIT License**. All rights reserved.
