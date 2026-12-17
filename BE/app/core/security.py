"""Password hashing and JWT issuance/validation.

This module is the foundational auth primitive that every other module
(Tenancy, Roles & Permissions, Incident Lifecycle, ...) builds on via the
`get_current_user` FastAPI dependency.
"""
from datetime import datetime, timedelta, timezone
from typing import Optional
from uuid import UUID

from fastapi import Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer
from jose import JWTError, jwt
from passlib.context import CryptContext
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import get_db
from app.models.user import User

pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")

# tokenUrl points at the login endpoint purely for OpenAPI docs' "Authorize"
# button; the actual token is a bearer JWT read from the Authorization header.
oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/api/auth/login", auto_error=False)

# Uniform 401 for ANY auth failure (missing/malformed/tampered/expired JWT,
# or a JWT whose subject no longer exists) — never a different message/status
# per failure mode, so clients can't distinguish them server-side.
CREDENTIALS_EXCEPTION = HTTPException(
    status_code=status.HTTP_401_UNAUTHORIZED,
    detail="Could not validate credentials",
    headers={"WWW-Authenticate": "Bearer"},
)


def hash_password(password: str) -> str:
    return pwd_context.hash(password)


def verify_password(plain_password: str, password_hash: str) -> bool:
    return pwd_context.verify(plain_password, password_hash)


def create_access_token(user_id: UUID, expires_minutes: Optional[int] = None) -> str:
    expire = datetime.now(timezone.utc) + timedelta(
        minutes=expires_minutes if expires_minutes is not None else settings.access_token_expire_minutes
    )
    payload = {"sub": str(user_id), "exp": expire}
    return jwt.encode(payload, settings.secret_key, algorithm=settings.jwt_algorithm)


def decode_access_token(token: str) -> dict:
    """Raises JWTError (incl. ExpiredSignatureError) on any invalid/expired/tampered token."""
    return jwt.decode(token, settings.secret_key, algorithms=[settings.jwt_algorithm])


def get_current_user(
    token: Optional[str] = Depends(oauth2_scheme),
    db: Session = Depends(get_db),
) -> User:
    """FastAPI dependency: resolves the authenticated user from a bearer JWT.

    Raises a uniform 401 for: no token, malformed token, tampered signature,
    expired token, or a token whose `sub` no longer matches a user — this is
    the single source of truth other modules' `get_active_membership`
    (Tenancy Model) and role dependencies (Roles & Permissions) build on.
    """
    if token is None:
        raise CREDENTIALS_EXCEPTION
    try:
        payload = decode_access_token(token)
        user_id = payload.get("sub")
        if user_id is None:
            raise CREDENTIALS_EXCEPTION
    except JWTError:
        raise CREDENTIALS_EXCEPTION

    user = db.get(User, user_id)
    if user is None:
        raise CREDENTIALS_EXCEPTION
    return user
