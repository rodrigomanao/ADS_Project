# Tasks: Ticket Validation (007)

**Input**: [plan.md](plan.md), [spec.md](spec.md), [research.md](research.md), [data-model.md](data-model.md),
[contracts/](contracts/), [quickstart.md](quickstart.md)

**Tests**: included — the spec's success criteria (SC-001 to SC-004, SC-006) and quickstart require repetition,
concurrency, boundary and access tests.

**Paths**: `ticketing` = `Backend/services/ticketing`; `web` = `Frontend/apps/web`.

**Changes to the plan made while generating tasks (2026-12-04)**, recorded in research.md:
- V-05: `CoreTripCatalogue` stays in `metro.ticketing.occupancy` (smaller change, 008 tests untouched); validation
  uses the same instance, timeout, retry and circuit breaker (no separate 0.8 s timeout).
- V-11: the validator page is `/account/validate`, so `proxy.ts` already guards it for passengers.
- V-12: no metric counter (no Micrometer dependency in `ticketing`); one log line per decision only.

## Phase 1: Setup

- [x] T001 Create migration `ticketing/src/main/resources/db/migration/V3__validations.sql` with table `validation_attempt` exactly as data-model.md: `id` UUID PK; `account_id` UUID not null; `validation_request_id` UUID not null; `ticket_id` UUID not null (no FK); `ticket_type` VARCHAR(20) null; `line_id`, `direction_id`, `trip_id`, `stop_id` VARCHAR(255) not null; `service_date` DATE not null; `result` VARCHAR(10) `ACCEPTED`/`REFUSED`; `reason` VARCHAR(40) "Null if and only if `ACCEPTED`"; `decided_at` TIMESTAMPTZ not null; `ck_attempt_reason`, `uq_attempt_request (account_id, validation_request_id)`, partial unique `uq_accepted_on_trip (ticket_id, trip_id, service_date) WHERE result = 'ACCEPTED'`, `ix_attempt_day`, `ix_attempt_ticket`
- [x] T002 [P] Add error codes `TICKET_NOT_FOUND` (404) and `VALIDATION_REQUEST_REUSED` (409) in `ticketing/src/main/java/metro/ticketing/security/ErrorCode.java`

## Phase 2: Foundational

- [x] T003 Extend `TripCatalogue` with `Optional<ScheduledTrip> trip(lineId, directionId, serviceDate, tripId)` (stops with `stopId`, `scheduledTime`, `dayOffset`) and make `exists` use it; cache whole trips in `ticketing/src/main/java/metro/ticketing/occupancy/CoreTripCatalogue.java` (V-05)
- [x] T004 Add `findOwned(ticketId, accountId)`, `findById`, `lock(ticketId)` (`SELECT … FOR UPDATE`), `markUsed(id, at)` (status `USED` + `ticket_state_change` row) and `startPass(id, expiresAt)` (only when `expires_at IS NULL`) in `ticketing/src/main/java/metro/ticketing/tickets/TicketRepository.java` (V-08)
- [x] T005 [P] Create `Reason`, `Attempt` and `ValidationRepository` (find by request, insert `ON CONFLICT (account_id, validation_request_id) DO NOTHING`, accepted-on-trip, day activity with filters and totals, attempts of a ticket) in `ticketing/src/main/java/metro/ticketing/validation/`

## Phase 3: User Story 1 — A ticket is validated when boarding (P1) — MVP

**Independent test**: buy a single ticket and a pass, validate each, repeat attempts; decisions as US1 scenarios.

- [x] T006 [US1] Implement `ServiceDayResolver` (V-06: Europe/Lisbon; yesterday's trip with `dayOffset ≥ 1` until its last stop time, else today) in `ticketing/src/main/java/metro/ticketing/validation/ServiceDayResolver.java`
- [x] T007 [US1] Implement `ValidationService` (V-04 order; `core` asked outside the transaction; ticket locked while judging; FR-005 repeat/reuse; FR-006 ticket update; one log line per decision) in `ticketing/src/main/java/metro/ticketing/validation/ValidationService.java`
- [x] T008 [US1] Implement `POST /api/v1/validations` (passenger only; `201` new decision, `200` repeat) with `ValidationRequest` (`@NotNull` UUIDs, `@NotBlank @Size(max = 255)` strings) and `ValidationDecision` in `ticketing/src/main/java/metro/ticketing/validation/ValidationController.java`
- [x] T009 [P] [US1] Unit tests of `ServiceDayResolver` in `ticketing/src/test/java/metro/ticketing/validation/ServiceDayResolverTest.java`
- [x] T010 [US1] Integration tests (PostgreSQL, `TripCatalogue` mocked, clock fixed): each reason and its order, expiry at the exact instant, pass 24 h, same trip twice, repeat 2 and 10 times in sequence and at once, reused identifier → 409, 10 concurrent attempts on one single ticket → one accepted, `core` unavailable → ticket unchanged, in `ticketing/src/test/java/metro/ticketing/validation/ValidationFlowTest.java`
- [x] T011 [P] [US1] Web MVC access tests (visitor 401, staff 403, malformed 400) in `ticketing/src/test/java/metro/ticketing/validation/ValidationControllerTest.java`

## Phase 4: User Story 2 — Successful validations are announced (P1)

**Independent test**: accepted validations produce one `TicketValidated` each; refused and repeats none; 008 counts them.

- [x] T012 [US2] Write `TicketValidated` (fields of contracts/ticket-validated.md, routing key `ticket.validated.v1`) to the outbox in the accepting transaction in `ValidationService.java`
- [x] T013 [US2] Test: event fields; none for refused or repeated attempts; occupancy of the trip grows by one per accepted validation (008 listener) in `ticketing/src/test/java/metro/ticketing/validation/ValidationFlowTest.java` (same Spring context as T010)

## Phase 5: User Story 3 — Staff consult usage and activity (P2)

**Independent test**: as staff, the day's attempts appear once with totals and filters; a ticket shows its attempts.

- [x] T014 [US3] Implement `GET /api/v1/staff/validations` (≤ 500 rows, totals, `truncated`) and `GET /api/v1/staff/tickets/{ticketId}` in `ticketing/src/main/java/metro/ticketing/validation/StaffValidationController.java`
- [x] T015 [US3] Tests of both staff operations, filters and access in `ticketing/src/test/java/metro/ticketing/validation/StaffValidationTest.java`

## Phase 6: Web pages

- [x] T016 [P] [US1] `web/lib/validations-api.ts`: `validateTicket`, `listValidationActivity`, `getTicketUsage`, with type guards and the 5 s timeout of `tickets-api.ts`
- [x] T017 [US1] Validator page `web/app/account/validate/` (own `ACTIVE` tickets, line, direction, today's trip and stop from `core`; attempt id from the server, kept in `sessionStorage` until decided; decision and reason in words); link "Validate" on `web/app/account/tickets/page.tsx`
- [x] T018 [US3] Staff page `web/app/staff/validations/` (day, line, trip, result filters; totals; ticket lookup) and link from `web/app/staff/page.tsx`
- [x] T019 [P] Vitest tests in `web/tests/validations-api.test.ts`, `web/tests/validate.test.tsx`, `web/tests/staff-validations.test.tsx`

## Phase 7: Polish

- [x] T020 Run `./mvnw verify` in `ticketing` and `npm run lint`, `npm run typecheck`, `npm test`, `npm run build` in `web`; record the results in `validation.md`
- [x] T021 Update research.md (V-05, V-11, V-12 changes), the specs README and the prompt log
- [x] T023 [US1] "Use a ticket" on each leg of an open trip card of `web/app/timetables/JourneyPlanner.tsx` (`UseTicket.tsx`; passengers, today's trips not yet ended; boarding stop of the leg); attempt handling moved to the shared hook `web/app/account/validate/useValidation.ts`; tests in `web/tests/use-ticket.test.tsx` (V-11, added 2026-12-04)
- [x] T024 [US1] "Quick use" on the next departure in the map's stop card (`web/app/QuickUse.tsx`, `StationDepartures` prop `quickUse`, server action `loadViewer` shared with `/timetables`); tests in `web/tests/quick-use.test.tsx` (V-11, added 2026-12-04)
- [ ] T022 Run quickstart scenarios on `make up` and the development deployment (not done by the agent unless recorded in `validation.md`) **Partly 2026-12-08** (by the agent; see `validation.md`): on the development deployment scenarios 1, 2, 3, 5, 6, 9 passed; 4, 7, 8, 10 not run.

## Dependencies

T001–T002 → T003–T005 → US1 (T006–T011) → US2 (T012–T013) → US3 (T014–T015) → web (T016–T019) → T020–T022.
US3 only needs T001, T005. Web pages need their API operations.

## Parallel examples

- T002 with T001; T005 with T003 and T004.
- T009 and T011 while T010 is written; T016 with T014.

## Implementation strategy

MVP = US1 + US2 (validation and its event, which also feeds 008's occupancy). Then US3 and the pages.
