# Research — Disruptions (004)

Decisions local to this plan, proposed by the agent on 2026-12-02 for the student's and the team's review. Facts about
the code were read on `main` (`0cc4c05`).

## P-01 — Where it lives

- **Decision**: `core`, package `metro.core.disruptions`, migration `V8__disruptions.sql`; events in
  `metro.core.events`.
- **Rationale**: `tech-stack.md` gives disruptions and `DisruptionCreated` to `core`.
- **Constraint found**: several `core` tests run every migration on H2 in PostgreSQL mode, so `V8` uses neither
  `JSONB` nor partial indexes. Concurrency is tested only on PostgreSQL.

## P-02 — Where effects are computed

- **Decision**: `core` computes the effects of one service day in a class without Spring or SQL
  (`DisruptionEffects`) and answers them in one public operation; the web only merges them by `tripId` and `stopId`.
- **Rationale**: one implementation of Q-04 and C-01 to C-04, testable alone; each page needs one extra call.
- **Alternatives**: in the web (business rules outside their owner); inside the timetable answer (breaks the 003
  contract, and the web caches timetables for 10 minutes, which would break FR-017).

## P-03 — Service-day calendar in `core`

- **Decision**: `ServiceDayCalendar` in `core` repeats the rule of `lib/service-day.ts` (national holidays).
- **Rationale**: `core` must know whether a trip runs on a date (FR-006). Today only the web knows it.
- **Risk**: the rule exists twice. Both test suites check the same list of dates.
- **Assumption inherited from 003**: municipal holidays are not included.

## P-04 — Period and time

- **Decision**: requests carry local times without zone (`2026-12-03T10:00`); `core` converts with Europe/Lisbon and
  stores instants. A time inside the spring gap is refused; a repeated autumn time is the first one (A-01).
  Selection compares instants: `start <= scheduled < end`. A trip's scheduled times are its service date plus
  `day_offset` and local time.
- **Trip scope** (A-09): `core` writes the period from the trip: first scheduled time to last one plus one minute.

## P-05 — Safe repetition

- **Decision**: one transaction. (1) Checks that depend only on the content (`400`). (2) Claim: insert
  (`account_id`, `request_id`) with `ON CONFLICT DO NOTHING`; a concurrent request with the same key waits here.
  (3) Not claimed: read the first disruption; same content → return it as it is now, otherwise refuse. (4) Claimed:
  checks that depend on the time or the network (end after now, line, stop and trip exist, trip runs), then insert the
  disruption, its stops and the event. A refusal rolls the claim back, so the key can be used again.
- **Rationale**: with the checks of (4) before the claim, a repetition could be refused because the period ended
  while the first request was still committing. That is the kind of race found by the review of 006 (PR #95).
- **Account**: that the author exists is checked before (2), so a claim never belongs to an unknown account (P-12).
- **Same content**: type, scope, period as sent, delay, trimmed notice, set of stops. The local period is kept as sent
  for this comparison.
- **Alternatives**: unique constraint and insert last (has that race); advisory lock (not available in H2).

## P-06 — Closing

- **Decision**: one conditional update: sets the closure where it is not closed and `period_end` is after now. No row
  changed → read it: already closed → return the first closure; ended → `409 DISRUPTION_ENDED`.
- **Rationale**: the database decides between concurrent closures (FR-009). Closing an ended disruption is refused
  because FR-008 says "before its end".
- **Limitation**: after the end of a line delay, trips it selected stay affected until they finish and it can no
  longer be closed.

## P-07 — Consistent read

- **Decision**: one query per table, without a lock. A disruption and its stops are written in one transaction and
  never change, and the closure is one column update, so a reader sees a whole disruption or none.

## P-08 — `DisruptionCreated`

- **Decision**: outbox table and publisher as in `ticketing` (copied: services share no library), with `payload` as
  text (P-01). Contract: [disruption-created.md](contracts/disruption-created.md). No account data.
- **Decision**: `core` starts and works without the broker: `infra/dev/compose.yaml` gives it the four connection
  variables but no `depends_on: rabbitmq` (O-04). Connection timeout 2 s; the publisher runs outside requests and can be switched
  off by a setting, which the H2 tests use.
- **Finding**: RabbitMQ drops a confirmed message when no queue is bound to its key. Events published before 009
  declares its queue reach nobody (O-08).

## P-09 — Web

- **Decision**: `lib/disruptions-api.ts` (server only), 1.5-second timeout, no retry, no cache for the public effects,
  as 008 does for occupancy; failure gives `null`, and the pages show the schedule plus "Service changes are
  temporarily unknown." Staff calls use `callCoreAsUser`, 5-second timeout.
- **Time**: the effects are asked for in parallel with the timetable, so their timeout is not added to it.
- **Trips for the form**: `GET /api/staff/trips?lineId&serviceDate`, a route of the web server for staff, as 008 does
  for occupancy: the cached timetables of both directions for the category of that date. `core` still judges the trip.
- **Request key**: made on the server with the form; kept while the result is unknown; replaced after a success or
  after `DISRUPTION_REQUEST_REUSED`, which the page explains. Not kept across a reload: the list shows what was recorded.
- **Dates**: effects are asked for today, and for yesterday too in the next departures (A-06). The service accepts only
  those two dates from the public.

## P-10 — Next departures

- **Decision**: a delayed departure is filtered and ordered by its expected time, and shows both (A-10); a cancelled or
  not served one stays, marked, until its scheduled time. The list ends at the third that is not cancelled (A-12).

## P-11 — Stops of the line

- **Decision**: that page has no times, so a stop is marked "Not served" while a diversion of that line or a
  disruption of that stop is active now, with its end. Trip-scoped diversions are not shown there (A-15).
- **Rationale**: Q-04 marks the stop "for its period"; the page shows now.

## P-12 — Access

- **Decision**: only `GET /api/v1/disruptions/effects` is public; the rest has `@PreAuthorize("hasRole('STAFF')")`.
  The author must be an existing account, otherwise `401`, as in 005.
