# Data Model — Disruptions (004)

Schema `core`, owned and written only by `core` (TD-02). Migration `V8__disruptions.sql`, valid on PostgreSQL and H2
(P-01). Times are timestamps with time zone unless stated. Nothing is deleted (FR-021; TD-06).

## `disruption`

| Column | Type | Rules |
|---|---|---|
| `id` | UUID, primary key | |
| `type` | varchar(16), required | `DELAY`, `CANCELLATION`, `DIVERSION` or `STOP` (FR-001) |
| `scope` | varchar(8), required | `LINE`, `TRIP` or `STOP`; `STOP` if and only if `type` is `STOP` (FR-002) |
| `line_id` | varchar(255) | references `network_line`; required for `LINE` and `TRIP` (the trip's line) |
| `trip_id` | varchar(255) | references `scheduled_trip`; required only for `TRIP` |
| `service_date` | date | required only for `TRIP` |
| `stop_id` | varchar(255) | references `network_stop`; required only for `STOP` |
| `local_start`, `local_end` | timestamp without zone | Lisbon time as sent; empty for `TRIP` (P-04, P-05) |
| `period_start`, `period_end` | timestamp, required | `period_end > period_start`; start included, end excluded (FR-003) |
| `delay_minutes` | integer | 1 to 180, required only for `DELAY` (FR-005) |
| `notice` | varchar(500) | 1 to 500 characters after trimming; required for `DIVERSION` |
| `created_by` | UUID, required | references `account` |
| `created_at` | timestamp, required | set by the server |
| `closed_by`, `closed_at` | UUID, timestamp | both empty or both set; `closed_by` references `account` (FR-008) |

Index on (`period_end`). Database checks repeat the rules above; "required only for" also means empty otherwise.

## `disruption_stop`

Affected stops of a diversion. Primary key (`disruption_id`, `stop_id`); references `disruption` and `network_stop`.
At least one per diversion, checked by the service, each on the line or trip (FR-002, FR-006).

## `disruption_request`

| Column | Type | Rules |
|---|---|---|
| `account_id`, `request_id` | UUID | primary key; the claim of P-05 |
| `disruption_id` | UUID | references `disruption`; set in the same transaction |

## `outbox_event`

As in `ticketing`: `event_id` (UUID, primary key), `routing_key`, `payload` (text), `created_at`, `published_at`.
Index on (`published_at`, `created_at`).

## State shown

```text
UPCOMING --(now >= period_start)--> ACTIVE --(now >= period_end)--> ENDED
UPCOMING or ACTIVE --(closed by staff)--> CLOSED
```

Computed when read. `CLOSED` wins and is final.

## Effects (derived, not stored)

For a service date, from the disruptions that are not closed and the trips that run on it:

| Type, scope | Selects | Effect |
|---|---|---|
| `DELAY`, `LINE` | trips of the line whose first scheduled time is in the period | delay on all their times |
| `DELAY`, `TRIP` | that trip on its service date | same |
| `CANCELLATION`, `LINE` / `TRIP` | as for the delay | cancelled |
| `DIVERSION`, `LINE` | calls of the line at the affected stops with scheduled time in the period | not served |
| `DIVERSION`, `TRIP` | calls of that trip at the affected stops | not served |
| `STOP` | calls of every line at the stop with scheduled time in the period | not served |

Several on one trip (C-04): cancelled if any cancels; largest delay, and none shown when cancelled or at a call not served (A-14); union of the calls
not served; all disruptions listed.
