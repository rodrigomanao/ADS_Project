# Tasks — Disruptions (004)

**Input**: [spec.md](spec.md), [plan.md](plan.md), [research.md](research.md), [data-model.md](data-model.md),
[contracts/](contracts/), [quickstart.md](quickstart.md)
**Status**: `[x]` = done **and** its completion condition was checked; `[~]` = done but not checked yet (reason
given); `[ ]` = not done.
**Format**: `- [ ] T### [P?] [US#] Action in path — completion condition [ids]`. `[P]` = can run in parallel with the
other `[P]` tasks of the same phase.
**Tests**: required (constitution V). Each test is written right before the task that makes it pass, and seen
failing (a compilation error for a class that does not exist yet counts). Java tests are not written ahead of other
tasks: one that does not compile stops every test of `core`.
**Paths**: `C/` = `Backend/services/core/src/main/java/metro/core/`, `CT/` =
`Backend/services/core/src/test/java/metro/core/`, `W/` = `Frontend/apps/web/`. Test classes are named `*Test`.

## Phase 1 — Setup

- [x] T001 Run `./mvnw verify` in `Backend/services/core` and `npm ci --ignore-scripts`, lint, typecheck, test and build in `Frontend/apps/web` on branch `004-disruptions` before any code — the results (the baseline) are recorded in `.ai/sdd/specs/004-disruptions/validation.md`. **Done 2026-12-02**: core 87 tests, web 77 tests, both green; see `validation.md`.
- [ ] T002 [P] Show `spec.md`, `plan.md` and `contracts/` to the affected owners and record answers to O-01 to O-08, and the review of `V8` by @hramos08, in `.ai/sdd/specs/004-disruptions/plan.md` — each has a recorded answer or an assumption labelled as such. Does not block the code (deviation and risk recorded in `plan.md`); it blocks the merge. [O-01 to O-08; C-01 to C-04; A-01 to A-15]

## Phase 2 — Foundation (blocks every story)

- [x] T003 Write `CT/disruptions/DisruptionMigrationTest.java` (PostgreSQL) for `V8`: every check of `data-model.md` refuses its wrong value (type, scope, fields that do not belong, delay 0 and 181, empty and 501-character notice, end not after start, half a closure, unknown line, trip, stop or account, repeated claim) and accepts one valid row of each type and scope — seen failing before T004. [FR-001 to FR-005; FR-008; FR-021] **Done 2026-12-02**: 46 cases seen failing (43 failures, 3 errors: no tables).
- [x] T004 Create `Backend/services/core/src/main/resources/db/migration/V8__disruptions.sql` with the tables of `data-model.md`: `disruption` (`type` "`DELAY`, `CANCELLATION`, `DIVERSION` or `STOP`"; `scope` "`LINE`, `TRIP` or `STOP`; `STOP` if and only if `type` is `STOP`"; `service_date` "required only for `TRIP`"; `period_end > period_start`; `delay_minutes` "1 to 180, required only for `DELAY`"; `notice` "1 to 500 characters after trimming; required for `DIVERSION`"; `closed_by`, `closed_at` "both empty or both set"), `disruption_stop`, `disruption_request` and `outbox_event` ("`payload` (text)") — T003 passes and the existing H2 tests still pass. [FR-001 to FR-005; FR-021; P-01] **Done 2026-12-02**: 46 cases pass on PostgreSQL, the H2 tests still pass; `CoreApplicationStartupTest` now expects version 8, as earlier migrations did.
- [x] T005 Extend `C/security/ErrorCode.java`, `ApiException.java` and `ApiErrorHandler.java` with `DISRUPTION_NOT_FOUND` (404), `DISRUPTION_REQUEST_REUSED` and `DISRUPTION_ENDED` (409), and `VALIDATION_FAILED` with `fieldErrors` raised by a service or by a value of the wrong type, with cases first in `CT/security/ApiErrorHandlerTest.java` — body, status and correlation id per code; a value is never echoed; existing answers unchanged. [FR-006; disruptions-api.yaml] **Done 2026-12-02**: 7 cases seen failing by behaviour, the three new codes by compilation; 16 pass. A missing query parameter keeps its existing answer (`BAD_REQUEST`), so it is not a `VALIDATION_FAILED`; a decimal for an integer is now refused (`accept-float-as-int=false`).
- [x] T006 [P] Write `CT/disruptions/ServiceDayCalendarTest.java` (weekday, Saturday, Sunday, every fixed holiday, Good Friday, Easter, Corpus Christi of 2026 and 2027) and then `C/disruptions/ServiceDayCalendar.java`; add the same dates to `W/tests/timetables.test.ts` — the Java test is seen failing first; both pass with the same list. [FR-006; P-03] **Done 2026-12-02**: 34 dates seen failing in Java, then pass in Java and in the web (the web rule already existed and did not change).
- [x] T007 [P] Write `CT/disruptions/NetworkTimeTest.java` (normal time, spring gap refused, repeated autumn time is the first, service date with `day_offset`) and then `C/disruptions/NetworkTime.java` — seen failing first, then passes. [FR-004; A-01; A-02; P-04] **Done 2026-12-02**: 17 cases seen failing; 3 more, after the code, for trips that run through a clock change; 20 pass.
- [x] T008 [P] Write `CT/disruptions/ServiceDayTripsTest.java` (PostgreSQL, official seed): the trips of a date come from the version and category that apply; a trip of another category or version does not run; line, direction and scheduled instants are right, after midnight too — and then `C/disruptions/ServiceDayTrips.java`, which reads the tables of 003 — seen failing first, then passes. Depends on T006, T007. [FR-003; FR-006] **Done 2026-12-02**: 14 cases, 11 seen failing against an empty class (the other 3 expect no trip); 14 pass.

## Phase 3 — US1: Staff create and close disruptions (P1)

**Goal**: staff record, close and list disruptions, once per request key.
**Independent test**: record one of each type, close one, find all listed with the right state.

- [x] T009 [US1] Write `CT/disruptions/CreateDisruptionTest.java` (PostgreSQL, clock under test): one of each type and scope stored as in `data-model.md`; trip period from the trip (A-09); period started in the past accepted; each wrong value of FR-002 to FR-006 gives its field, and nothing is stored; one `outbox_event` per disruption with exactly the fields of `disruption-created.md` and no account data; nothing for a refusal — seen failing before T010. [FR-001 to FR-006; FR-018; SC-004] **Done 2026-12-02**: did not compile before T010 (no classes); 70 cases pass.
- [x] T010 [US1] Implement `Disruption`, `NewDisruption`, `DisruptionRepository`, `DisruptionService` in `C/disruptions/` and `OutboxRepository` in `C/events/`, in one transaction with an injected clock, without the request claim, which comes in T038 — T009 passes. Depends on T004, T005, T008. [FR-001 to FR-006; FR-018; P-04; P-08] **Done 2026-12-02**: the 70 cases of T009 pass.
- [x] T011 [US1] Write `CT/disruptions/CreateRepetitionTest.java` (PostgreSQL): 2 and 10 repetitions, in sequence and at once → one disruption, one event, same id; other content (each field) → `DISRUPTION_REQUEST_REUSED`; same stops in another order and untrimmed notice count as the same content; same key of another account → its own; repetition after the period ended, after a closure and after the trip's timetable version ended → the first one, in its current state; **interleaved**, with the first transaction held open by the test: a repetition waits, and after the clock passes the period end it still gets the first one; the first rolls back → the waiting one is judged by itself; a closure between → closed one returned; a refused key can be used again — seen failing before T038. [FR-007; SC-002; P-05] **Done 2026-12-02**: 28 cases, 26 seen failing before T038; 28 pass.
- [x] T038 [US1] Add the claim and the steps of P-05, with the account check before it, to `C/disruptions/DisruptionService.java` and `DisruptionRepository.java` — T011 passes and T009 still passes. Depends on T010, T011. [FR-007; P-05] **Done 2026-12-02**: T011 28 and T009 70 pass.
- [x] T012 [US1] Write `CT/disruptions/CloseDisruptionTest.java` (PostgreSQL): close upcoming and active; repeated and 10 at once by different accounts → one closure, all answers the same; just before and exactly at the end; ended → `DISRUPTION_ENDED`; closed and later past its end → first closure; unknown → `DISRUPTION_NOT_FOUND`; no event; nothing deleted; the list has every state, newest first, with the names of author and closer — seen failing before T013. [FR-008; FR-009; FR-021; SC-003] **Done 2026-12-02**: 9 cases, 8 seen failing against an empty method; 9 pass.
- [x] T013 [US1] Implement closing and listing (all states, newest first, names of author and closer) in `C/disruptions/DisruptionService.java` and `DisruptionRepository.java` — T012 passes. Depends on T038. [FR-008; FR-009; FR-021; P-06] **Done 2026-12-02**: the 9 cases of T012 pass.
- [x] T014 [US1] Write `CT/disruptions/DisruptionControllerTest.java`: status and body of each operation of `disruptions-api.yaml`; no token, expired and foreign-key token → 401; passenger → 403; token of an account that does not exist → 401; malformed JSON, decimals in `delayMinutes`, bad dates and unknown enum → `400` per field — seen failing before T015. [FR-006; FR-011; SC-005; P-12] **Done 2026-12-02**: 33 cases seen failing (no endpoint). With the controller they showed two defects, both fixed: a number was accepted as type or scope, and a time with a zone or an instant was read as Lisbon time. 33 pass.
- [x] T015 [US1] Implement `C/disruptions/DisruptionController.java` with `@PreAuthorize("hasRole('STAFF')")` — T014 passes. Depends on T005, T013. [FR-011; P-12] **Done 2026-12-02**: the 33 cases of T014 pass. `fail-on-numbers-for-enums` is set for all of `core`.
- [x] T016 [P] [US1] Write `W/tests/disruptions-api.test.ts` for staff calls (bearer token, 5 seconds, no retry, each error of the contract, 401 → expired session, unavailable) and then `W/lib/disruptions-api.ts` (staff part) — seen failing first, then passes. [FR-006; FR-011; P-09] **Done 2026-12-02**: seen failing (no module); 15 pass.
- [x] T017 [US1] Write `W/tests/staff-disruptions.test.tsx`: fields shown per type and scope; trips of the chosen line and date; field errors next to fields with the values kept; lost answer keeps the key and says so; success gives a new key; `DISRUPTION_REQUEST_REUSED` explains and gives a new key; list with state, notice as text, author and closure; close, repeated close and `DISRUPTION_ENDED`; `core` unavailable; no `crypto.randomUUID()` in the browser; the trips route answers staff only, both directions, and unavailability as such — seen failing before T018. [FR-001 to FR-011; FR-021; P-09] **Done 2026-12-02**: seen failing (no module); 29 cases, of which 2 were added, and seen failing, after the gateway test of T018.
- [x] T018 [US1] Create `W/app/staff/disruptions/` (`page.tsx`, `DisruptionForm.tsx`, `actions.ts`, `state.ts`) and `W/app/api/staff/trips/route.ts`, link it from `W/app/staff/page.tsx` and style it in `W/app/globals.css` — T017 passes. Depends on T016; contract of T015. [FR-001 to FR-011; FR-021; P-09] **Done 2026-12-02**: 29 cases of T017 pass, and the forms were used through the gateway on port 80 (`validation.md`). Also `CloseForm.tsx`, not in the list above.

**Checkpoint**: part 1 of the plan can be shown.

## Phase 4 — US2: Passenger sees the effect on the service (P1)

**Goal**: timetables, stops, next departures and journeys show Q-04 and C-01 to C-04.
**Independent test**: one disruption of each type; compare affected and unaffected lines, stops and trips.

- [x] T019 [US2] Write `CT/disruptions/DisruptionEffectsTest.java` (no Spring, no database): every row of the effects table of `data-model.md`, at the first instant, just before the end and at the end; trip already running before a line period; trip after midnight; both directions; another line sharing stops; clock changes; closed has no effect; ended still affects the trips it selected; C-04 combinations; a call not served has no expected time (A-14); a period that selects nothing (A-11) — seen failing before T020. [FR-002; FR-003; FR-008; FR-012 to FR-016; SC-001] **Done 2026-12-02**: did not compile before T020 (no class); 28 cases pass.
- [x] T020 [US2] Implement `C/disruptions/DisruptionEffects.java` — T019 passes. Depends on T008, T010. [FR-003; FR-012 to FR-016; P-02] **Done 2026-12-02**: the 28 cases of T019 pass.
- [x] T021 [US2] Write `CT/disruptions/EffectsControllerTest.java` (PostgreSQL): public answer of `disruptions-api.yaml` without staff data; today and yesterday accepted, other dates and malformed ones `400`; stops active now (P-11), none for yesterday; a creation or closure is in the next answer; **interleaved** with 10 creations and closures at once, every answer holds whole disruptions only; no effects → empty lists; database failure → `503`, and the timetable operation still answers when only the disruption tables fail — seen failing before T022. [FR-011; FR-015; FR-017; FR-019; SC-007; P-07] **Done 2026-12-02**: 20 cases, 18 seen failing (no public operation); with the code, one case failed because its own check found "relation" in `correlationId`; the case now looks for the table name. 20 pass.
- [x] T022 [US2] Implement `GET /api/v1/disruptions/effects` in `C/disruptions/EffectsController.java` and make only it public in `C/security/SecurityConfig.java` — T021 passes; the staff operations still refuse visitors. Depends on T015, T020. [FR-011; FR-017; P-12] **Done 2026-12-02**: the 20 cases of T021 and the 33 of T014 pass. A malformed date is refused per field; a missing one keeps the existing `BAD_REQUEST`.
- [x] T023 [P] [US2] Write the public part of `W/tests/disruptions-api.test.ts` (1.5 seconds, no retry, not cached, malformed answer and failure → `null`) and then the effects call of `W/lib/disruptions-api.ts` — seen failing first, then passes. [FR-017; FR-019; P-09] **Done 2026-12-02**: 13 cases seen failing; 28 of the file pass. The types and the joining of effects with trips are in `W/lib/disruption-effects.ts`, not in the list above.
- [x] T024 [US2] Write `W/tests/disruption-marks.test.tsx` and then `W/app/ui/DisruptionMarks.tsx` (scheduled and expected time, "Cancelled", "Not served", notices as text, "Service changes are temporarily unknown.") — seen failing first, then passes. Depends on T023. [FR-012 to FR-016; FR-019; RNF-18] **Done 2026-12-02**: seen failing (no module); 8 cases pass.
- [x] T025 [US2] Extend `W/tests/timetable.test.tsx` and `W/tests/ordered-stops.test.tsx`, then `W/app/lines/[lineId]/timetables/page.tsx`, `W/app/LineTimetableView.tsx`, `W/app/lines/[lineId]/stops/page.tsx` and `W/app/LineStopsView.tsx`: marks only when the category is today's (A-06); stops active now; `null` effects → schedule and warning — seen failing first, then passes. Depends on T024. [FR-012 to FR-017; FR-019] **Done 2026-12-02**: 6 cases seen failing; all pass. The stops of a line without directions are marked too.
- [x] T026 [US2] Extend `W/tests/timetables.test.ts`, then `W/lib/departures.ts`, `W/app/api/departures/route.ts` and `W/app/StationDepartures.tsx`: today and yesterday; a delayed departure kept and ordered by its expected time (A-10); cancelled and not served kept until the scheduled time; three not cancelled plus the cancelled among them (A-12); effects asked for in parallel; expected time past midnight; timetable from the cache but effects not; `null` → warning — seen failing first, then passes. Depends on T024. [FR-012 to FR-017; FR-019; P-10] **Done 2026-12-02**: 8 cases of the list and the route and 2 of the card (`W/tests/disruption-views.test.tsx`) seen failing; all pass.
- [x] T027 [US2] Extend `W/tests/timetables.test.ts`, then `W/app/api/journeys/route.ts`, `W/lib/journeys.ts` (types only) and `W/app/timetables/JourneyPlanner.tsx`: the same journeys with and without effects (C-03); marked legs and stops; only today's category; `null` → warning — seen failing first, then passes. Depends on T024, T026. [FR-012 to FR-016; FR-019; FR-020] **Done 2026-12-02**: 3 cases of the route and 4 of the planner (`W/tests/disruption-views.test.tsx`) seen failing; all pass. A leg with a stop not served is shown unfolded.

**Checkpoint**: part 2 of the plan can be shown.

## Phase 5 — US3: A new disruption is announced (P1)

**Goal**: every recorded disruption reaches the event channel, once or more, never zero times.
**Independent test**: create with the broker up and down; compare recorded and announced.

- [ ] T028 [US3] Add `spring-boot-starter-rabbitmq` and `testcontainers-rabbitmq` to `Backend/services/core/pom.xml` and the RabbitMQ settings to `Backend/services/core/src/main/resources/application.properties` (confirms, 2-second connection timeout, outbox interval, and a setting that switches the publisher off, used by the H2 tests) — `./mvnw verify` passes with no broker running. [P-08]
- [ ] T029 [US3] Write `CT/events/OutboxPublisherTest.java` (PostgreSQL and RabbitMQ): envelope, key, persistence, `message_id` and type; pending events in order; marked only after the confirm; broker stopped → creation works, event published once it returns; failure after the confirm and before the mark → same `eventId` again; `core` starts with no broker; publisher running at once with creations, closures and a rolled-back creation → exactly the recorded ones — seen failing before T030. [FR-018; FR-019; SC-004]
- [ ] T030 [US3] Implement `C/events/EventsConfig.java` (exchange `metro.events`, key of `disruption-created.md`, scheduling) and `OutboxPublisher.java` — T029 passes. Depends on T010, T028. [FR-018; P-08]
- [ ] T031 [US3] Give `core` the four `SPRING_RABBITMQ_*` variables in `infra/dev/compose.yaml`, without `depends_on: rabbitmq` — `docker compose config` is valid and, in a throw-away local stack, `core` publishes, and starts with the broker stopped. To be reviewed by @rodrigomanao. Depends on T030. [O-04; P-08]

**Checkpoint**: part 3 of the plan can be shown.

## Phase 6 — Integration and validation

- [ ] T032 [P] Update `Backend/services/core/README.md` (what it owns now, operations, event) — matches the contracts. [P-01]
- [ ] T033 Run `./mvnw verify` in `Backend/services/core` and lint, typecheck, test and build in `Frontend/apps/web`, and search the output for passwords, tokens and keys — all pass, zero matches, results in `.ai/sdd/specs/004-disruptions/validation.md`. Depends on the stories included. [SC-001 to SC-007; RNF-11]
- [ ] T034 Run quickstart scenarios 1 to 11 on a throw-away local stack, the forms through the gateway with `GATEWAY_PORT=80`, and record each result, including what was not run and the measured time of 20 effects answers with a whole line disrupted, in `.ai/sdd/specs/004-disruptions/validation.md` — every scenario has a recorded result. Depends on T033. [SC-001 to SC-007]
- [ ] T035 Merge `main`, check that no other branch took `V8`, run gitleaks 8.24.3 (Docker) over the commits of the branch and `.github/scripts/check-workflows.sh`, and update `Documentation/Registo-de-Prompts.md` and the status in `.ai/sdd/specs/README.md` — zero findings, results recorded; done before the pull request is proposed. Depends on T034. [RNF-11]
- [ ] T036 Hand SC-008 and the Playwright test of the passenger journey to @hramos08 (012) and O-02, O-07, O-08 to the owner of 009 — recorded in `.ai/sdd/specs/004-disruptions/validation.md` with the date and where it was said. [SC-008]
- [ ] T037 After the merge, verify scenarios 1, 4 and 7 on the development deployment, with run and commit — recorded in `.ai/sdd/specs/004-disruptions/validation.md`; the boxes of `Documentation/Team-Plan.md` are ticked only then. Depends on T035 and the merge. [constitution II, VI]

## Dependencies and execution order

```text
T001 → T003 → T004 ─┐
T005, T006, T007 ───┼→ T008 → T009 → T010 → T011 → T038 → T012 → T013 → T014 → T015 → T017 → T018   (US1)
                    │                  └→ T019 → T020 → T021 → T022 → T025, T026 → T027       (US2)
                    │                  └→ T028 → T029 → T030 → T031                           (US3)
                                                             then T032 → T033 → T034 → T035 → T037
```

- US2 needs the disruptions of T010, and T022 the controller rules of T015. US3 needs only T010: the event is already in
  the outbox, so part 3 can be late without losing events.
- `[P]` examples: T006 with T007; T016 with T014; T023 with T021 (contract only). T025 and T026 touch different files.
- T005 and T022 change files of 005; T018 changes files of PR #97: merge `main` when it lands.

## Implementation strategy

1. **MVP**: phases 1 to 3 (record, close, list). Stop and review.
2. Phase 4 (passenger). Stop and review: with it, RF-05 to RF-07 can be shown.
3. Phase 5 (announcement). Stop and review.
4. Phase 6. What is not done by 2026-12-04 is reported as not delivered.
