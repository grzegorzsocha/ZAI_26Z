-- Rozszerzenie szeregów czasowych TimescaleDB (+3 pkt bonus)
CREATE EXTENSION IF NOT EXISTS timescaledb;

-- 1. Konta administratorów (T5.1: hasła hashowane Argon2id)
CREATE TABLE IF NOT EXISTS admins (
    id SERIAL PRIMARY KEY,
    username VARCHAR(64) UNIQUE NOT NULL CHECK (char_length(trim(username)) >= 1),
    password_hash TEXT NOT NULL CHECK (char_length(password_hash) > 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Stanowe sesje administratorów (T5.3: natychmiastowe unieważnianie przy wylogowaniu)
CREATE TABLE IF NOT EXISTS admin_sessions (
    id SERIAL PRIMARY KEY,
    admin_id INTEGER NOT NULL REFERENCES admins(id) ON DELETE CASCADE,
    token_hash VARCHAR(64) UNIQUE NOT NULL CHECK (char_length(token_hash) = 64),
    expires_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_admin_sessions_token_hash ON admin_sessions(token_hash);
CREATE INDEX IF NOT EXISTS idx_admin_sessions_expires_at ON admin_sessions(expires_at);

-- 3. Serie pomiarowe (F2, F4: zakres min/max oraz konfiguracja wizualna)
CREATE TABLE IF NOT EXISTS series (
    id SERIAL PRIMARY KEY,
    name VARCHAR(100) NOT NULL CHECK (char_length(trim(name)) >= 1),
    min_value DOUBLE PRECISION NOT NULL CHECK (min_value = min_value AND min_value <> 'Infinity'::float8 AND min_value <> '-Infinity'::float8),
    max_value DOUBLE PRECISION NOT NULL CHECK (max_value = max_value AND max_value <> 'Infinity'::float8 AND max_value <> '-Infinity'::float8),
    color VARCHAR(7) NOT NULL CHECK (color ~ '^#[0-9A-Fa-f]{6}$'),
    icon VARCHAR(50) NULL,
    unit VARCHAR(20) NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_series_min_lt_max CHECK (min_value < max_value)
);

-- 4. Zarejestrowane czujniki IoT (F12, T5.5: skrót SHA-256 klucza API)
CREATE TABLE IF NOT EXISTS sensors (
    id SERIAL PRIMARY KEY,
    name VARCHAR(100) NOT NULL CHECK (char_length(trim(name)) >= 1),
    series_id INTEGER NOT NULL REFERENCES series(id) ON DELETE CASCADE,
    api_key_hash VARCHAR(64) UNIQUE NOT NULL CHECK (char_length(api_key_hash) = 64),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    last_measurement_at TIMESTAMPTZ NULL
);

CREATE INDEX IF NOT EXISTS idx_sensors_api_key_hash ON sensors(api_key_hash);
CREATE INDEX IF NOT EXISTS idx_sensors_series_id ON sensors(series_id);

-- 5. Wyniki pomiarów (F1, T4: partycjonowana hypertable TimescaleDB)
CREATE TABLE IF NOT EXISTS measurements (
    id BIGSERIAL NOT NULL,
    series_id INTEGER NOT NULL REFERENCES series(id) ON DELETE CASCADE,
    sensor_id INTEGER NULL REFERENCES sensors(id) ON DELETE SET NULL,
    value DOUBLE PRECISION NOT NULL CHECK (value = value AND value <> 'Infinity'::float8 AND value <> '-Infinity'::float8),
    timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (id, timestamp)
);

SELECT create_hypertable('measurements', 'timestamp', if_not_exists => TRUE);

CREATE INDEX IF NOT EXISTS idx_measurements_id ON measurements(id);
CREATE INDEX IF NOT EXISTS idx_measurements_ts_asc ON measurements(timestamp ASC);
CREATE INDEX IF NOT EXISTS idx_measurements_series_ts_asc ON measurements(series_id, timestamp ASC);
