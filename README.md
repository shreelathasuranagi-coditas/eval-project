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
