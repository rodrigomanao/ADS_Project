# Data Model — Subscriptions and Notifications (009)

Schema `notification`, owned and written only by `notification` (TD-02). Migration
`V1__subscriptions_and_notifications.sql`, PostgreSQL 17. Times are timestamps with time zone. Nothing is deleted
(FR-023; TD-06). Accounts and the network belong to `core`: no foreign keys to them.

## `subscription`

| Column | Type | Rules |
|---|---|---|
| `id` | UUID, primary key | |
| `account_id` | UUID, required | `sub` of the token |
| `kind` | varchar(8), required | `LINE`, `STOP` or `TRIP` |
| `target_id` | varchar(255), required | |
| `label` | varchar(500), required | Name shown |
| `line_ids` | text array, required | `LINE`: itself; `STOP`: lines that serve it; `TRIP`: its line |
| `stop_ids` | text array, required | `LINE`: its stops; `STOP`: itself; `TRIP`: its stops |
| `trip_ids` | text array, required | `STOP`: trips that call at it (C-13); otherwise empty |
| `copy` | jsonb, required | Below |
| `created_at` | timestamp, required | |
| `cancelled_at` | timestamp | Empty while active; not before `created_at` |

Unique (`account_id`, `kind`, `target_id`) where `cancelled_at` is empty. Index on (`account_id`); GIN on the active
`line_ids` and `stop_ids`.

`copy`: `names` (identifier to name, of its lines and their stops) and `directionNames` (line and direction to name); `STOP`: `directions` (line and direction that
serve it); `TRIP`: `lineId`, `directionId`, `serviceDayType`, `calls` (`stopId`, `localTime`, `dayOffset`, in order).

## `preference`

| Column | Type | Rules |
|---|---|---|
| `account_id`, `change_type` | UUID, varchar(16) | primary key; `DELAY`, `CANCELLATION`, `DIVERSION` or `STOP` |
| `enabled` | boolean, required | No row means on (FR-007) |
| `updated_at` | timestamp, required | |

## `processed_change`

| Column | Type | Rules |
|---|---|---|
| `change_id` | UUID, primary key | `disruptionId`; the claim of P-05 |
| `event_id` | UUID, required | |
| `processed_at` | timestamp, required | |

## `notification`

| Column | Type | Rules |
|---|---|---|
| `id` | bigint identity, primary key | Order of the inbox |
| `account_id` | UUID, required | |
| `change_id` | UUID, required | references `processed_change` |
| `content` | jsonb, required | P-07 |
| `received_at` | timestamp, required | |
| `read_at` | timestamp | Set once (FR-017) |

Unique (`account_id`, `change_id`). Index (`account_id`, `id` descending), and the same where `read_at` is empty.

## `schedule_change` (US4, migration `V2__schedule_changes.sql`)

| Column | Type | Rules |
|---|---|---|
| `change_id` | UUID, primary key | references `processed_change`; made from `timetable_version_id` (P-11) |
| `timetable_version_id` | varchar(255), required, unique | |
| `line_id`, `direction_id` | varchar(255), required | |
| `service_day_type` | varchar(32), required | `WEEKDAY`, `SATURDAY` or `SUNDAY_OR_HOLIDAY` |
| `effective_from` | date, required | First service day, Lisbon |

Index (`line_id`, `direction_id`, `service_day_type`, `effective_from`). `V2` also lets `preference.change_type` be
`SCHEDULE`. The end of a `TRIP` subscription is calculated (P-11), not stored: column `ends_on` of the view
`active_subscription`, which has the subscriptions not cancelled.

## States

```text
subscription: ACTIVE --(cancelled by its owner)--> CANCELLED   (subscribing again is a new row)
              ACTIVE --(trip, first service day of the next timetable)--> ENDED   (US4; calculated)
notification: UNREAD --(marked by its owner)--> READ
```

## Matching (FR-010)

| Disruption | `LINE` subscription | `STOP` subscription | `TRIP` subscription |
|---|---|---|---|
| Delay or cancellation, `LINE` | same line | line serves the stop | same line and departure in the period on a service day |
| Delay or cancellation, `TRIP` | trip's line | trip calls at the stop | same trip |
| Diversion, `LINE` | same line | stop affected and served by the line | same line and scheduled in the period at an affected stop |
| Diversion, `TRIP` | trip's line | stop affected | same trip |
| Stop | stop of the line | same stop | scheduled there in the period |

Start included, end excluded. A `TRIP` subscription matches only service days before its end (US4).

| Timetable change (FR-025) | `LINE` subscription | `STOP` subscription | `TRIP` subscription |
|---|---|---|---|
| line, direction, kind of day | same line | its copy has the line and direction | same three, and it ends on this `effectiveFrom` |
