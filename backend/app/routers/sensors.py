from fastapi import APIRouter, Depends, Response
from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_session
from app.errors import ProblemException
from app.models import Admin, Sensor, Series
from app.schemas import SensorCreated, SensorInput, SensorOut
from app.security import new_api_key, require_admin, sha256_text

router = APIRouter(prefix="/api/sensors")


async def _get_sensor(session: AsyncSession, sensor_id: int) -> Sensor:
    row = await session.get(Sensor, sensor_id)
    if row is None:
        raise ProblemException(404, "Czujnik nie istnieje.")
    return row


@router.get("", response_model=list[SensorOut])
async def list_sensors(
    _: Admin = Depends(require_admin),
    session: AsyncSession = Depends(get_session),
) -> list[Sensor]:
    return list(await session.scalars(select(Sensor).order_by(Sensor.id.asc())))


@router.post("", status_code=201, response_model=SensorCreated)
async def create_sensor(
    body: SensorInput,
    response: Response,
    _: Admin = Depends(require_admin),
    session: AsyncSession = Depends(get_session),
) -> SensorCreated:
    series = await session.get(Series, body.series_id)
    if series is None:
        raise ProblemException(
            422,
            "Wskazana seria nie istnieje.",
            errors=[{"field": "seriesId", "message": "Seria o podanym seriesId nie istnieje"}],
        )
    raw_key = new_api_key()
    row = Sensor(name=body.name, series_id=body.series_id, api_key_hash=sha256_text(raw_key))
    session.add(row)
    await session.commit()
    await session.refresh(row)
    response.headers["Location"] = f"/api/sensors/{row.id}"
    return SensorCreated(
        id=row.id,
        name=row.name,
        series_id=row.series_id,
        created_at=row.created_at,
        last_measurement_at=row.last_measurement_at,
        api_key=raw_key,
    )


@router.get("/{sensor_id}", response_model=SensorOut)
async def get_sensor(
    sensor_id: int,
    _: Admin = Depends(require_admin),
    session: AsyncSession = Depends(get_session),
) -> Sensor:
    return await _get_sensor(session, sensor_id)


@router.delete("/{sensor_id}", status_code=204)
async def delete_sensor(
    sensor_id: int,
    _: Admin = Depends(require_admin),
    session: AsyncSession = Depends(get_session),
) -> Response:
    await _get_sensor(session, sensor_id)
    await session.execute(delete(Sensor).where(Sensor.id == sensor_id))
    await session.commit()
    return Response(status_code=204)
