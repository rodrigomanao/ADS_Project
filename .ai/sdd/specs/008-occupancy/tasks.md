---
description: "Implementation tasks for occupancy"
---

# Tasks: Occupancy

**Input**: Design documents in `.ai/sdd/specs/008-occupancy/`

**Prerequisites**: `spec.md`, `plan.md`, `research.md`, `data-model.md`, `contracts/`, `quickstart.md`

**Tests**: Included: the spec's success criteria (SC-001 to SC-005) and the plan's validation section require
unit, integration (real PostgreSQL and RabbitMQ), API and web tests. Each test task is written before the code
it checks and must fail first.

**Organization**: By user story, in dependency order. A task is done only when its completion condition was
actually checked (`AGENTS.md`).

## Format: `[ID] [P?] [Story] Description — done when … [requirements]`

- **[P]**: can run in parallel (different files, no dependency on an unfinished task)
- **[Story]**: US1 count, US2 staff, US3 passengers

---

## Phase 1: Setup

**Purpose**: give `ticketing` the database, broker and security it needs (U6 left them as settings only).

- [X] T001 Add to `Backend/services/ticketing/pom.xml` the starters of plan "Technical Context" (jdbc, flyway, `flyway-database-postgresql`, `postgresql`, amqp, `security-oauth2-resource-server`, validation) and, for tests, `spring-boot-testcontainers`, `testcontainers-postgresql`, `testcontainers-rabbitmq`, `testcontainers-junit-jupiter`, `spring-rabbit-test` — done when `./mvnw verify` still passes. [plan] — Done 2026-12-01: in Spring Boot 4.2 the RabbitMQ client is `spring-boot-starter-rabbitmq` (`spring-boot-starter-amqp` is now the generic AMQP 1.0 client); `spring-boot-starter-security-test` and `awaitility` added for tests.
- [X] T002 Configure `Backend/services/ticketing/src/main/resources/application.properties`: datasource with `hikari.schema=ticketing`, Flyway on schema `ticketing` (`create-schemas=true`), RabbitMQ from `SPRING_RABBITMQ_*`, `metro.occupancy.capacity=80`, `metro.jwt.public-key=${METRO_JWT_PUBLIC_KEY:}`, `metro.core.base-url=${CORE_API_URL:http://localhost:8080}` — done when the service starts against `make up` and creates schema `ticketing`. [TD-02; TD-04] — Done 2026-12-01: verified on `make up` (schema `ticketing` created) and by `TicketingApplicationTest`. Retry uses `max-retries=5` (Boot 4.2 ignores `max-attempts`).
- [X] T003 [P] Add `Backend/services/ticketing/src/test/java/metro/ticketing/ContainersSupport.java` (PostgreSQL 17 and RabbitMQ 4.1 Testcontainers shared by the tests, as `core`'s `PostgresTestSupport`) — done when an empty `@SpringBootTest` starts with both containers. [plan Validation] — Done 2026-12-01.
- [X] T004 [P] Add `web`'s `TICKETING_API_URL: http://ticketing:8080` in `infra/dev/compose.yaml` and the local override — done when `docker compose config` shows it for `web`. [plan Web] — Done 2026-12-01 (`make up` passes it to web; the web reached ticketing).

---

## Phase 2: Foundational

**Purpose**: schema, security and event plumbing every story uses. No story starts before this phase is done.

- [X] T005 Write `Backend/services/ticketing/src/main/resources/db/migration/V1__occupancy.sql` with `trip_occupancy`, `counted_validation`, `outbox_event` and their keys and indexes as `data-model.md` — done when Flyway applies it on a fresh database in a test. [data-model] — Done 2026-12-01 (applied by Flyway in tests and on `make up`).
- [X] T006 [P] Add `metro/ticketing/security/SecurityConfig.java`: resource server with `METRO_JWT_PUBLIC_KEY`, validators and profile mapping of `contracts/access-token.md` (005); `/health` and `GET /api/v1/occupancy/levels` public; method security on — done when T007 passes. [FR-010; RNF-11; TD-01] — Done 2026-12-01, with the structured errors and correlation id copied from core (`ApiError`, `ApiErrorHandler`, `CorrelationIdFilter`, `ErrorResponseWriter`) and `PublicKeys` for the PEM.
- [X] T007 [P] Test `metro/ticketing/security/SecurityConfigTest.java`: no token 401, passenger 403, staff 200 on a staff-only test endpoint; `/health` open — done when it passes. [FR-010] — Done 2026-12-01 as `OccupancyControllerTest` (401, 403, foreign token, staff 200 on the real endpoint), `NoPublicKeyTest`, `PublicKeysTest` and `HealthControllerTest` (public `/health`) instead of a test-only endpoint. Corrected 2026-12-02: the "foreign token" case sent the malformed `x.y.z`; it now sends a well-formed staff token signed with another RSA key, and malformed, wrong issuer, wrong audience and expired tokens have their own tests (all 401 `UNAUTHENTICATED`).
- [X] T008 [P] Add `metro/ticketing/events/` — the envelope record (`EventEnvelope`), the `metro.events` topic exchange declaration, JSON (de)serialization of `contracts/events.md` §2 — done when T009 passes. [events.md] — Done 2026-12-01 (`EventEnvelope`, `EventsConfig`: exchange, queue, DLQ, binding, retry policy).
- [X] T009 [P] Test `metro/ticketing/events/EventEnvelopeTest.java`: the `TicketValidated` example of `ticket-validated.md` §3 parses; unknown fields are ignored; a missing required field is rejected — done when it passes. [events.md §2] — Done 2026-12-01.
- [X] T010 Add `metro/ticketing/events/OutboxPublisher.java` (scheduled every second; publishes unpublished `outbox_event` rows in `created_at` order with publisher confirms; sets `published_at`; leaves failures for the next run) — done when T011 passes. [R-03; FR-006] — Done 2026-12-01.
- [~] T011 Test `metro/ticketing/events/OutboxPublisherIT.java` with Testcontainers: a row is published once and marked; with the broker stopped the row stays unpublished and is published after it starts — done when it passes. [SC-004] — Partly done 2026-12-01 as `OutboxPublisherTest` (named `*Test`: the build runs surefire only, as core): a row is published with its id and marked. The broker-stopped case is not automated; on `make up`, validations published while ticketing was stopped were counted after it started (validation.md).

---

## Phase 3: User Story 1 — Count a trip's occupancy (Priority: P1)

**Goal**: every successful validation counts one boarding for its trip and service day, once, and publishes `OccupancyChanged`.

**Independent Test**: publish `TicketValidated` messages (including duplicates) to RabbitMQ and check the counts and the events published (quickstart scenarios 1, 2, 4, 5).

### Tests first

- [X] T012 [P] [US1] Test `metro/ticketing/occupancy/OccupancyLevelTest.java`: 0, 39 → LOW; 40, 68 → MEDIUM; 69, 80, 81 → HIGH with capacity 80 — done when it fails before T015 and passes after. [FR-004; FR-005; SC-003] — Done 2026-12-01.
- [X] T013 [P] [US1] Test `metro/ticketing/occupancy/TicketValidatedFlowIT.java` (Testcontainers): one event → boardings 1 and one `OccupancyChanged` with the fields of `occupancy-changed.md`; the same event 10 times → boardings 1 and one event; two service days are separate; 81 events → 81 of 80, HIGH; an unknown trip is not counted, is logged with its `validationId`, and the next valid event is counted; `core` unavailable → the message is redelivered and counted once `core` answers — done when it fails before T015–T018 and passes after. [FR-001–FR-003; FR-005; FR-006; FR-013; SC-002] — Done 2026-12-01 as `TicketValidatedFlowTest` (all listed cases, plus a malformed message going to the DLQ at once and 6 calls (1 + 5 retries) before the DLQ when core stays down).

### Implementation

- [X] T014 [US1] Add `metro/ticketing/occupancy/TripCatalogue.java`: checks that a trip belongs to the timetable of its line, direction and service day type through `core`'s `GET /api/v2/lines/{lineId}/timetables` (2-second timeout, 10-minute cache; service day type with Sundays and national public holidays as Sunday); `core` unavailable raises a transient error — done when its cases in T013 pass. [FR-013; R-04] — Done 2026-12-01 as `TripCatalogue` (interface) and `CoreTripCatalogue`; the flow test replaces it with a mock; checked against the real core on `make up` (unknown trip not counted, logged with its validationId).
- [X] T015 [US1] Add `metro/ticketing/occupancy/OccupancyLevel.java` (integer arithmetic of `data-model.md`) — done when T012 passes. [FR-004] — Done 2026-12-01.
- [X] T016 [US1] Add `metro/ticketing/occupancy/JdbcOccupancyRepository.java`: insert `counted_validation` with `ON CONFLICT DO NOTHING`; when inserted, upsert `trip_occupancy` returning the new boardings — done when used by T017 and T013 passes. [FR-001; FR-003; data-model] — Done 2026-12-01 as `OccupancyRepository` (JdbcClient).
- [X] T017 [US1] Add `metro/ticketing/occupancy/OccupancyCounter.java`: in one transaction, count (T016) and, if counted, write the `OccupancyChanged` envelope to `outbox_event` — done when T013's duplicate and outbox cases pass. [FR-002; FR-003; FR-006; R-02] — Done 2026-12-01.
- [X] T018 [US1] Add `metro/ticketing/occupancy/TicketValidatedListener.java`: queue `occupancy.ticket-validated` bound to `ticket.validated.v1`, manual acknowledgement after commit, prefetch 10, at most 5 redeliveries then `occupancy.ticket-validated.dlq`; business rejections logged and acknowledged — done when T013 passes. [events.md §3; FR-013] — Done 2026-12-01: acknowledged by the container after the listener returns (auto acknowledgement mode, which acknowledges only on success), prefetch 10, at most 5 retries then the DLQ; malformed messages are not retried.

**Checkpoint**: quickstart scenarios 1, 2, 4 and 5 pass against `make up` with hand-published events.

---

## Phase 4: User Story 2 — Staff consult occupancy (Priority: P1)

**Goal**: staff see every trip of a line, direction and day with boardings, capacity, percentage and level, refreshed within 5 seconds.

**Independent Test**: as staff, open the occupancy page for a day with known validations; publish one more; the page shows it within 5 seconds; a passenger is refused (quickstart scenarios 1, 3, 6).

### Tests first

- [X] T019 [P] [US2] Test `metro/ticketing/occupancy/OccupancyApiIT.java`: `GET /api/v1/occupancy/trips` returns the counted trips of the day, line and direction with `capacity`, `level` and `updatedAt`; 400 for a missing parameter; 401 and 403 for anonymous and passenger — done when it fails before T021 and passes after. [FR-007; FR-010; occupancy-api.md §1] — Done 2026-12-01 as part of `OccupancyControllerTest` (WebMvc, repository mocked) and checked through the gateway on `make up` (staff 200, anonymous 401).
- [X] T020 [P] [US2] Test `Frontend/apps/web/tests/staff-occupancy.test.tsx`: every trip of the timetable is listed in departure order, trips without boardings show 0 of 80 and Low; counts refresh on the polling interval; the page states the boardings-only limitation; an unavailable `ticketing` shows a clear message and keeps the trip list — done when it fails before T023–T024 and passes after. [FR-007–FR-009; FR-012] — Done 2026-12-01 (route and board cases).

### Implementation

- [X] T021 [US2] Add `metro/ticketing/occupancy/OccupancyController.java` `GET /api/v1/occupancy/trips` with `@PreAuthorize("hasRole('STAFF')")` and the structured errors of `conventions.md` — done when T019 passes. [FR-007; FR-010] — Done 2026-12-01.
- [X] T022 [P] [US2] Add `Frontend/apps/web/lib/ticketing-api.ts` with `getOccupancyCounts(token, …)` and `getOccupancyLevels(…)` (1.5-second timeout, no retry, "unavailable" on failure) and its unit test — done when the test passes. [FR-012; occupancy-api.md §3] — Done 2026-12-01 (`tests/ticketing-api.test.ts`).
- [X] T023 [US2] Add `Frontend/apps/web/app/api/staff/occupancy/route.ts` (staff session required; merges `core`'s timetable trips with the counts) — done when its cases in T020 pass. [FR-007; FR-008; FR-010] — Done 2026-12-01; checked on `make up` with a staff session (38 trips, 0/Low for trips without boardings).
- [~] T024 [US2] Add the staff page `Frontend/apps/web/app/staff/occupancy/page.tsx` and its client component (line, direction, day with `Segmented`; one row per trip with time, boardings, capacity, a bar and the level; polling every 3 seconds while visible) and link it from `app/staff/page.tsx` — done when T020 passes and the page is checked at 1440 and 390 px. [FR-007–FR-009] — Built 2026-12-01 and linked from the staff area; web tests pass. **Not yet checked visually at 1440 and 390 px.**

**Checkpoint**: quickstart scenarios 1, 3 and 6 pass.

---

## Phase 5: User Story 3 — Passengers see how full a bus is (Priority: P2)

**Goal**: the stop card's next departures and the planner's journeys show Low/Medium/High, never numbers, and still work without `ticketing`.

**Independent Test**: with known validations, the stop card and the planner show the right level; with `ticketing` stopped they show no level and keep working (quickstart scenarios 7, 8).

### Tests first

- [X] T025 [P] [US3] Test `metro/ticketing/occupancy/OccupancyLevelsApiIT.java`: `GET /api/v1/occupancy/levels` answers every requested trip, LOW for trips without boardings, never a number; public; 400 for more than 50 trips — done when it fails before T027 and passes after. [FR-011; SC-005; occupancy-api.md §2] — Done 2026-12-01 as part of `OccupancyControllerTest` and checked through the gateway on `make up`.
- [X] T026 [P] [US3] Extend `Frontend/apps/web/tests/timetables.test.ts`: `/api/departures` and `/api/journeys` add `level` to each departure or journey leg when `ticketing` answers, omit it when `ticketing` fails or times out, and never include `boardings` — done when it fails before T028 and passes after. [FR-011; FR-012; SC-005] — Done 2026-12-01. Journeys get levels only when the chosen service day is today's (levels exist for dated trips; the planner chooses a day type, not a date).

### Implementation

- [X] T027 [US3] Add `GET /api/v1/occupancy/levels` to `OccupancyController.java` (public; levels only) — done when T025 passes. [FR-011] — Done 2026-12-01.
- [X] T028 [US3] Add levels to `Frontend/apps/web/app/api/departures/route.ts` and `app/api/journeys/route.ts` through `getOccupancyLevels` — done when T026 passes. [FR-011; FR-012] — Done 2026-12-01; checked on `make up` with ticketing stopped (departures 200 in 54 ms, no level).
- [~] T029 [US3] Show the level in `app/StationDepartures.tsx` (next to the time) and in `app/timetables/JourneyPlanner.tsx` (on each journey card), with an accessible text ("Low occupancy") and no label when unknown; the stop card keeps its fixed size — done when checked at 1440 and 390 px and the web tests pass. [FR-011; FR-012] — Built 2026-12-01 (`ui/OccupancyTag.tsx`). **Not yet checked visually at 1440 and 390 px.**

**Checkpoint**: quickstart scenarios 7 and 8 pass.

---

## Phase 6: Polish and cross-cutting validation

- [~] T030 [P] Update `Backend/services/ticketing/README.md` (what it owns now, how to run its tests) and `Documentation/Pipeline.md` if the CI needs Docker for Testcontainers in `ticketing` — done when the CI job "Backend (ticketing)" passes on the pull request. [plan] — README updated 2026-12-01; waits for the CI job on the pull request.
- [ ] T031 Run the eight quickstart scenarios on the development deployment and record what was run and the results in `.ai/sdd/specs/008-occupancy/validation.md` — done when every scenario has a recorded real result (scenarios that need 007 note "with hand-published events"). [SC-001–SC-005] **Partly 2026-12-08** (by the agent; see `validation.md`): scenario 1 with 007's real events passed, 6 partly; 2 to 5, 7, 8 not run.
- [X] T032 Replace the hand-published events with 007's real `TicketValidated` once 007 publishes it, adjusting only the mapping if its final contract differs from the proposal — done when a validation made in 007's validator page appears on the staff page. [U4; depends on 007] — Done 2026-12-07: 007 publishes `TicketValidated` (PR #103) and 008's listener counts it with no mapping change; on `make up`, a validation in `/account/validate` (trip 06:46, line 1) moved that trip on `/staff/occupancy` from 0 to 1 of 80 (`validation.md`).
- [X] T033 Tick 008 in `Documentation/Team-Plan.md` (Spec, Plan, Built, Dev as evidence allows) and update `.ai/sdd/specs/README.md` — done when both match `validation.md`. [AGENTS.md] — Done 2026-12-07: Spec and Built ticked in `Team-Plan.md`; Plan not (approval by every affected owner not recorded) and Dev not (T031); README row updated.

---

## Dependencies

- Phase 1 → Phase 2 → stories. US1 (Phase 3) before US2 and US3, which need counts to show.
- US2 and US3 can proceed in parallel after US1 (different files except `OccupancyController.java`: T021 before T027).
- T032 depends on feature 007 and the U4 agreement on `TicketValidated`; everything else does not.

## Parallel examples

- T003, T004 while T001–T002 are reviewed.
- T006–T009 together in Phase 2.
- In US1, T012 and T013 together; in US2, T019, T020 and T022 together.

## Implementation strategy

MVP = Phases 1–3 (counting with hand-published events, verified by tests) — the core of RF-13. Then US2
(RF-14 for staff), then US3 (RF-14 for passengers). If time runs short, US3 is
the part to cut, and that is recorded in `validation.md`.
