# System Monitoringu IoT — Serie pomiarowe (ZAI 26Z)

Aplikacja zbiera, waliduje i prezentuje szeregi czasowe z czujników IoT. Backend FastAPI i baza PostgreSQL 16 + TimescaleDB realizują kontrakt `zai-api-26z.yaml`. Interfejs to SPA React z wykresem Chart.js, tabelą, filtrami, wydrukiem i panelem administratora. Pomiary trafiają do systemu wyłącznie przez `POST /api/measurements` z nagłówkiem `X-API-Key`.

## Stos

- PostgreSQL 16 + TimescaleDB (hypertable `measurements`)
- Python 3.12, FastAPI, SQLAlchemy 2.0, Argon2id, SHA-256
- React 18, TypeScript, Vite, Chart.js
- Generator `generator/generator.py` (Open-Meteo, sinus, przebieg losowy)
- Caddy 2 (HTTPS, CSP, proxy SSE)
- GitHub Actions: pytest + `scripts/zai-tests.mjs`

## Uruchomienie lokalne (macOS)

Docker Desktop musi działać. W katalogu głównym:

```bash
cp .env.example .env
# Uzupełnij hasła. Lokalnie ustaw DOMAIN_NAME=localhost.

python3 -m venv .venv
source .venv/bin/activate
pip install --upgrade pip
pip install -r backend/requirements.txt -r generator/requirements.txt

docker compose -f docker-compose.yml -f docker-compose.dev.yml up -d db
```

Plik `docker-compose.dev.yml` publikuje bazę na `localhost:5432` i API na `localhost:8000`. Pełny stos z Caddy (porty 80 i 443, certyfikat dla `DOMAIN_NAME`):

```bash
docker compose up -d --build
```

Backend na hoście, bez przebudowy obrazu:

```bash
export DATABASE_URL=postgresql+asyncpg://iot_user:local_dev_password_123@localhost:5432/iot_series
export ADMIN_USERNAME=admin
export ADMIN_PASSWORD='ZmienToHasloAdmina123'
uvicorn app.main:app --app-dir backend --host 0.0.0.0 --port 8000 --workers 1
```

Frontend deweloperski (proxy `/api` → `http://localhost:8000`):

```bash
cd frontend
npm ci
npm run dev
```

Produkcyjny build statyczny: `npm run build` (katalog `frontend/dist`).

## Dane przykładowe (F11)

Po uruchomieniu API:

```bash
source .venv/bin/activate
python scripts/seed_f11.py
```

Skrypt loguje się do API, tworzy trzy serie (Warszawa, Kraków, Gdańsk), rejestruje czujniki i wysyła po 24 historyczne odczyty Open-Meteo. Klucze API zapisuje w `.seed-keys.json`, który nie trafia do gita. Pomiarów nie wolno wstawiać SQL-em.

Ręcznie, dla jednego czujnika:

```bash
python generator/generator.py \
  --api-url http://localhost:8000 \
  --api-key "$API_KEY" \
  --mode backfill \
  --source open-meteo \
  --metric temperature \
  --lat 52.23 --lon 21.01 \
  --count 24
```

Podgląd na żywo:

```bash
python generator/generator.py --api-url http://localhost:8000 --api-key "$API_KEY" --mode live --source open-meteo --metric temperature --interval 5 --jitter 0.3
```

Odrzucenie wartości spoza zakresu:

```bash
python generator/generator.py --api-url http://localhost:8000 --api-key "$API_KEY" --single-value 999
```

Generator kończy się kodem `2`, jeśli nie podano `--api-key` ani `API_KEY`. Adres i klucz nie są zapisane w kodzie źródłowym.

## Testy

```bash
source .venv/bin/activate
export DATABASE_URL=postgresql+asyncpg://iot_user:local_dev_password_123@localhost:5432/iot_series
export ADMIN_USERNAME=admin
export ADMIN_PASSWORD='ZmienToHasloAdmina123'
pytest backend/tests -v
node scripts/zai-tests.mjs --app http://localhost:8000 --user admin --pass 'ZmienToHasloAdmina123' --stage E1
```

Oficjalna instrukcja skryptu prowadzącego jest w `docs/zai-tests-readme.md`. Etap E2 (w tym HTTPS i Lighthouse) uruchamia się z `--stage E2 --lighthouse` przeciwko publicznemu adresowi poniżej.

## Adres publiczny

Aplikacja jest wdrożona pod adresem https://zai.belgiumcentral.cloudapp.azure.com (maszyna Azure w regionie Belgium Central, certyfikat Let's Encrypt). API jest pod tym samym adresem, na przykład https://zai.belgiumcentral.cloudapp.azure.com/api/health. Hasło administratora jest w pliku `.env` na serwerze i nie wchodzi do repozytorium.

## Wdrożenie HTTPS

1. Rekord DNS `A` domeny z `DOMAIN_NAME` wskazuje VPS.
2. Zapora przepuszcza porty 22, 80 i 443.
3. Na serwerze: `cp .env.example .env`, uzupełnij silne hasła i domenę, potem `docker compose up -d --build`.
4. Caddy pobiera certyfikat Let's Encrypt i przekierowuje HTTP na HTTPS.
5. `python scripts/seed_f11.py` z `API_URL=https://zai.belgiumcentral.cloudapp.azure.com`.
6. Konto administratora z formularza zgłoszenia zostaw niezmienione do końca oceny.

Schemat bazy i diagram: `backend/migrations/001_init.sql`, `docs/erd.md`.

## Bezpieczeństwo

- Hasła administratorów: Argon2id. Token sesji i klucz czujnika: w bazie tylko SHA-256.
- Sesja jest stanowa. `POST /api/auth/logout` usuwa ją od razu. Aplikacja nie ustawia ciasteczek.
- API nie włącza CORS `*` z poświadczeniami. Nagłówek `X-Content-Type-Options: nosniff` dokłada backend, a CSP i HSTS — Caddy.
- Błędy mają postać `application/problem+json` (RFC 9457), bez śladu stosu.

## Deklaracja użycia narzędzi AI

Repozytorium: https://github.com/grzegorzsocha/ZAI_26Z

Implementacja tego repozytorium powstała z pomocą modelu Grok 4.7 w środowisku Cursor. Architektura, kontrakt endpointów i kryteria testów pochodzą z materiałów przedmiotu oraz z `zai-api-26z.yaml`. Kod, testy i konfigurację wdrożenia należy traktować jako pracę wykonaną z asystą AI i zweryfikowaną lokalnie testami automatycznymi.
