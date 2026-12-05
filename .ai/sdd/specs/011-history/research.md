# Research — History (011)

Decisions taken while planning. Each names the requirement it serves, the reason and what else was considered.
Proposals by the agent, awaiting review by the student and by the owners of the services touched.

## H-01 Read in place, no history store

- **Decision**: each service answers for the records it owns (TD-02): `ticketing` for tickets, state changes and
  validation attempts; `core` for disruptions and timetable versions; `notification` for subscriptions, processed
  changes and notifications. No new table, no copy, no event consumed for history.
- **Rationale**: every TD-06 kind is already kept without deletion by its owner (006 FR-018, 007, 004 FR-021, 003 and
  Q-06, 009 FR-023). Copying would add a consumer, duplicates to avoid (RNF-05) and a second truth (A-01).
- **Alternatives**: an audit table in `core` fed by the events (one more consumer, events do not cover state changes or
  subscriptions); reading other schemas directly from one service (breaks the ownership rule of TD-02).

## H-02 The web composes the pages

- **Decision**: the staff history page and "my history" call each service through the gateway, one request per part,
  in parallel. A part that fails shows "unavailable" and the others still show (FR-015, RNF-03).
- **Rationale**: same pattern as the existing pages (`/staff/validations`, `/account/tickets`,
  `/account/notifications`); no service depends on another to answer.
- **Alternatives**: an aggregation endpoint in `core` calling the other two (couples availability to `core`, needs
  service-to-service tokens).

## H-03 Reuse before adding

| Need | Existing operation | Action |
|---|---|---|
| Staff validations of one day (FR-001, FR-004) | `GET /api/v1/staff/validations?serviceDate` (007) | **Add** a period version (H-04); keep the day one |
| Staff ticket (FR-005) | `GET /api/v1/staff/tickets/{ticketId}` (007) | **Extend** with price paid and state changes (additive fields) |
| Staff disruptions (FR-006) | `GET /api/v1/disruptions` (004), all, no filter | **Add** optional `from`/`to` (additive) |
| Timetable versions (FR-009) | none | **Add** list and one version (staff) |
| Subscriptions and notifications for staff (FR-007, FR-008) | none (009 O-09) | **Add** counts only (C-02) |
| Passenger tickets with state changes (FR-010) | `GET /api/v1/tickets` (006), no state changes | **Add** `GET /api/v1/history/tickets` |
| Passenger validations (FR-011) | none | **Add** `GET /api/v1/history/validations` |
| Passenger notifications (FR-012) | `GET /api/v1/notifications?before` (009), paged, no age limit, does not mark read | **Reuse**, plus `readAt` (additive) |

Additive fields and optional parameters do not break the web clients of 004, 006, 007 and 009; their owners review the
change (A-04).

## H-04 Period and paging

- **Decision**: staff lists take `from` and `to` service days (inclusive), at most 31 days (A-03); refused with
  `400 INVALID_PARAMETER` otherwise. Pages of 50, newest first, keyset on (time, id) through an opaque `before`
  cursor, as the inbox of 009 does. Totals are for the whole filter.
- **Rationale**: bounded queries meet SC-003 with the existing indexes (`ix_attempt_day` on `service_date`,
  `period_end` on `disruption`); keyset paging stays stable while records are added (spec edge case).
- **Alternatives**: offset paging (shifts when new attempts arrive); no limit (unbounded answers).

## H-05 Passenger validations include refused attempts

- **Decision**: per C-01, `GET /api/v1/history/validations` returns the caller's attempts, accepted and refused, with
  the reason; a refused one is labelled "not a use of the ticket". Selected by `account_id` (the `sub` of the token), so
  another passenger's attempts are never read (FR-014).
- **Index**: `uq_attempt_request (account_id, validation_request_id)` starts with `account_id`, enough for one
  passenger's rows; a new index `(account_id, decided_at DESC)` only if SC-003 fails in the load test.

## H-06 State history of a ticket

- **Decision**: state changes come from `ticket_state_change` (`ACTIVE`, `USED`). `EXPIRED` is not written (006,
  A-06); the answer adds an `EXPIRED` entry at `expires_at` when that is in the past and the ticket was not used.
  The entry carries `derived: true`.
- **Alternatives**: a job writing `EXPIRED` rows (a write the owner did not plan, and a schedule to run).

## H-07 Staff view of notifications: counts only

- **Decision**: per C-02, `notification` answers per processed change: kind (disruption or timetable), its label from
  the stored content, `processedAt`, `notified` and `read` counts; and per target (line, stop, trip): active and
  cancelled subscription counts and creations and cancellations per Lisbon day in the period. No account id leaves the
  service in these answers.
- **Label of a change**: the `content` of any notification of that change (all are equal per change in 009 P-07). A
  change that notified nobody has no content; it is listed as "no passenger affected" with its identifier.
- **Alternatives**: lists of accounts (rejected by C-02).

## H-08 Timetable versions

- **Decision**: `core` lists the versions of a line, direction and kind of day from `timetable_version`, ordered by
  `effective_from`, with `effective_to` and the source columns (nullable since V9); one version is opened with its
  trips and times. Staff only. No author: the table does not record one, and 003 owns it (spec "where recorded").
- **Alternatives**: adding `created_by` to `timetable_version` (a `core` migration owned by 003; not needed by TD-06).

## H-09 Nothing is deleted (FR-016, SC-006)

- **Decision**: one test per service scans its main sources and migrations and fails if a `DELETE` or `TRUNCATE`
  targets a TD-06 table (`validation_attempt`, `ticket`, `ticket_state_change`, `disruption`, `disruption_stop`,
  `timetable_version`, `scheduled_trip`, `scheduled_stop_time`, `subscription`, `processed_change`, `notification`,
  `schedule_change`). Integration tests of this feature check that counts never decrease across the suite.
- **Rationale**: no change to other owners' schemas; detects a future deleting change in review.
- **Alternatives**: database triggers refusing `DELETE` (stronger, but migrations in three schemas owned by others and
  in conflict with `make reset`); revoking rights (TD-02 shares one database user).
- **Found while building (2026-12-05)**: `JdbcTimetableMaintenanceRepository.replaceStopSequence` (003, D-5) deletes
  the `scheduled_stop_time` rows of every version of a direction and re-inserts them remapped, and deletes trips left
  without times. Old versions are therefore not kept "as they were" after a stop-order change (FR-009 holds for
  timetable changes only). 011 did not change 003; the two deletions are listed as known in core's `NoDeletionTest`
  (R-02), for the owner of 003 to decide.

## H-10 Web

- **Decision**: `/staff/history` with tabs Validations, Tickets, Disruptions, Timetables, Notifications; `/account/history`
  with tabs Tickets, Validations, Notifications. Server code calls the services with the session token (as
  `lib/validations-api.ts`, `lib/notifications-api.ts`). Text from the services is rendered as text (no HTML).
- **Navigation**: links from the staff home and the account page. Existing pages stay (A-04).

## H-11 Changes made while building (2026-12-05)

- Records reuse `ValidationDecision` of 007 unchanged; the planned `countsAsUse` field was not added: a refused attempt
  is never a use, and the web says so next to it. The staff ticket answer keeps 007's field names (`ticketId`,
  `attempts`) and adds `name`, `pricePaidCents`, `stateChanges`. The contract was updated.
- `core` and `notification` had no `INVALID_PARAMETER` code (they answer bad parameters with `VALIDATION_FAILED`);
  011 added it to both, for the period and cursor errors, as `ticketing` already had. `core` also gained
  `TIMETABLE_VERSION_NOT_FOUND`.
- `readAt` is left out of a notification while it is unread, so 009's existing answers do not change.
- The staff summary of a change drops `because`, which describes one passenger's subscriptions.
- The web pages call each part as a function, so each tab awaits only its own service.
