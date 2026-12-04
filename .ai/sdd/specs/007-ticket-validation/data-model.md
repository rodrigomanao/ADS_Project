# Data Model — Ticket Validation (007)

Schema `ticketing`, owned and written only by `ticketing` (TD-02). Migration `V3__validations.sql`. Nothing is
deleted (TD-06, FR-014).

## `validation_attempt` (new)

One row per decided attempt (accepted or refused). A malformed request is not a decision and has no row (V-03).

| Column | Type | Rules |
|---|---|---|
| `id` | UUID, PK | Created by the server. For an accepted attempt, it is the `validationId` of `TicketValidated`. |
| `account_id` | UUID, not null | `sub` of the token; accounts belong to `core`, so no foreign key. |
| `validation_request_id` | UUID, not null | Client key (Q-02). `UNIQUE (account_id, validation_request_id)`. |
| `ticket_id` | UUID, not null | As requested. No foreign key: a refused `TICKET_NOT_FOUND` names a ticket that may not exist. |
| `ticket_type` | VARCHAR(20), null | `SINGLE` / `PASS_24H`; null when the ticket was not found. |
| `line_id`, `direction_id`, `trip_id`, `stop_id` | VARCHAR(255), not null | As requested and, when accepted, as confirmed by `core`. |
| `service_date` | DATE, not null | Current service day by V-06 (today's date in Portugal when the trip could not be checked). |
| `result` | VARCHAR(10), not null | `ACCEPTED` or `REFUSED`. |
| `reason` | VARCHAR(40), null | Null if and only if `ACCEPTED`. One of the reasons below. |
| `decided_at` | TIMESTAMPTZ, not null | Server time, truncated to microseconds. |

Constraints and indexes:

- `ck_attempt_reason`: `(result = 'ACCEPTED' AND reason IS NULL) OR (result = 'REFUSED' AND reason IN (...))`.
- `uq_attempt_request (account_id, validation_request_id)` — FR-005.
- `uq_accepted_on_trip (ticket_id, trip_id, service_date) WHERE result = 'ACCEPTED'` — Q-02, FR-007.
- `ix_attempt_day (service_date, line_id, decided_at DESC)` — staff activity (FR-011).
- `ix_attempt_ticket (ticket_id, decided_at)` — ticket lookup (FR-012).

### Refusal reasons (FR-002, checked in this order)

| Reason | When |
|---|---|
| `TICKET_NOT_FOUND` | No ticket with that id in the caller's account (another account's ticket too, A-08). |
| `TRIP_CHECK_UNAVAILABLE` | `core`'s timetables could not be consulted (C-02). |
| `TRIP_NOT_SCHEDULED` | The trip is not in the line's and direction's timetable for the current service day. |
| `STOP_NOT_ON_TRIP` | The trip does not serve the stop. |
| `TICKET_USED` | Single ticket already `USED`. |
| `TICKET_EXPIRED` | State `EXPIRED` at `decided_at` (006 FR-011; at the expiry instant included). |
| `ALREADY_VALIDATED_ON_TRIP` | An accepted attempt exists for the ticket, trip and service day (Q-02). |

("Invalid request" is `400 VALIDATION_FAILED`, not recorded, V-03.)

## `ticket` and `ticket_state_change` (006, updated by 007)

| Change | On |
|---|---|
| `ticket.status`: `ACTIVE` → `USED`; insert `ticket_state_change (ticket_id, 'USED', decided_at)` | first accepted validation of a `SINGLE` |
| `ticket.expires_at`: `NULL` → `decided_at + 24 h` | first accepted validation of a `PASS_24H` |

State of a ticket (006, unchanged rule): `USED` if stored so; else `EXPIRED` if `expires_at ≤ now`; else `ACTIVE`.

```text
SINGLE:   ACTIVE --accepted validation--> USED
          ACTIVE --30 days after purchase--> EXPIRED (computed)
PASS_24H: ACTIVE (no expiry) --first accepted validation--> ACTIVE (expires_at set)
          ACTIVE (expires_at set) --expires_at reached--> EXPIRED (computed)
```

## `outbox_event` (008, reused)

One `TicketValidated` row per accepted attempt, in the same transaction, routing key `ticket.validated.v1`
([contracts/ticket-validated.md](contracts/ticket-validated.md)).

## Read from `core` (not stored)

`ScheduledTrip`: `tripId`, `stops[]` with `stopId`, `scheduledTime`, `dayOffset` — from
`GET /api/v2/lines/{lineId}/timetables` (003), cached by `CoreTripCatalogue` (V-05).
