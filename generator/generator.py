#!/usr/bin/env python3
"""IoT sensor emulator. It sends measurements only through the REST API."""

from __future__ import annotations

import argparse
import json
import math
import os
import random
import sys
import time
from datetime import datetime, timedelta, timezone
from typing import Any

import httpx

OPEN_METEO_URL = "https://api.open-meteo.com/v1/forecast"
METRIC_FIELDS = {
    "temperature": "temperature_2m",
    "humidity": "relative_humidity_2m",
    "wind_speed": "wind_speed_10m",
}


def select_historical_points(
    times: list[str],
    values: list[float | None],
    now: datetime,
    count: int,
) -> list[tuple[datetime, float]]:
    """Keep historical Open-Meteo readings only and return the last `count` points."""
    if now.tzinfo is None:
        now = now.replace(tzinfo=timezone.utc)
    points: list[tuple[datetime, float]] = []
    for raw_time, raw_value in zip(times, values):
        if raw_value is None:
            continue
        stamp = datetime.fromisoformat(raw_time).replace(tzinfo=timezone.utc)
        if stamp <= now:
            points.append((stamp, float(raw_value)))
    points.sort(key=lambda item: item[0])
    if count > 0:
        points = points[-count:]
    return points


def sine_value(index: int, min_val: float, max_val: float) -> float:
    midpoint = (min_val + max_val) / 2
    amplitude = (max_val - min_val) / 2
    return round(midpoint + amplitude * math.sin(2 * math.pi * index / 24), 2)


def interpret_response(status_code: int, body_text: str) -> str:
    payload: dict[str, Any] = {}
    if body_text:
        try:
            parsed = json.loads(body_text)
            if isinstance(parsed, dict):
                payload = parsed
        except json.JSONDecodeError:
            payload = {}
    title = str(payload.get("title") or "").strip()
    detail = str(payload.get("detail") or "").strip()
    summary = ": ".join(part for part in (title, detail) if part)
    if status_code == 422:
        return f"[ODRZUCONO 422] {summary or 'Unprocessable Entity'}"
    if status_code == 401:
        return f"[BŁĄD AUTORYZACJI 401] {summary or 'Unauthorized'}"
    return f"[BŁĄD {status_code}] {summary or body_text or 'Nieoczekiwana odpowiedź serwera'}"


def handle_response(response: httpx.Response, counters: dict[str, int]) -> None:
    if response.status_code == 201:
        data = response.json()
        print(
            "[OK 201] Zapisano pomiar: "
            f"id={data.get('id')}, seriesId={data.get('seriesId')}, "
            f"value={data.get('value')}, timestamp={data.get('timestamp')}"
        )
        counters["accepted"] += 1
        return
    print(interpret_response(response.status_code, response.text), file=sys.stderr)
    counters["rejected"] += 1


def _env_float(name: str, default: float) -> float:
    raw = os.environ.get(name)
    return float(raw) if raw not in (None, "") else default


def _env_int(name: str) -> int | None:
    raw = os.environ.get(name)
    if raw in (None, ""):
        return None
    return int(raw)


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(description="Emulator czujnika IoT wysyłający pomiary do API.")
    parser.add_argument("--api-url", default=None, help="Bazowy adres API, bez końcowego ukośnika.")
    parser.add_argument("--api-key", default=None, help="Klucz API czujnika (albo zmienna API_KEY).")
    parser.add_argument("--mode", choices=("backfill", "live"), default=None)
    parser.add_argument("--source", choices=("open-meteo", "sine", "random"), default=None)
    parser.add_argument("--metric", choices=tuple(METRIC_FIELDS), default=None)
    parser.add_argument("--lat", type=float, default=None)
    parser.add_argument("--lon", type=float, default=None)
    parser.add_argument("--count", type=int, default=None)
    parser.add_argument("--interval", type=float, default=None)
    parser.add_argument("--min-val", type=float, default=None)
    parser.add_argument("--max-val", type=float, default=None)
    parser.add_argument("--jitter", type=float, default=None)
    parser.add_argument("--single-value", type=float, default=None)
    return parser


def resolve_config(argv: list[str] | None = None) -> argparse.Namespace:
    args = build_parser().parse_args(argv)
    args.api_url = (args.api_url or os.environ.get("API_URL") or "http://localhost:8000").rstrip("/")
    args.api_key = args.api_key or os.environ.get("API_KEY") or ""
    args.mode = args.mode or os.environ.get("GEN_MODE") or "live"
    args.source = args.source or os.environ.get("GEN_SOURCE") or "open-meteo"
    args.metric = args.metric or os.environ.get("GEN_METRIC") or "temperature"
    if args.lat is None:
        args.lat = _env_float("GEN_LAT", 52.23)
    if args.lon is None:
        args.lon = _env_float("GEN_LON", 21.01)
    if args.min_val is None:
        args.min_val = _env_float("GEN_MIN_VAL", 0.0)
    if args.max_val is None:
        args.max_val = _env_float("GEN_MAX_VAL", 100.0)
    if args.jitter is None:
        args.jitter = _env_float("GEN_JITTER", 0.0)
    if args.interval is None:
        raw_interval = os.environ.get("GEN_INTERVAL")
        if raw_interval not in (None, ""):
            args.interval = float(raw_interval)
        else:
            args.interval = 5.0 if args.mode == "live" else 60.0
    if args.count is None:
        env_count = _env_int("GEN_COUNT")
        if env_count is not None:
            args.count = env_count
        elif args.mode == "backfill":
            args.count = 24
    if args.mode not in {"backfill", "live"}:
        raise SystemExit("Nieobsługiwany tryb. Użyj backfill albo live.")
    if args.source not in {"open-meteo", "sine", "random"}:
        raise SystemExit("Nieobsługiwane źródło. Użyj open-meteo, sine albo random.")
    if args.metric not in METRIC_FIELDS:
        raise SystemExit("Nieobsługiwana wielkość. Użyj temperature, humidity albo wind_speed.")
    return args


def _api_client(api_key: str) -> httpx.Client:
    return httpx.Client(
        timeout=15.0,
        headers={
            "Accept": "application/json",
            "Content-Type": "application/json",
            "X-API-Key": api_key,
        },
    )


def _send(client: httpx.Client, api_url: str, payload: dict[str, Any], counters: dict[str, int]) -> None:
    try:
        response = client.post(f"{api_url}/api/measurements", json=payload)
    except httpx.RequestError as exc:
        print(f"[BŁĄD SIECI] Nie udało się wysłać pomiaru: {exc}", file=sys.stderr)
        counters["rejected"] += 1
        return
    handle_response(response, counters)


def _open_meteo_backfill(lat: float, lon: float, metric: str, count: int) -> list[dict[str, Any]]:
    field = METRIC_FIELDS[metric]
    with httpx.Client(timeout=15.0, headers={"Accept": "application/json"}) as client:
        response = client.get(
            OPEN_METEO_URL,
            params={
                "latitude": lat,
                "longitude": lon,
                "hourly": "temperature_2m,relative_humidity_2m,wind_speed_10m",
                "past_days": 2,
                "forecast_days": 1,
                "timezone": "UTC",
            },
        )
        response.raise_for_status()
        payload = response.json()
    hourly = payload.get("hourly") or {}
    points = select_historical_points(
        list(hourly.get("time") or []),
        list(hourly.get(field) or []),
        datetime.now(timezone.utc),
        count,
    )
    return [
        {"value": round(value, 2), "timestamp": stamp.strftime("%Y-%m-%dT%H:%M:%SZ")}
        for stamp, value in points
    ]


def _open_meteo_current(lat: float, lon: float, metric: str, jitter: float) -> float:
    field = METRIC_FIELDS[metric]
    with httpx.Client(timeout=15.0, headers={"Accept": "application/json"}) as client:
        response = client.get(
            OPEN_METEO_URL,
            params={
                "latitude": lat,
                "longitude": lon,
                "current": "temperature_2m,relative_humidity_2m,wind_speed_10m",
                "timezone": "UTC",
            },
        )
        response.raise_for_status()
        current = (response.json().get("current") or {}).get(field)
    if current is None:
        raise RuntimeError(f"Open-Meteo nie zwróciło pola {field}.")
    value = float(current)
    if jitter:
        value += random.uniform(-jitter, jitter)
    return round(value, 2)


def _synthetic_backfill(source: str, count: int, interval: float, min_val: float, max_val: float) -> list[dict[str, Any]]:
    now = datetime.now(timezone.utc).replace(microsecond=0)
    payloads: list[dict[str, Any]] = []
    for index in range(count):
        stamp = now - timedelta(minutes=(count - 1 - index) * interval)
        if source == "sine":
            value = sine_value(index, min_val, max_val)
        else:
            value = round(random.uniform(min_val, max_val), 2)
        payloads.append({"value": value, "timestamp": stamp.strftime("%Y-%m-%dT%H:%M:%SZ")})
    return payloads


def _print_summary(counters: dict[str, int], stopped: bool) -> None:
    prefix = "Zatrzymano generator. " if stopped else ""
    print(f"{prefix}Podsumowanie: zaakceptowane={counters['accepted']}, odrzucone={counters['rejected']}.")


def run(args: argparse.Namespace) -> int:
    if not args.api_key:
        print(
            "Błąd: brak klucza API czujnika. Podaj --api-key albo zmienną środowiskową API_KEY.",
            file=sys.stderr,
        )
        return 2
    counters = {"accepted": 0, "rejected": 0}
    with _api_client(args.api_key) as client:
        if args.single_value is not None:
            _send(client, args.api_url, {"value": args.single_value}, counters)
            _print_summary(counters, stopped=False)
            return 0
        if args.mode == "backfill":
            count = args.count or 24
            if args.source == "open-meteo":
                payloads = _open_meteo_backfill(args.lat, args.lon, args.metric, count)
                if not payloads:
                    print("Open-Meteo nie zwróciło historycznych punktów do wysłania.", file=sys.stderr)
                    return 1
            else:
                payloads = _synthetic_backfill(args.source, count, args.interval, args.min_val, args.max_val)
            for payload in payloads:
                _send(client, args.api_url, payload, counters)
            _print_summary(counters, stopped=False)
            return 0

        sent = 0
        try:
            while True:
                if args.source == "open-meteo":
                    try:
                        value = _open_meteo_current(args.lat, args.lon, args.metric, args.jitter)
                    except (httpx.HTTPError, RuntimeError) as exc:
                        print(f"[BŁĄD SIECI] Nie udało się pobrać Open-Meteo: {exc}", file=sys.stderr)
                        counters["rejected"] += 1
                        value = None
                elif args.source == "sine":
                    value = sine_value(sent, args.min_val, args.max_val)
                else:
                    value = round(random.uniform(args.min_val, args.max_val), 2)
                if value is not None:
                    _send(client, args.api_url, {"value": value}, counters)
                sent += 1
                if args.count is not None and sent >= args.count:
                    break
                time.sleep(args.interval)
        except KeyboardInterrupt:
            _print_summary(counters, stopped=True)
            return 0
    _print_summary(counters, stopped=False)
    return 0


def main(argv: list[str] | None = None) -> int:
    try:
        return run(resolve_config(argv))
    except KeyboardInterrupt:
        print("\nZatrzymano generator. Podsumowanie: zaakceptowane=0, odrzucone=0.")
        return 0


if __name__ == "__main__":
    sys.exit(main())
