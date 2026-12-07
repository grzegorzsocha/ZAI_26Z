import math
from datetime import datetime, timezone
from typing import Annotated, Literal

from pydantic import (
    AfterValidator,
    BaseModel,
    ConfigDict,
    Field,
    StrictFloat,
    StrictInt,
    field_serializer,
    field_validator,
    model_validator,
)
from pydantic.alias_generators import to_camel


def _check_finite(value: float | int) -> float:
    if isinstance(value, bool) or not math.isfinite(float(value)):
        raise ValueError("Wartość musi być skończoną liczbą rzeczywistą")
    return float(value)


FiniteNumber = Annotated[StrictFloat | StrictInt, AfterValidator(_check_finite)]


def to_utc_iso(value: datetime) -> str:
    if value.tzinfo is None:
        value = value.replace(tzinfo=timezone.utc)
    else:
        value = value.astimezone(timezone.utc)
    text = value.isoformat()
    if text.endswith("+00:00"):
        text = text[:-6] + "Z"
    return text


class CamelModel(BaseModel):
    model_config = ConfigDict(
        alias_generator=to_camel,
        populate_by_name=True,
        from_attributes=True,
    )


def _clean_optional_text(value: str | None, *, limit: int, field_name: str) -> str | None:
    if value is None:
        return None
    cleaned = value.strip()
    if not cleaned:
        return None
    if len(cleaned) > limit:
        raise ValueError(f"{field_name} może mieć co najwyżej {limit} znaków")
    return cleaned


class LoginRequest(CamelModel):
    username: str = Field(min_length=1)
    password: str = Field(min_length=1)


class LoginResponse(CamelModel):
    access_token: str
    token_type: Literal["Bearer"] = "Bearer"
    expires_in: int


class PasswordChange(CamelModel):
    current_password: str = Field(min_length=1)
    new_password: str = Field(min_length=8)


class SeriesInput(CamelModel):
    name: str = Field(min_length=1, max_length=100)
    min_value: FiniteNumber
    max_value: FiniteNumber
    color: str = Field(pattern=r"^#[0-9A-Fa-f]{6}$")
    icon: str | None = None
    unit: str | None = None

    @field_validator("name")
    @classmethod
    def strip_name(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Nazwa nie może być pusta")
        if len(cleaned) > 100:
            raise ValueError("Nazwa może mieć co najwyżej 100 znaków")
        return cleaned

    @field_validator("icon")
    @classmethod
    def strip_icon(cls, value: str | None) -> str | None:
        return _clean_optional_text(value, limit=50, field_name="Ikona")

    @field_validator("unit")
    @classmethod
    def strip_unit(cls, value: str | None) -> str | None:
        return _clean_optional_text(value, limit=20, field_name="Jednostka")

    @model_validator(mode="after")
    def bounds_are_ordered(self) -> "SeriesInput":
        if self.min_value >= self.max_value:
            raise ValueError("minValue musi być mniejsze od maxValue")
        return self


class SeriesOut(SeriesInput):
    id: int
    created_at: datetime | None = None

    @field_serializer("created_at")
    def serialize_created_at(self, value: datetime | None) -> str | None:
        if value is None:
            return None
        return to_utc_iso(value)


class SensorInput(CamelModel):
    name: str = Field(min_length=1, max_length=100)
    series_id: int

    @field_validator("name")
    @classmethod
    def strip_name(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Nazwa nie może być pusta")
        if len(cleaned) > 100:
            raise ValueError("Nazwa może mieć co najwyżej 100 znaków")
        return cleaned


class SensorOut(CamelModel):
    id: int
    name: str
    series_id: int
    created_at: datetime | None = None
    last_measurement_at: datetime | None = None

    @field_serializer("created_at", "last_measurement_at")
    def serialize_dates(self, value: datetime | None) -> str | None:
        if value is None:
            return None
        return to_utc_iso(value)


class SensorCreated(SensorOut):
    api_key: str = Field(min_length=32)


class MeasurementInput(CamelModel):
    value: FiniteNumber
    timestamp: datetime | None = None


class MeasurementOut(CamelModel):
    id: int
    series_id: int
    sensor_id: int | None = None
    value: float
    timestamp: datetime

    @field_serializer("timestamp")
    def serialize_timestamp(self, value: datetime) -> str:
        return to_utc_iso(value)
