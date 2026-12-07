from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

ROOT_DIR = Path(__file__).resolve().parents[2]
ENV_FILE = ROOT_DIR / ".env"


class Settings(BaseSettings):
    database_url: str = (
        "postgresql+asyncpg://iot_user:local_dev_password_123@localhost:5432/iot_series"
    )
    admin_username: str = "admin"
    admin_password: str = "ZmienToHasloAdmina123"

    model_config = SettingsConfigDict(
        env_file=str(ENV_FILE) if ENV_FILE.exists() else None,
        env_file_encoding="utf-8",
        extra="ignore",
    )


settings = Settings()
