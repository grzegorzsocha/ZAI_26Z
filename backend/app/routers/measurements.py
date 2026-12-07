import asyncio
import json
import logging
from datetime import datetime, timedelta, timezone
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, Query, Response
from fastapi.responses import StreamingResponse
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_session
from app.errors import ProblemException
from app.models import Measurement, Sensor
from app.schemas import MeasurementInput, MeasurementOut
from app.security import require_sensor
from app.sse import sse_broadcaster

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/measurements")


def _as_utc(value: datetime) -> datetime:
    if value.tzinfo is None:
        return value.replace(tzinfo=timezone.utc)
    return value.astimezone(timezone.utc)


def _parse_series_ids(raw: str | None) -> list[int] | None:
    if raw is None:
        return None
    parts = [part.strip() for part in raw.split(",") if part.strip()]
    if not parts:
        raise ProblemException(400, "Parametr series jest nieprawidłowy.")
    ids: list[int] = []
    for part in parts:
        try:
            ids.append(int(part))
        except ValueError as exc:
            raise ProblemException(400, "Parametr series jest nieprawidłowy.") from exc
    return ids


@router.get("", response_model=list[MeasurementOut])
async def list_measurements(
    series: str | None = None,
    from_dt: Annotated[datetime | None, Query(alias="from")] = None,
    to_dt: Annotated[datetime | None, Query(alias="to")] = None,
    sort: Literal["timestamp", "-timestamp"] = "timestamp",
    limit: Annotated[int, Query(ge=1, le=10000)] = 1000,
    session: AsyncSession = Depends(get_session),
) -> list[Measurement]:
    series_ids = _parse_series_ids(series)
    stmt = select(Measurement)
    if series_ids is not None:
        stmt = stmt.where(Measurement.series_id.in_(series_ids))
    if from_dt is not None:
        stmt = stmt.where(Measurement.timestamp >= _as_utc(from_dt))
    if to_dt is not None:
        stmt = stmt.where(Measurement.timestamp <= _as_utc(to_dt))
    if sort == "-timestamp":
        stmt = stmt.order_by(Measurement.timestamp.desc(), Measurement.id.desc())
    else:
        stmt = stmt.order_by(Measurement.timestamp.asc(), Measurement.id.asc())
    stmt = stmt.limit(limit)
    return list(await session.scalars(stmt))


@router.post("", status_code=201, response_model=MeasurementOut)
async def create_measurement(
    body: MeasurementInput,
    response: Response,
    sensor: Sensor = Depends(require_sensor),
    session: AsyncSession = Depends(get_session),
) -> Measurement:
    now = datetime.now(timezone.utc)
    ts = now if body.timestamp is None else _as_utc(body.timestamp)
    if ts > now + timedelta(minutes=5):
        raise ProblemException(
            422,
            "Znacznik czasu jest późniejszy niż 5 minut od bieżącego czasu serwera.",
            errors=[{"field": "timestamp", "message": "Znacznik czasu z przyszłości"}],
        )
    series = sensor.series
    value = float(body.value)
    if value < float(series.min_value) or value > float(series.max_value):
        logger.error(
            "Odrzucono pomiar spoza zakresu: series_id=%s, sensor_id=%s, value=%s, zakres=[%s, %s]",
            sensor.series_id,
            sensor.id,
            value,
            series.min_value,
            series.max_value,
        )
        raise ProblemException(
            422,
            f"Wartość {value} wykracza poza dozwolony przedział serii [{series.min_value}, {series.max_value}].",
            errors=[{"field": "value", "message": "Wartość spoza przedziału serii"}],
        )
    row = Measurement(series_id=sensor.series_id, sensor_id=sensor.id, value=value, timestamp=ts)
    sensor.last_measurement_at = now
    session.add(row)
    await session.commit()
    await session.refresh(row)
    response.headers["Location"] = f"/api/measurements/{row.id}"
    payload = MeasurementOut.model_validate(row).model_dump(mode="json", by_alias=True)
    await sse_broadcaster.publish(payload)
    return row


@router.get("/stream")
async def stream_measurements() -> StreamingResponse:
    queue = sse_broadcaster.subscribe()

    async def events():
        try:
            # The first comment flushes the proxy buffer (Vite, Caddy). Otherwise the
            # browser waits for headers until the first measurement or the 15s keepalive.
            yield ": keepalive\n\n"
            while True:
                try:
                    payload = await asyncio.wait_for(queue.get(), timeout=15)
                except TimeoutError:
                    yield ": keepalive\n\n"
                    continue
                data = json.dumps(payload, ensure_ascii=False, separators=(",", ":"))
                yield f"event: measurement\ndata: {data}\n\n"
        finally:
            sse_broadcaster.unsubscribe(queue)

    return StreamingResponse(
        events(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "X-Accel-Buffering": "no",
            "Connection": "keep-alive",
        },
    )


@router.get("/{measurement_id}", response_model=MeasurementOut)
async def get_measurement(measurement_id: int, session: AsyncSession = Depends(get_session)) -> Measurement:
    row = await session.scalar(select(Measurement).where(Measurement.id == measurement_id))
    if row is None:
        raise ProblemException(404, "Wynik pomiaru nie istnieje.")
    return row
