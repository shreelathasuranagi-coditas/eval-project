import logging

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.core.config import settings
from app.routers import auth, memberships, organizations

# NOTE: default uvicorn/FastAPI access logs only log method/path/status, never
# request bodies — keep it that way so password/password_hash never reach
# logs. Do not add request-body logging middleware without redacting
# `password`/`password_hash` fields first.
logging.basicConfig(level=logging.INFO)

app = FastAPI(title="IncidentIQ API", version="0.1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Auth module routes. No social-login or SSO/SAML routers exist or are
# imported anywhere in this app — absence is itself the implementation.
app.include_router(auth.router)

# Tenancy Model module routes (organizations + memberships).
app.include_router(organizations.router)

# Roles & Permissions module routes (invite/remove/change-role member management).
app.include_router(memberships.router)


@app.get("/api/health", tags=["health"])
def health() -> dict:
    return {"status": "ok"}
