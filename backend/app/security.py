import hashlib
import secrets
from datetime import datetime, timedelta, timezone
from typing import Annotated

from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError, VerifyMismatchError
from fastapi import Depends, Header
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.database import get_session
from app.errors import ProblemException
from app.models import Admin, AdminSession, Sensor

password_hasher = PasswordHasher()
SESSION_TTL = timedelta(hours=24)
SESSION_TTL_SECONDS = int(SESSION_TTL.total_seconds())


def sha256_text(value: str) -> str:
    return hashlib.sha256(value.encode("utf-8")).hexdigest()


def new_admin_token() -> str:
    return secrets.token_urlsafe(32)


def new_api_key() -> str:
    return f"zai_{secrets.token_urlsafe(32)}"


def verify_password(password_hash: str, password: str) -> bool:
    try:
        return password_hasher.verify(password_hash, password)
    except (VerifyMismatchError, VerificationError, InvalidHashError):
        return False


def _unauthorized(detail: str) -> ProblemException:
    return ProblemException(
        401,
        detail,
        headers={"WWW-Authenticate": "Bearer"},
    )


def _bearer_token(authorization: str | None) -> str:
    if not authorization or not authorization.lower().startswith("bearer "):
        raise _unauthorized("Brak lub niepoprawny token uwierzytelniający.")
    token = authorization.split(" ", 1)[1].strip()
    if not token:
        raise _unauthorized("Brak lub niepoprawny token uwierzytelniający.")
    return token


async def require_admin(
    authorization: Annotated[str | None, Header()] = None,
    session: AsyncSession = Depends(get_session),
) -> Admin:
    token = _bearer_token(authorization)
    now = datetime.now(timezone.utc)
    admin_session = await session.scalar(
        select(AdminSession)
        .where(AdminSession.token_hash == sha256_text(token), AdminSession.expires_at > now)
        .options(selectinload(AdminSession.admin))
    )
    if admin_session is None:
        raise _unauthorized("Token jest nieprawidłowy lub wygasł.")
    return admin_session.admin


async def require_sensor(
    x_api_key: Annotated[str | None, Header(alias="X-API-Key")] = None,
    session: AsyncSession = Depends(get_session),
) -> Sensor:
    if not x_api_key or not x_api_key.strip():
        raise ProblemException(401, "Klucz API czujnika jest nieprawidłowy lub czujnik został wyrejestrowany.")
    sensor = await session.scalar(
        select(Sensor)
        .where(Sensor.api_key_hash == sha256_text(x_api_key.strip()))
        .options(selectinload(Sensor.series))
    )
    if sensor is None:
        raise ProblemException(401, "Klucz API czujnika jest nieprawidłowy lub czujnik został wyrejestrowany.")
    return sensor
