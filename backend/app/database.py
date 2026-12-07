from pathlib import Path

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from app.config import settings
from app.models import Admin

engine = create_async_engine(settings.database_url, pool_pre_ping=True)
SessionLocal = async_sessionmaker(engine, expire_on_commit=False, class_=AsyncSession)

MIGRATION_PATH = Path(__file__).resolve().parent.parent / "migrations" / "001_init.sql"


def split_sql(script: str) -> list[str]:
    lines: list[str] = []
    for line in script.splitlines():
        comment = line.find("--")
        if comment >= 0:
            line = line[:comment]
        lines.append(line)
    statements = [part.strip() for part in "\n".join(lines).split(";")]
    return [statement for statement in statements if statement]


async def run_migrations() -> None:
    statements = split_sql(MIGRATION_PATH.read_text(encoding="utf-8"))
    async with engine.connect() as conn:
        raw = await conn.get_raw_connection()
        driver = raw.driver_connection
        for statement in statements:
            await driver.execute(statement)
        await conn.commit()


async def seed_admin() -> None:
    from app.security import password_hasher

    async with SessionLocal() as session:
        existing = await session.scalar(select(Admin).where(Admin.username == settings.admin_username))
        if existing is None:
            session.add(
                Admin(
                    username=settings.admin_username,
                    password_hash=password_hasher.hash(settings.admin_password),
                )
            )
            await session.commit()


async def get_session():
    async with SessionLocal() as session:
        yield session
