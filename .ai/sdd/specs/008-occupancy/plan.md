# Implementation Plan: Occupancy

**Branch**: `feat/008-occupancy` | **Date**: 2026-12-01 | **Spec**: [spec.md](spec.md)

**Input**: [spec.md](spec.md); contracts [events.md](contracts/events.md), [ticket-validated.md](contracts/ticket-validated.md) (proposal to 007), [occupancy-changed.md](contracts/occupancy-changed.md), [occupancy-api.md](contracts/occupancy-api.md); decisions in [research.md](research.md).

## Summary

`ticketing` counts the boardings of each scheduled trip of a service day from 007's `TicketValidated` events, once per validation, in its own schema, and publishes `OccupancyChanged` through an outbox. It answers two REST operations: a staff-only list of counts, and a public list of levels without numbers. The web shows a staff occupancy page (refreshed every 3 seconds) and adds the level to the stop card's next departures and to the journey planner, and hides it when `ticketing` does not answer.

## Technical Context

**Language/Version**: Java 21, Spring Boot 4.1 (`ticketing`, as `core`); TypeScript, Next.js 16, React 19 (`web`).

**Primary Dependencies**: `ticketing` adds `spring-boot-starter-jdbc`, `spring-boot-starter-flyway`, `flyway-database-postgresql`, `postgresql`, `spring-boot-starter-amqp`, `spring-boot-starter-security-oauth2-resource-server`, `spring-boot-starter-validation`; tests add Testcontainers PostgreSQL and RabbitMQ. No new dependency in `web` or `core`.

**Storage**: the shared PostgreSQL database, schema `ticketing`, migrated by `ticketing`'s Flyway (TD-02). Tables in [data-model.md](data-model.md).

**Messaging**: RabbitMQ of U6; exchange, envelope and semantics as [events.md](contracts/events.md) (U4 proposal).

**Testing**: JUnit 5 with Testcontainers (PostgreSQL 17, RabbitMQ 4.1) for the consumer, the outbox and the API; Vitest for the web routes and components; the 012 end-to-end suite later.

**Target Platform**: the Docker Compose stack of `infra/dev/compose.yaml` on the development and production VMs.

**Project Type**: distributed web application: `ticketing` service, `core` service (read only, for timetables), Next.js `web`.

**Performance Goals**: SC-001: a counted validation visible in the staff view within 5 seconds (3-second refresh + counting under 1 second); passenger level lookups do not slow the stop card or the planner by more than their 1.5-second timeout (TD-05: consultations under 2 seconds).

**Constraints**: idempotent counting under at-least-once delivery (FR-003); passenger pages never show numbers (FR-010, SC-005); `ticketing` down must not break passenger consultations (FR-012, RNF-03); no access to `core`'s tables (TD-02).

**Scale/Scope**: about 1 025 scheduled trips per service day type, 3 lines; one counter row per trip actually validated on a day.

## Constitution Check

### Before Phase 0

| Principle | How this plan meets it |
|---|---|
| §1 Traceable requirements | Every module below names its FR; tasks will name FR and SC. |
| §2 Faithful domain | Occupancy is per scheduled trip of a service day (Q-02), boardings only (TD-04 limitation shown to staff). |
| §3 Distributed system | Counting runs in `ticketing`, fed by an event across a broker; `web` reads it over REST. |
| §4 Reliable interactions | At-least-once with an idempotency table and an outbox; documented contracts (events.md). |
| §5 Contain failures | Passenger pages work without `ticketing`; the consumer resumes from a durable queue. |
| §6 Verify at every level | Unit (levels), integration with real PostgreSQL and RabbitMQ (duplicates, outbox, API), web tests, e2e in 012. |
| §9 Protect data | Staff counts behind `ROLE_STAFF` (JWT verified offline, TD-01); events carry no passenger data. |

Gate: passed. Open dependency: 007's agreement on `TicketValidated` (U4); the plan uses the proposal and changes only the mapping if 007 changes field names.

## Phase 0 — Research Decisions

Summarized from [research.md](research.md):

- **R-01** Counting lives in `ticketing` (same service as 007, as `tech-stack.md` assigns), still fed by the event and not by a call or a shared table, so 007 and 008 stay independent and the event contract is exercised.
- **R-02** Idempotency: table `counted_validation` with `validation_id` as primary key; insert and increment in one transaction; acknowledge after commit.
- **R-03** Publishing: transactional outbox table, drained every second with publisher confirms.
- **R-04** Unknown trips (FR-013): checked against `core`'s public timetable API, cached for 10 minutes per line, direction and service day type; `core` unavailable is a transient failure (retry), not a rejection.
- **R-05** The REST API returns counts (staff) and levels (public); the web merges them with the timetable it already reads from `core`, so `ticketing` never needs departure times.
- **R-06** Freshness: the staff page polls every 3 seconds; no WebSocket or Server-Sent Events.
- **R-07** Until 007 publishes, events are injected by tests and by a documented `rabbitmqadmin` command in [quickstart.md](quickstart.md); no fake validation endpoint is added.

## Phase 1 — Design

### Data and ownership

`ticketing` owns `trip_occupancy`, `counted_validation` and `outbox_event` in schema `ticketing` ([data-model.md](data-model.md)). Timetables and trips stay in `core`; `ticketing` stores the trip identifier, the line and the direction it receives, never copies of `core`'s rows.

### Interfaces

- **Consumed**: `TicketValidated` v1 on queue `occupancy.ticket-validated` ([ticket-validated.md](contracts/ticket-validated.md)).
- **Published**: `OccupancyChanged` v1 ([occupancy-changed.md](contracts/occupancy-changed.md)).
- **REST** ([occupancy-api.md](contracts/occupancy-api.md)), reached by the web server at `http://ticketing:8080` (`TICKETING_API_URL`), and by browsers through the gateway at `/api/ticketing/`:
  - `GET /api/v1/occupancy/trips?serviceDate&lineId&directionId`: staff only, counts of the trips with boardings.
  - `GET /api/v1/occupancy/levels?serviceDate&tripId=…`: public, levels only.
- **Read from `core`**: `GET /api/v2/lines/{lineId}/timetables` (exists, feature 003) for the unknown-trip check.

### Service behaviour (`ticketing`, package `metro.ticketing.occupancy`)

1. `TicketValidatedListener` (Spring AMQP, manual acknowledgement, prefetch 10) parses the envelope; a malformed message is logged and sent to the dead-letter queue.
2. `OccupancyCounter.count(validation)` checks the trip (R-04), then in one transaction: insert into `counted_validation` (`ON CONFLICT DO NOTHING`); if a row was inserted, upsert `trip_occupancy` (`boardings = boardings + 1`, returning the new value) and insert the `OccupancyChanged` event into `outbox_event`. A duplicate does nothing and is acknowledged (FR-003).
3. `OccupancyLevel.of(boardings, capacity)`: `LOW` if boardings × 100 < 50 × capacity, `HIGH` if boardings × 100 > 85 × capacity, otherwise `MEDIUM` (FR-004, integer arithmetic at the boundaries).
4. `OutboxPublisher` (scheduled, every second) publishes unpublished rows in creation order with confirms and marks them published; failures stay for the next run (events.md §3).
5. Capacity: `metro.occupancy.capacity=80` (TD-04; decision 2026-12-01: not editable).
6. Security: the resource server of [access-token.md](../005-accounts-and-access/contracts/access-token.md) with `METRO_JWT_PUBLIC_KEY`; `trips` needs `ROLE_STAFF`, `levels` and `/health` are public.

### Web

- `lib/ticketing-api.ts`: `getOccupancyCounts` (forwards the staff session token) and `getOccupancyLevels`, with a 1.5-second timeout; failures return "unavailable".
- Staff page `app/staff/occupancy/page.tsx` (linked from `app/staff/page.tsx`): line, direction and day choices (the `Segmented` control), one row per trip of the timetable from `core` with departure time, boardings, capacity, a bar and the level; trips without boardings show 0; refreshed every 3 seconds through `app/api/staff/occupancy/route.ts`; a note states the boardings-only limitation (FR-007 to FR-010).
- `/api/departures` and `/api/journeys` ask `getOccupancyLevels` for the trips they return and add `level` when known; the stop card and the journey cards show a small Low/Medium/High label (FR-011); no label when unknown (FR-012).
- `infra/dev/compose.yaml`: `web` gets `TICKETING_API_URL: http://ticketing:8080`.

### Validation

- Unit: `OccupancyLevel` at 39/40 and 68/69 of 80, and above capacity (SC-003, FR-005).
- Integration (Testcontainers PostgreSQL + RabbitMQ): one event counts 1 and publishes one `OccupancyChanged`; the same event 10 times counts 1 and publishes 1 (SC-002); two service days are separate; an unknown trip is not counted and does not block the next event (FR-013); `core` unavailable leads to redelivery, not loss; outbox rows are published after a broker restart (SC-004).
- API: `trips` without token 401, passenger 403, staff 200; `levels` never contains `boardings` (SC-005).
- Web: the staff page lists trips with 0, refreshes, and degrades; departures and journeys carry `level` when available and none when `ticketing` fails (FR-012).
- Quickstart scenarios on the development VM, recorded in `validation.md`.

### Post-design Constitution Check

Still passed. The design adds no synchronous dependency to passenger consultations (levels are optional) and no shared table between services.

## Project Structure

### Documentation

```text
.ai/sdd/specs/008-occupancy/
├── spec.md
├── plan.md            (this file)
├── research.md
├── data-model.md
├── quickstart.md
└── contracts/
    ├── events.md              (U4 proposal: envelope and transport)
    ├── ticket-validated.md    (proposal to 007)
    ├── occupancy-changed.md
    └── occupancy-api.md
```

### Source Code

```text
Backend/services/ticketing/
├── pom.xml                                   (+ jdbc, flyway, postgresql, amqp, resource server, validation; Testcontainers)
├── src/main/resources/application.properties (datasource schema ticketing, Flyway, RabbitMQ, capacity, JWT key)
├── src/main/resources/db/migration/V1__occupancy.sql
└── src/main/java/metro/ticketing/
    ├── security/          (resource server configuration, as core)
    ├── events/            (envelope, exchange declaration, outbox table access and publisher)
    └── occupancy/         (listener, counter, level, trip check client, REST controller, records)

Frontend/apps/web/
├── lib/ticketing-api.ts
├── app/api/staff/occupancy/route.ts
├── app/staff/occupancy/page.tsx (+ its client component)
├── app/api/departures/route.ts, app/api/journeys/route.ts (add levels)
├── app/StationDepartures.tsx, app/timetables/JourneyPlanner.tsx (show levels)
└── tests/occupancy*.test.ts(x)

infra/dev/compose.yaml   (TICKETING_API_URL for web)
```

## Complexity Tracking

| Choice | Why it is needed | Simpler option rejected because |
|---|---|---|
| Outbox table and publisher | Publishing in the same transaction as the count without losing events when the broker is down (events.md §3, SC-004). | Publishing directly after commit loses the event if the process stops in between. |
| Trip check against `core` | FR-013 asks not to count unknown trips. | Trusting the event would count a trip that does not exist on that service day if 007 ever sent one. |
