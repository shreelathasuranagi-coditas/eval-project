# IncidentIQ — Eval Project

IncidentIQ is a multi-tenant SaaS incident management and response command centre for engineering teams, covering the full workflow of declaring, responding to, communicating about, and documenting production incidents.

This repository captures the end-to-end AI-assisted product development workflow for the project, from requirements through implementation tasks.

## Repository structure

| Path | Contents |
|---|---|
| `requirement.md` | Product requirements (tenancy, roles & permissions, incident lifecycle, timeline & communication, task tracking, postmortems) |
| `specifications/` | Per-feature specifications (`*-spec.md`) and test cases (`*-test-cases.md`) |
| `designs/` | Per-feature design docs, a shared design system, and HTML/CSS/JS screen mockups |
| `plans/` | Per-feature implementation plans |
| `tasks.md` | Consolidated, ordered implementation task list derived from the plans |
| `conversations/` | Transcripts of the AI-assisted sessions that produced each artifact above |
| `BE/` | FastAPI backend (Python, SQLAlchemy, Alembic, PostgreSQL) |
| `FE/` | React + TypeScript frontend (Vite, Tailwind CSS, shadcn/ui) |

## Feature areas

- Authentication
- Tenancy Model
- Roles & Permissions
- Incident Lifecycle
- Incident Timeline & Communication
- Task Tracking
- Postmortem / Documentation

## Workflow

Each feature area was developed phase by phase: requirements → specification → test cases → design → implementation plan → tasks. The commit history of this repository mirrors those phases.

## Project setup

### Prerequisites

- **Python 3.11+**
- **Node.js 18+** and npm
- **PostgreSQL 14+**, running locally (or reachable via `DATABASE_URL`)

### Backend (`BE/`)

1. Create and activate a virtual environment, then install dependencies:

   ```bash
   cd BE
   python -m venv venv
   # Windows: venv\Scripts\activate | macOS/Linux: source venv/bin/activate
   pip install -r requirements.txt
   ```

2. Create a database for the app (name must match `DATABASE_URL` below), e.g.:

   ```sql
   CREATE DATABASE incidentiq;
   ```

3. Copy the environment template and adjust values as needed:

   ```bash
   cp .env.example .env
   ```

   `.env` configures:
   - `DATABASE_URL` — PostgreSQL connection string (e.g. `postgresql+psycopg2://postgres:postgres@localhost:5432/incidentiq`)
   - `SECRET_KEY` — JWT signing secret (generate a long random value for anything beyond local dev)
   - `JWT_ALGORITHM`, `ACCESS_TOKEN_EXPIRE_MINUTES`
   - `CORS_ORIGINS` — comma-separated origins allowed to call the API (defaults to the frontend dev server)

4. Run database migrations:

   ```bash
   alembic upgrade head
   ```

5. Start the API server:

   ```bash
   uvicorn app.main:app --reload
   ```

   The API serves at `http://localhost:8000`; verify with `GET /api/health`.

> **Note on very new Python versions:** some pinned dependency versions in `requirements.txt` may not yet have prebuilt wheels on a brand-new Python release (observed with Python 3.15, where `psycopg2-binary`, `pydantic`/`pydantic-settings`, and `sqlalchemy` needed newer pins than originally specified, and `bcrypt` needed pinning to `4.0.1` for compatibility with `passlib`'s bcrypt backend, which breaks on `bcrypt>=4.1`). If `pip install` fails to build a package from source, try installing the latest version of that package instead and update the pin.

### Frontend (`FE/`)

1. Install dependencies:

   ```bash
   cd FE
   npm install
   ```

2. Copy the environment template:

   ```bash
   cp .env.example .env
   ```

   `.env` configures `VITE_API_BASE_URL`, pointing at the backend (defaults to `http://localhost:8000`).

3. Start the dev server:

   ```bash
   npm run dev
   ```

   The app serves at `http://localhost:5173`.

Other useful scripts: `npm run build` (type-check + production build), `npm run lint`, `npm run preview`.

### Using the app

With both servers running, open `http://localhost:5173`, sign up for an account, create an organization, and walk through the incident workflow: declare an incident → assign a commander/responders → post timeline updates → track tasks → resolve the incident → review the auto-generated postmortem. The public status page is available at `http://localhost:5173/status/:orgSlug` without authentication.
