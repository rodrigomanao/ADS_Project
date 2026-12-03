# Research: Occupancy

Decisions behind [plan.md](plan.md). Each records the choice, why, and what was rejected.

## R-01 Where occupancy is counted

- **Decision**: in `ticketing`, package `metro.ticketing.occupancy`, fed by the `TicketValidated` event even though 007 runs in the same service.
- **Why**: `tech-stack.md` gives tickets, validation and occupancy to `ticketing`; consuming the event keeps 007 and 008 independent (they can be built, tested and deployed separately), exercises the U4 contract, and lets other consumers (011) use the same event.
- **Rejected**: 007 calling the counter directly (couples the two features and hides the contract); a separate occupancy service (one more deployable unit for little gain at this scale).

## R-02 Counting each validation once

- **Decision**: table `counted_validation (validation_id primary key)`; `INSERT … ON CONFLICT DO NOTHING`, and only if a row was inserted, increment `trip_occupancy` and write the outbox row, in the same transaction; acknowledge the message after the commit.
- **Why**: at-least-once delivery means duplicates (events.md §3); the primary key makes the check atomic without locks across rows.
- **Rejected**: deduplicating by `eventId` only (a republished validation could get a new `eventId`); keeping seen identifiers in memory (lost on restart).

## R-03 Publishing `OccupancyChanged`

- **Decision**: transactional outbox: the event row is written with the count; a scheduled publisher sends unpublished rows every second with RabbitMQ publisher confirms and marks them published.
- **Why**: the count and the event cannot diverge; a broker outage delays events but does not lose them (SC-004).
- **Rejected**: publishing inside the listener after commit (lost if the process stops); distributed transactions (not available with RabbitMQ and PostgreSQL in this stack).

## R-04 Checking the trip (FR-013)

- **Decision**: before counting, check that `tripId` is a trip of the timetable of (`lineId`, `directionId`, service day type of `serviceDate`) through `core`'s public `GET /api/v2/lines/{lineId}/timetables`, cached in memory for 10 minutes; service day type by the same rule as the web (Sundays and national public holidays use the Sunday timetable).
- **Why**: `ticketing` must not read `core`'s tables (TD-02); the timetable API exists (003) and is public.
- **Failure handling**: `core` unavailable or timing out (2 seconds) is transient: the message is not acknowledged and is redelivered (up to 5 times, then dead letter, events.md §3); an unknown trip is a business rejection: logged with `validationId` and acknowledged.
- **Resilience of the call (added 2026-12-03, per `tech-stack.md`: timeout, retry and circuit breaker)**: Resilience4j around the call. A passing failure (no answer, timeout, 5xx) is retried once after 200 ms. When half of the last 10 calls (at least 5) fail, the circuit opens: for 30 s `core` is not called and the check fails at once as a transient failure, so RabbitMQ redelivers the message later. Then one trial call decides. A 4xx is an answer, never retried nor counted. The values are in `application.properties` (`metro.core.retry.*`, `metro.core.circuit.*`).
- **Note**: `core` answers for the version effective today; for a past service date with a different timetable version the check may reject a valid trip. Accepted for this delivery (one version exists) and recorded as a limitation.

## R-05 What the API returns and who merges

- **Decision**: `ticketing` returns counts by trip (staff) and levels by trip (public); the web merges them with the timetable it already reads from `core`.
- **Why**: `ticketing` keeps no copy of timetables; passengers never receive numbers (SC-005) because the public operation does not have them.
- **Rejected**: `ticketing` returning full trip lists with times (needs timetable data it does not own).

## R-06 Freshness of the staff view

- **Decision**: the staff page asks for counts every 3 seconds while it is visible (Page Visibility API), through a web route.
- **Why**: meets FR-009 (5 seconds) with plain HTTP; the gateway and the web server need nothing new.
- **Rejected**: Server-Sent Events or WebSockets from `ticketing` (a consumer of `OccupancyChanged` in the web server plus a push channel through the gateway: more moving parts than the requirement needs).

## R-07 Exercising the count before 007 exists

- **Decision**: integration tests publish `TicketValidated` messages to RabbitMQ; the quickstart documents a `rabbitmqadmin` command for a manual demonstration on a local or development stack.
- **Why**: shows the real path (broker → consumer → count → outbox) without adding a fake validation endpoint to the product.
- **Rejected**: a "simulate validation" endpoint (a feature nobody asked for, and a security risk if left on).
