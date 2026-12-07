#!/usr/bin/env python3
"""Tworzy trzy serie przykładowe (F11) i zasila je generatorem przez API."""

from __future__ import annotations

import json
import os
import subprocess
import sys
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
KEYS_PATH = ROOT / ".seed-keys.json"


def load_env_file(path: Path) -> None:
    """Uzupełnia brakujące zmienne z pliku .env, nie nadpisując już ustawionych."""
    if not path.is_file():
        return
    for raw in path.read_text(encoding="utf-8").splitlines():
        line = raw.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        os.environ.setdefault(key.strip(), value.strip().strip('"').strip("'"))


load_env_file(ROOT / ".env")
_domain = os.environ.get("DOMAIN_NAME", "")
_default_api = "http://localhost:8000"
if _domain and _domain not in {"localhost", "127.0.0.1"}:
    _default_api = f"https://{_domain}"
API_URL = os.environ.get("API_URL", _default_api).rstrip("/")
USERNAME = os.environ.get("ADMIN_USERNAME", "admin")
PASSWORD = os.environ.get("ADMIN_PASSWORD", "ZmienToHasloAdmina123")

SERIES = [
    {
        "name": "Temperatura powietrza - Warszawa",
        "minValue": -30,
        "maxValue": 45,
        "color": "#e63946",
        "icon": "circle",
        "unit": "°C",
        "metric": "temperature",
        "lat": "52.23",
        "lon": "21.01",
    },
    {
        "name": "Wilgotność względna - Kraków",
        "minValue": 0,
        "maxValue": 100,
        "color": "#1d3557",
        "icon": "triangle",
        "unit": "%",
        "metric": "humidity",
        "lat": "50.06",
        "lon": "19.94",
    },
    {
        "name": "Prędkość wiatru - Gdańsk",
        "minValue": 0,
        "maxValue": 120,
        "color": "#2a9d8f",
        "icon": "rect",
        "unit": "km/h",
        "metric": "wind_speed",
        "lat": "54.35",
        "lon": "18.65",
    },
]


def request(method: str, path: str, body: dict | None = None, token: str | None = None) -> tuple[int, object]:
    data = None if body is None else json.dumps(body).encode("utf-8")
    headers = {"Accept": "application/json"}
    if body is not None:
        headers["Content-Type"] = "application/json"
    if token:
        headers["Authorization"] = f"Bearer {token}"
    req = urllib.request.Request(API_URL + path, data=data, headers=headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=30) as response:
            raw = response.read().decode("utf-8")
            return response.status, json.loads(raw) if raw else None
    except urllib.error.HTTPError as exc:
        raw = exc.read().decode("utf-8")
        try:
            payload = json.loads(raw) if raw else {"detail": raw}
        except json.JSONDecodeError:
            payload = {"detail": raw}
        return exc.code, payload


def main() -> int:
    status, login = request("POST", "/api/auth/login", {"username": USERNAME, "password": PASSWORD})
    if status != 200 or not isinstance(login, dict) or "accessToken" not in login:
        print(f"Logowanie nie powiodło się ({status}): {login}", file=sys.stderr)
        return 1
    token = str(login["accessToken"])
    status, series_list = request("GET", "/api/series")
    if status != 200 or not isinstance(series_list, list):
        print(f"Nie udało się pobrać serii ({status}).", file=sys.stderr)
        return 1
    by_name = {item["name"]: item for item in series_list if isinstance(item, dict)}
    stored = json.loads(KEYS_PATH.read_text(encoding="utf-8")) if KEYS_PATH.exists() else {}

    for item in SERIES:
        existing = by_name.get(item["name"])
        if existing is None:
            status, created = request(
                "POST",
                "/api/series",
                {key: item[key] for key in ("name", "minValue", "maxValue", "color", "icon", "unit")},
                token,
            )
            if status != 201 or not isinstance(created, dict):
                print(f"Nie udało się utworzyć serii {item['name']}: {created}", file=sys.stderr)
                return 1
            status, sensor = request(
                "POST",
                "/api/sensors",
                {"name": f"Czujnik: {item['name']}", "seriesId": created["id"]},
                token,
            )
            if status != 201 or not isinstance(sensor, dict):
                print(f"Nie udało się zarejestrować czujnika dla {item['name']}: {sensor}", file=sys.stderr)
                return 1
            stored[item["name"]] = {"seriesId": created["id"], "apiKey": sensor["apiKey"]}
            series_id = created["id"]
            api_key = sensor["apiKey"]
        else:
            series_id = existing["id"]
            saved = stored.get(item["name"]) or {}
            api_key = saved.get("apiKey")
            if not api_key:
                print(
                    f"Seria „{item['name']}” już istnieje, ale brak klucza w {KEYS_PATH.name}. "
                    "Usuń serię w panelu administratora i uruchom skrypt ponownie.",
                    file=sys.stderr,
                )
                return 1
        status, measurements = request("GET", f"/api/measurements?series={series_id}&limit=10000")
        count = len(measurements) if status == 200 and isinstance(measurements, list) else 0
        if count >= 15:
            print(f"{item['name']}: {count} pomiarów, pomijam zasilanie.")
            continue
        print(f"{item['name']}: {count} pomiarów, uruchamiam generator Open-Meteo.")
        completed = subprocess.run(
            [
                sys.executable,
                str(ROOT / "generator" / "generator.py"),
                "--api-url",
                API_URL,
                "--api-key",
                api_key,
                "--mode",
                "backfill",
                "--source",
                "open-meteo",
                "--metric",
                item["metric"],
                "--lat",
                item["lat"],
                "--lon",
                item["lon"],
                "--count",
                "24",
            ],
            check=False,
        )
        if completed.returncode != 0:
            print(f"Generator zakończył się kodem {completed.returncode} dla {item['name']}.", file=sys.stderr)
            return completed.returncode
    KEYS_PATH.write_text(json.dumps(stored, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Zapisano klucze czujników w {KEYS_PATH} (plik jest w .gitignore).")
    return 0


if __name__ == "__main__":
    sys.exit(main())
