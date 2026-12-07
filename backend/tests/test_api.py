import importlib.util
import json
import logging
from datetime import datetime, timedelta, timezone
from pathlib import Path

import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy import text

from app.config import settings
from app.database import engine
from app.main import app

ROOT = Path(__file__).resolve().parents[2]


def load_generator():
    path = ROOT / "generator" / "generator.py"
    spec = importlib.util.spec_from_file_location("iot_generator", path)
    module = importlib.util.module_from_spec(spec)
    assert spec is not None and spec.loader is not None
    spec.loader.exec_module(module)
    return module


@pytest.fixture(scope="session")
async def client():
    async with app.router.lifespan_context(app):
        transport = ASGITransport(app=app)
        async with AsyncClient(transport=transport, base_url="http://test") as http:
            yield http


async def admin_token(client: AsyncClient) -> str:
    response = await client.post(
        "/api/auth/login",
        json={"username": settings.admin_username, "password": settings.admin_password},
    )
    assert response.status_code == 200, response.text
    return response.json()["accessToken"]


async def create_series(client: AsyncClient, token: str, **overrides) -> dict:
    body = {
        "name": overrides.pop("name"),
        "minValue": overrides.pop("minValue", -10),
        "maxValue": overrides.pop("maxValue", 50),
        "color": overrides.pop("color", "#1f77b4"),
        "icon": "circle",
        "unit": "u",
    }
    body.update(overrides)
    response = await client.post("/api/series", json=body, headers={"Authorization": f"Bearer {token}"})
    assert response.status_code == 201, response.text
    return response.json()


async def create_sensor(client: AsyncClient, token: str, series_id: int, name: str = "Czujnik testowy") -> dict:
    response = await client.post(
        "/api/sensors",
        json={"name": name, "seriesId": series_id},
        headers={"Authorization": f"Bearer {token}"},
    )
    assert response.status_code == 201, response.text
    return response.json()


async def test_timescaledb_hypertable_exists(client: AsyncClient) -> None:
    async with engine.connect() as conn:
        tables = await conn.execute(
            text(
                "SELECT hypertable_name FROM timescaledb_information.hypertables "
                "WHERE hypertable_name = 'measurements'"
            )
        )
        assert tables.first() is not None
        dimensions = await conn.execute(
            text(
                "SELECT column_name FROM timescaledb_information.dimensions "
                "WHERE hypertable_name = 'measurements'"
            )
        )
        columns = {row[0] for row in dimensions}
    assert "timestamp" in columns


async def test_series_range_narrowing_conflict_409(client: AsyncClient) -> None:
    token = await admin_token(client)
    series = await create_series(client, token, name="Konflikt zakresu pytest", minValue=-10, maxValue=50)
    sensor = await create_sensor(client, token, series["id"])
    created = await client.post(
        "/api/measurements",
        json={"value": 35.0, "timestamp": "2026-01-10T10:00:00Z"},
        headers={"X-API-Key": sensor["apiKey"]},
    )
    assert created.status_code == 201, created.text
    conflict = await client.put(
        f"/api/series/{series['id']}",
        json={"name": series["name"], "minValue": -10, "maxValue": 30, "color": "#1f77b4"},
        headers={"Authorization": f"Bearer {token}"},
    )
    assert conflict.status_code == 409, conflict.text
    assert "application/problem+json" in conflict.headers["content-type"]
    unchanged = await client.get(f"/api/series/{series['id']}")
    assert unchanged.json()["minValue"] == -10
    assert unchanged.json()["maxValue"] == 50
    deleted = await client.delete(f"/api/series/{series['id']}", headers={"Authorization": f"Bearer {token}"})
    assert deleted.status_code == 204, deleted.text


async def test_measurement_out_of_range_and_future_timestamp_422(client: AsyncClient, caplog: pytest.LogCaptureFixture) -> None:
    token = await admin_token(client)
    series = await create_series(client, token, name="Zakres pytest", minValue=0, maxValue=10)
    sensor = await create_sensor(client, token, series["id"])
    headers = {"X-API-Key": sensor["apiKey"]}
    with caplog.at_level(logging.ERROR):
        below = await client.post("/api/measurements", json={"value": -1, "timestamp": "2026-01-10T10:00:00Z"}, headers=headers)
        above = await client.post("/api/measurements", json={"value": 11, "timestamp": "2026-01-10T10:00:00Z"}, headers=headers)
    assert below.status_code == 422, below.text
    assert above.status_code == 422, above.text
    assert any("Odrzucono pomiar spoza zakresu" in record.message for record in caplog.records)
    future = (datetime.now(timezone.utc) + timedelta(minutes=10)).strftime("%Y-%m-%dT%H:%M:%SZ")
    ahead = await client.post("/api/measurements", json={"value": 1, "timestamp": future}, headers=headers)
    assert ahead.status_code == 422, ahead.text
    stored = await client.get(f"/api/measurements?series={series['id']}")
    assert stored.json() == []
    broken = await client.post(
        "/api/series",
        content='{"name":',
        headers={"Authorization": f"Bearer {token}", "Content-Type": "application/json"},
    )
    assert broken.status_code == 400, broken.text
    bad_query = await client.get("/api/measurements?from=nie-data")
    assert bad_query.status_code == 400, bad_query.text
    deleted = await client.delete(f"/api/series/{series['id']}", headers={"Authorization": f"Bearer {token}"})
    assert deleted.status_code == 204, deleted.text


async def test_sensor_deregistration_preserves_measurements_while_series_delete_cascades(client: AsyncClient) -> None:
    token = await admin_token(client)
    series = await create_series(client, token, name="Kaskada pytest", minValue=0, maxValue=100)
    sensor = await create_sensor(client, token, series["id"], name="Czujnik do wyrejestrowania")
    created = await client.post(
        "/api/measurements",
        json={"value": 12.5, "timestamp": "2026-02-01T08:00:00Z"},
        headers={"X-API-Key": sensor["apiKey"]},
    )
    assert created.status_code == 201, created.text
    measurement_id = created.json()["id"]
    removed = await client.delete(f"/api/sensors/{sensor['id']}", headers={"Authorization": f"Bearer {token}"})
    assert removed.status_code == 204, removed.text
    rejected = await client.post(
        "/api/measurements",
        json={"value": 13},
        headers={"X-API-Key": sensor["apiKey"]},
    )
    assert rejected.status_code == 401, rejected.text
    listed = await client.get(f"/api/measurements?series={series['id']}")
    assert listed.status_code == 200
    assert len(listed.json()) == 1
    assert listed.json()[0]["sensorId"] is None
    assert listed.json()[0]["id"] == measurement_id
    other = await create_sensor(client, token, series["id"], name="Drugi czujnik")
    await client.post("/api/measurements", json={"value": 3, "timestamp": "2026-02-01T09:00:00Z"}, headers={"X-API-Key": other["apiKey"]})
    deleted = await client.delete(f"/api/series/{series['id']}", headers={"Authorization": f"Bearer {token}"})
    assert deleted.status_code == 204, deleted.text
    assert (await client.get(f"/api/series/{series['id']}")).status_code == 404
    assert (await client.get(f"/api/measurements/{measurement_id}")).status_code == 404
    assert (await client.get(f"/api/sensors/{other['id']}", headers={"Authorization": f"Bearer {token}"})).status_code == 404
    assert (
        await client.post("/api/measurements", json={"value": 1}, headers={"X-API-Key": other["apiKey"]})
    ).status_code == 401


async def test_sse_stream_receives_new_measurement(client: AsyncClient) -> None:
    import asyncio

    token = await admin_token(client)
    series = await create_series(client, token, name="SSE pytest", minValue=0, maxValue=100)
    sensor = await create_sensor(client, token, series["id"])
    chunks: list[bytes] = []
    started = asyncio.Event()
    disconnect = asyncio.Event()
    request_sent = False

    async def receive() -> dict:
        nonlocal request_sent
        if not request_sent:
            request_sent = True
            return {"type": "http.request", "body": b"", "more_body": False}
        await disconnect.wait()
        return {"type": "http.disconnect"}

    async def send(message: dict) -> None:
        if message["type"] == "http.response.start":
            assert message["status"] == 200
            started.set()
        elif message["type"] == "http.response.body" and message.get("body"):
            chunks.append(message["body"])

    scope = {
        "type": "http",
        "asgi": {"version": "3.0", "spec_version": "2.3"},
        "http_version": "1.1",
        "method": "GET",
        "headers": [(b"accept", b"text/event-stream")],
        "scheme": "http",
        "path": "/api/measurements/stream",
        "raw_path": b"/api/measurements/stream",
        "query_string": b"",
        "server": ("test", 80),
        "client": ("test", 50000),
    }
    task = asyncio.create_task(app(scope, receive, send))
    await asyncio.wait_for(started.wait(), timeout=2)
    created = await client.post(
        "/api/measurements",
        json={"value": 21.5, "timestamp": "2026-03-01T12:00:00Z"},
        headers={"X-API-Key": sensor["apiKey"]},
    )
    assert created.status_code == 201, created.text

    async def wait_for_frame() -> str:
        while True:
            payload = b"".join(chunks).decode()
            if "event: measurement" in payload and "\n\n" in payload:
                return payload
            await asyncio.sleep(0.02)

    payload = await asyncio.wait_for(wait_for_frame(), timeout=3)
    disconnect.set()
    await asyncio.wait_for(task, timeout=2)
    assert "event: measurement" in payload
    data_line = next(line for line in payload.splitlines() if line.startswith("data: "))
    event = json.loads(data_line.removeprefix("data: "))
    assert event["id"] == created.json()["id"]
    assert event["value"] == 21.5
    assert event["seriesId"] == series["id"]
    deleted = await client.delete(f"/api/series/{series['id']}", headers={"Authorization": f"Bearer {token}"})
    assert deleted.status_code == 204, deleted.text


def test_generator_open_meteo_parsing_and_rejection_handling() -> None:
    generator = load_generator()
    now = datetime(2026, 12, 7, 12, 30, tzinfo=timezone.utc)
    times = ["2026-12-07T10:00", "2026-12-07T11:00", "2026-12-07T12:00", "2026-12-07T13:00"]
    points = generator.select_historical_points(times, [1.2, None, 3.4, 9.9], now, count=10)
    assert [(item[0].strftime("%Y-%m-%dT%H:%M:%SZ"), item[1]) for item in points] == [
        ("2026-12-07T10:00:00Z", 1.2),
        ("2026-12-07T12:00:00Z", 3.4),
    ]
    latest = generator.select_historical_points(times, [1, 2, 3, 4], now, count=1)
    assert len(latest) == 1
    assert latest[0][1] == 3
    for index in range(48):
        value = generator.sine_value(index, -30, 45)
        assert -30 <= value <= 45
    line = generator.interpret_response(
        422,
        json.dumps({"title": "Unprocessable Entity", "status": 422, "detail": "poza zakresem"}),
    )
    assert line.startswith("[ODRZUCONO 422]")
    assert "poza zakresem" in line
    unauthorized = generator.interpret_response(
        401,
        json.dumps({"title": "Unauthorized", "status": 401, "detail": "Klucz API czujnika jest nieprawidłowy lub czujnik został wyrejestrowany."}),
    )
    assert unauthorized.startswith("[BŁĄD AUTORYZACJI 401]")

    class FakeResponse:
        status_code = 422
        text = json.dumps({"title": "Unprocessable Entity", "status": 422, "detail": "odrzucono"})

        def json(self):
            return {}

    counters = {"accepted": 0, "rejected": 0}
    generator.handle_response(FakeResponse(), counters)
    assert counters == {"accepted": 0, "rejected": 1}
    assert generator.main(["--mode", "backfill"]) == 2
