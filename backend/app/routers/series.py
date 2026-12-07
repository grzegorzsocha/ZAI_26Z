from fastapi import APIRouter, Depends, Response
from sqlalchemy import delete, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_session
from app.errors import ProblemException
from app.models import Admin, Measurement, Series
from app.schemas import SeriesInput, SeriesOut
from app.security import require_admin

router = APIRouter(prefix="/api/series")


async def _get_series(session: AsyncSession, series_id: int) -> Series:
    row = await session.get(Series, series_id)
    if row is None:
        raise ProblemException(404, "Seria nie istnieje.")
    return row


def _apply(row: Series, body: SeriesInput) -> None:
    row.name = body.name
    row.min_value = float(body.min_value)
    row.max_value = float(body.max_value)
    row.color = body.color
    row.icon = body.icon
    row.unit = body.unit


@router.get("", response_model=list[SeriesOut])
async def list_series(session: AsyncSession = Depends(get_session)) -> list[Series]:
    return list(await session.scalars(select(Series).order_by(Series.id.asc())))


@router.post("", status_code=201, response_model=SeriesOut)
async def create_series(
    body: SeriesInput,
    response: Response,
    _: Admin = Depends(require_admin),
    session: AsyncSession = Depends(get_session),
) -> Series:
    row = Series(
        name=body.name,
        min_value=float(body.min_value),
        max_value=float(body.max_value),
        color=body.color,
        icon=body.icon,
        unit=body.unit,
    )
    session.add(row)
    await session.commit()
    await session.refresh(row)
    response.headers["Location"] = f"/api/series/{row.id}"
    return row


@router.get("/{series_id}", response_model=SeriesOut)
async def get_series(series_id: int, session: AsyncSession = Depends(get_session)) -> Series:
    return await _get_series(session, series_id)


@router.put("/{series_id}", response_model=SeriesOut)
async def update_series(
    series_id: int,
    body: SeriesInput,
    _: Admin = Depends(require_admin),
    session: AsyncSession = Depends(get_session),
) -> Series:
    row = await _get_series(session, series_id)
    stats = (
        await session.execute(
            select(func.min(Measurement.value), func.max(Measurement.value)).where(Measurement.series_id == series_id)
        )
    ).one()
    min_existing, max_existing = stats
    if min_existing is not None and max_existing is not None:
        if float(min_existing) < float(body.min_value) or float(max_existing) > float(body.max_value):
            raise ProblemException(
                409,
                (
                    f"Nowy przedział [{body.min_value}, {body.max_value}] nie obejmuje "
                    f"zapisanych pomiarów [{min_existing}, {max_existing}]."
                ),
            )
    _apply(row, body)
    await session.commit()
    await session.refresh(row)
    return row


@router.delete("/{series_id}", status_code=204)
async def delete_series(
    series_id: int,
    _: Admin = Depends(require_admin),
    session: AsyncSession = Depends(get_session),
) -> Response:
    await _get_series(session, series_id)
    await session.execute(delete(Series).where(Series.id == series_id))
    await session.commit()
    return Response(status_code=204)
