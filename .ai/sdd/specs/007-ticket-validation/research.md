# Research — Ticket Validation (007)

**Date**: 2026-12-04 | **Spec**: [spec.md](spec.md) | **Plan**: [plan.md](plan.md)

Each item: decision, rationale, alternatives. Ids `V-xx` are local to this plan.

## V-01 Where validation lives

- **Decision**: in `ticketing`, new package `metro.ticketing.validation`, migration `V3__validations.sql`.
- **Rationale**: tickets (006) and occupancy (008) already live there (Structure.md §5 item 3, tech-stack.md);
  a validation must change the ticket in the same transaction (FR-006), which needs the same schema owner (TD-02).
- **Alternatives**: a new service — rejected: a cross-service transaction or a saga for one row update, with no
  requirement asking for it.

## V-02 The attempt request

- **Decision**: `POST /api/v1/validations` with `validationRequestId`, `ticketId`, `lineId`, `directionId`, `tripId`,
  `stopId`. The account is the token's subject; the time and the service day are the server's.
- **Rationale**: Q-02 fixes ticket, trip, stop and the client UUID. `core`'s timetable API is addressed by line,
  direction and day type (`GET /api/v2/lines/{lineId}/timetables`), so the trip cannot be checked (C-02) without
  them. The validator page knows them because the passenger chooses line → direction → trip → stop. They are
  checked, not trusted: a trip not in that line and direction is `TRIP_NOT_SCHEDULED`.
- **Alternatives**: only `tripId` and searching every line — rejected: one call to `core` per line on a cache miss,
  against the 1-second target (SC-005).

## V-03 Refusals are decisions, not HTTP errors

- **Decision**: a request that is well-formed and authorised always gets a recorded decision: `201` for a new
  decision (accepted or refused), `200` for a repeated attempt identifier, with `result` `ACCEPTED`/`REFUSED` and
  `reason`. HTTP errors are kept for what is not a decision and is not recorded: `400 VALIDATION_FAILED` (malformed
  body, the "invalid request" reason of FR-002), `401`, `403`, `409 VALIDATION_REQUEST_REUSED`, `503` (data store).
- **Rationale**: FR-004 records refused attempts and FR-005 must return the first decision, refused ones included;
  an error status would make the page treat a valid "ticket expired" as a failure to retry. A malformed request has
  no trustworthy identifiers to record.
- **Alternatives**: `422` per reason — rejected for the reasons above.

## V-04 Order of checks and the call to `core`

- **Decision**: (1) look up the attempt identifier for the account; if found, return it (or `409` if the content
  differs); (2) find the ticket of the account — absent → `TICKET_NOT_FOUND`; (3) ask `core` for the trip, outside
  any database transaction — unavailable → `TRIP_CHECK_UNAVAILABLE`, not in the timetable → `TRIP_NOT_SCHEDULED`,
  stop not on the trip → `STOP_NOT_ON_TRIP`; (4) in one transaction, lock the ticket row (`SELECT … FOR UPDATE`),
  judge `TICKET_USED`, `TICKET_EXPIRED`, `ALREADY_VALIDATED_ON_TRIP` at the server time, write the attempt, update
  the ticket, write the outbox event.
- **Rationale**: the FR-002 order; holding a row lock during an HTTP call would serialise validations behind `core`.
  The ticket state is judged only under the lock, so concurrent attempts behave as if sequential (FR-007).
- **Alternatives**: optimistic version on `ticket` — would work, but a retry loop is more code than one row lock.

## V-05 Trip check reuses 008's call to `core`

- **Decision**: extend `occupancy.TripCatalogue`/`CoreTripCatalogue` with `Optional<ScheduledTrip> trip(lineId,
  directionId, serviceDate, tripId)` returning the trip's stops with `scheduledTime` and `dayOffset`; `exists(...)`
  becomes a call to it. Same cache (10 min), timeout, retry and circuit breaker (`CoreCallPolicy`).
  **Changed while building (2026-12-04)**: the class stays in `metro.ticketing.occupancy` (no move, so 008's code
  and tests keep their package) and validation uses the same instance and settings (2 s timeout, 2 attempts); the
  separate 0.8 s timeout below was not built.
- **Rationale**: one client, one circuit, one cache for `core`'s timetables (tech-stack.md: timeout, retry, circuit
  breaker). With the cache warm, the check costs no network call (SC-005).
- **Alternatives**: a second client in `validation` — rejected: two circuits on the same dependency.
- **Note**: touches 008 code (owner @rodrigomanao); the change keeps `exists` and 008's tests unchanged.
  With a cold cache and `core` slow, one attempt can take up to 2 × 2 s; for validation the timeout is reduced to
  0.8 s and one attempt (configurable `metro.core.validation.*`), so the passenger gets `TRIP_CHECK_UNAVAILABLE` within
  1 second.

## V-06 Current service day (A-07)

- **Decision**: with `now` in `Europe/Lisbon`: if the trip exists in yesterday's timetable with a stop of
  `dayOffset ≥ 1` and `now` is not later than its last stop time, the service day is yesterday; otherwise today.
  The day type uses `ServiceDays.typeOf` (008).
- **Rationale**: a trip after midnight keeps the day it started (008 contract); no other time window is in the spec.
- **Alternatives**: the client sends `serviceDate` — rejected: Q-02 says the time is the server's.

## V-07 Idempotency and concurrency in the database

- **Decision**: `UNIQUE (account_id, validation_request_id)` on `validation_attempt`; partial unique index on
  `(ticket_id, trip_id, service_date) WHERE result = 'ACCEPTED'`; the ticket row lock of V-04. A unique-key race on
  the request identifier returns the stored decision, as 006 does for purchases.
- **Rationale**: FR-005, FR-007, SC-002, SC-003; the database guarantees what the code intends.

## V-08 Ticket update

- **Decision**: single ticket → `status = 'USED'` and a `ticket_state_change` row `USED` (006 data model);
  24-hour pass → `expires_at = decided_at + 24 h` only when `expires_at IS NULL`. `EXPIRED` stays computed (006 P-06).
- **Rationale**: 006 already reserves `USED` and `expires_at` for 007 (006 O-03, A-06 → A-05 here).

## V-09 `TicketValidated`

- **Decision**: 008's proposal, unchanged, becomes the contract ([contracts/ticket-validated.md](contracts/ticket-validated.md));
  written to the existing `outbox_event` in the decision's transaction; `validationId` is the attempt's `id`.
- **Rationale**: 008 already consumes it (A-03); the outbox gives at-least-once delivery with the broker down
  (FR-010, FR-013).

## V-10 Staff consultation

- **Decision**: `GET /api/v1/staff/validations?serviceDate&lineId&tripId&result` (newest first, at most 500 rows,
  totals over all matching rows) and `GET /api/v1/staff/tickets/{ticketId}` (ticket and its attempts). No account
  identifier, name or email in either (A-04).
- **Rationale**: FR-011, FR-012; a day of demonstration traffic fits in one page.
- **Alternatives**: paging — later, if a day exceeds 500 attempts.

## V-11 Web pages

- **Decision** (path changed while building to `/account/validate`, so `proxy.ts` guards it for passengers):
  `/validate` (passenger): own `ACTIVE` tickets from 006, then line, direction, a trip of today from
  `core`'s timetable, and a stop of that trip; shows the decision and its reason in words. The attempt identifier is
  created when the form opens and kept in `sessionStorage` until a decision is shown, as 006's purchase key (P-09).
  `/staff/validations`: day, line, trip, result filters, totals, and a ticket lookup box; linked from `app/staff/page.tsx`.
- **Added after the first build (2026-12-04, PR-2026-12-04-05)**: the open trip card of `/timetables` also offers
  "Use a ticket" on each leg of a trip of today that has not ended: one of the passenger's active tickets, validated
  on that trip at the stop where the leg boards. The same request and attempt handling as `/account/validate` (shared
  hook `useValidation`); no new rule and no API change. A visitor is asked to sign in; staff see nothing. On a trip
  with a change, the card repeats Q-01: a single ticket is for one trip, so the second bus needs another ticket or a pass.
- **Added (2026-12-04, PR-2026-12-04-06)**: "Quick use" in the map's stop card: one button validates the passenger's
  ticket on the next departure listed for that stop (the first one neither cancelled nor skipping the stop), at that
  stop. With several active tickets, a list picks which one (the first by default); nothing is chosen for the
  passenger beyond that. Same request and attempt handling (`useValidation`); `ticketing` decides. Favourite stops,
  mentioned with it, are not part of 007 and were not built.
- **Rationale**: Q-02 (a page stands in for the device), C-01, RF-12.

## V-12 Observability

- **Decision**: one log line per decision (attempt id, result, reason, correlation id; no account id); the existing
  correlation id filter. **Changed while building**: no counter, because `ticketing` has no Micrometer dependency and
  the plan adds none; 013 can count the log lines.
- **Rationale**: principles VII; 013 can alert on a rise of `TRIP_CHECK_UNAVAILABLE`.
