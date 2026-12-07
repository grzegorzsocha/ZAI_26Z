# Diagram ERD — System Monitoringu IoT

Model relacyjny PostgreSQL 16 z tabelą `measurements` przekształconą w hypertable TimescaleDB. Diagram jest spójny ze skryptem `backend/migrations/001_init.sql`.

```mermaid
erDiagram
    ADMINS ||--o{ ADMIN_SESSIONS : "posiada sesje (ON DELETE CASCADE)"
    SERIES ||--o{ SENSORS : "grupuje czujniki (ON DELETE CASCADE)"
    SERIES ||--o{ MEASUREMENTS : "zawiera pomiary (ON DELETE CASCADE)"
    SENSORS |o--o{ MEASUREMENTS : "rejestruje pomiary (ON DELETE SET NULL)"

    ADMINS {
        serial id PK
        varchar(64) username UK
        text password_hash
        timestamptz created_at
    }

    ADMIN_SESSIONS {
        serial id PK
        integer admin_id FK
        varchar(64) token_hash UK
        timestamptz expires_at
        timestamptz created_at
    }

    SERIES {
        serial id PK
        varchar(100) name
        double_precision min_value
        double_precision max_value
        varchar(7) color
        varchar(50) icon
        varchar(20) unit
        timestamptz created_at
    }

    SENSORS {
        serial id PK
        varchar(100) name
        integer series_id FK
        varchar(64) api_key_hash UK
        timestamptz created_at
        timestamptz last_measurement_at
    }

    MEASUREMENTS {
        bigserial id PK
        timestamptz timestamp PK
        integer series_id FK
        integer sensor_id FK "NULLABLE"
        double_precision value
    }
```

## Tabele

| Tabela | Rola | Kluczowe reguły |
| --- | --- | --- |
| `admins` | Konta administratorów | Hasło wyłącznie jako skrót Argon2id (`password_hash`) |
| `admin_sessions` | Stanowe sesje Bearer | W bazie jest SHA-256 tokenu. Wylogowanie usuwa rekord, więc token przestaje działać natychmiast |
| `series` | Serie pomiarowe | `min_value < max_value`, kolor `#RRGGBB`, odrzucenie NaN i nieskończoności |
| `sensors` | Czujniki | `series_id` z `ON DELETE CASCADE`. Klucz API wyłącznie jako SHA-256 |
| `measurements` | Wyniki, hypertable | `ON DELETE CASCADE` przy serii, `ON DELETE SET NULL` przy czujniku |

## Dlaczego klucz główny pomiaru jest złożony

TimescaleDB wymaga, aby każdy `PRIMARY KEY` hypertable zawierał kolumnę partycjonującą. Dlatego pomiary mają `PRIMARY KEY (id, timestamp)`, a odczyt pojedynczego wyniku przyspiesza indeks `idx_measurements_id`.

Zapytania po czasie korzystają z `idx_measurements_series_ts_asc (series_id, timestamp ASC)` oraz `idx_measurements_ts_asc (timestamp ASC)`.

## Kaskady

- Usunięcie serii usuwa jej czujniki i wszystkie pomiary.
- Wyrejestrowanie czujnika unieważnia klucz API, ale pomiary zostają (`sensor_id` staje się `NULL`).
- Usunięcie administratora usuwa jego sesje. Aplikacja nie udostępnia usuwania konta.
