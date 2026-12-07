from datetime import datetime, timezone
from typing import Annotated

from fastapi import APIRouter, Depends, Header, Response
from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_session
from app.errors import ProblemException
from app.models import Admin, AdminSession
from app.schemas import LoginRequest, LoginResponse, PasswordChange
from app.security import (
    SESSION_TTL,
    SESSION_TTL_SECONDS,
    new_admin_token,
    password_hasher,
    require_admin,
    sha256_text,
    verify_password,
)

router = APIRouter(prefix="/api/auth")


@router.post("/login", response_model=LoginResponse)
async def login(body: LoginRequest, session: AsyncSession = Depends(get_session)) -> LoginResponse:
    admin = await session.scalar(select(Admin).where(Admin.username == body.username))
    if admin is None or not verify_password(admin.password_hash, body.password):
        raise ProblemException(
            401,
            "Nieprawidłowa nazwa użytkownika lub hasło.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    raw_token = new_admin_token()
    session.add(
        AdminSession(
            admin_id=admin.id,
            token_hash=sha256_text(raw_token),
            expires_at=datetime.now(timezone.utc) + SESSION_TTL,
        )
    )
    await session.commit()
    return LoginResponse(access_token=raw_token, token_type="Bearer", expires_in=SESSION_TTL_SECONDS)


@router.post("/logout", status_code=204)
async def logout(
    authorization: Annotated[str | None, Header()] = None,
    _: Admin = Depends(require_admin),
    session: AsyncSession = Depends(get_session),
) -> Response:
    token = ""
    if authorization and " " in authorization:
        token = authorization.split(" ", 1)[1].strip()
    await session.execute(delete(AdminSession).where(AdminSession.token_hash == sha256_text(token)))
    await session.commit()
    return Response(status_code=204)


@router.put("/password", status_code=204)
async def change_password(
    body: PasswordChange,
    admin: Admin = Depends(require_admin),
    session: AsyncSession = Depends(get_session),
) -> Response:
    if not verify_password(admin.password_hash, body.current_password):
        raise ProblemException(403, "Podane bieżące hasło jest niepoprawne.")
    admin.password_hash = password_hasher.hash(body.new_password)
    await session.commit()
    return Response(status_code=204)
