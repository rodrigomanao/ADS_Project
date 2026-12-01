# Data Model: Occupancy

Schema `ticketing` in the shared database (TD-02), migrated by `ticketing`'s Flyway
(`V1__occupancy.sql`). Owned and written only by `ticketing`.

## `trip_occupancy`

One row per scheduled trip and service day that has at least one counted validation. A trip without a row has
0 boardings (FR-008).

| Column | Type | Notes |
|---|---|---|
| `trip_id` | `varchar(255)` | Trip identifier of `core`'s timetables (feature 003). |
| `service_date` | `date` | Service day, Portugal's local time. |
| `line_id` | `varchar(255)` | From the event; lets staff filter without asking `core`. |
| `direction_id` | `varchar(255)` | From the event. |
| `boardings` | `integer not null` | `>= 1`; only increases (TD-04, boardings only). |
| `capacity` | `integer not null` | 80 when the row is created (configuration, TD-04). |
| `updated_at` | `timestamptz not null` | Time of the last counted validation. |

Primary key (`trip_id`, `service_date`); index (`service_date`, `line_id`, `direction_id`) for the staff query.
The level is not stored: it is derived from `boardings` and `capacity` (FR-004).

## `counted_validation`

| Column | Type | Notes |
|---|---|---|
| `validation_id` | `uuid` | Primary key: the idempotency key of FR-003. |
| `trip_id` | `varchar(255)` | Trip it was counted for. |
| `service_date` | `date` | Service day it was counted for. |
| `counted_at` | `timestamptz not null` | When it was counted. |

Kept without deletion during the project (TD-06 history).

## `outbox_event`

| Column | Type | Notes |
|---|---|---|
| `event_id` | `uuid` | Primary key; the envelope's `eventId`. |
| `routing_key` | `varchar(100)` | `occupancy.changed.v1`. |
| `payload` | `jsonb not null` | The whole envelope (events.md §2). |
| `created_at` | `timestamptz not null` | Publishing order. |
| `published_at` | `timestamptz` | Null until RabbitMQ confirms. |

Index on `created_at` where `published_at is null`.

## State and invariants

- `trip_occupancy.boardings` equals the number of `counted_validation` rows for the same trip and day.
- A `counted_validation` row, its `trip_occupancy` change and its `outbox_event` row are written in one
  transaction, or none of them.
- Level: `LOW` if `boardings × 100 < 50 × capacity`; `HIGH` if `boardings × 100 > 85 × capacity`; `MEDIUM`
  otherwise. With capacity 80: `LOW` 1–39, `MEDIUM` 40–68, `HIGH` 69 and above; a trip without a row is `LOW`.
