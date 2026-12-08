# Tasks — Subscriptions and Notifications (009)

**Input**: [spec.md](spec.md), [plan.md](plan.md), [research.md](research.md), [data-model.md](data-model.md),
[contracts/](contracts/), [quickstart.md](quickstart.md)
**Status**: `[x]` = done **and** its completion condition was checked; `[~]` = done but not checked yet (reason
given); `[ ]` = not done.
**Format**: `- [ ] T### [P?] [US#] Action in path — completion condition [ids]`. `[P]` = can run in parallel with the
other `[P]` tasks of the same phase.
**Tests**: required (constitution V). Each test is written right before the task that makes it pass, and seen failing (a
compilation error for a class that does not exist yet counts). Java tests are not written ahead of other tasks: one that
does not compile stops every test of `notification`.
**Paths**: `N/` = `Backend/services/notification/`, `NJ/` = `N/src/main/java/metro/notification/`, `NT/` =
`N/src/test/java/metro/notification/`, `W/` = `Frontend/apps/web/`, `F/` =
`.ai/sdd/specs/009-subscriptions-and-notifications/`. Tests with a database use PostgreSQL 17, and RabbitMQ where named,
with Testcontainers on `127.0.0.1`.

## Phase 1 — Setup

- [X] T001 Run `./mvnw verify` in `Backend/services/notification` and `npm ci --ignore-scripts`, lint, typecheck, test and build in `Frontend/apps/web` on branch `009-subscriptions-and-notifications` before any code — the results (the baseline) are recorded in `F/validation.md`.
- [ ] T002 [P] Show `F/spec.md`, `F/plan.md` and `F/contracts/` to the affected owners and record answers to O-01 to O-06, O-08 and O-09 in `F/plan.md` — each has a recorded answer or an assumption labelled as such. Does not block the code (deviation recorded in `plan.md`); it blocks the merge. [O-01 to O-06; O-08; O-09; C-01 to C-13; A-01 to A-08]

## Phase 2 — Foundation (blocks every story)

- [X] T003 Add to `N/src/main/resources/application.properties` the database, Flyway, RabbitMQ, public key and `core` settings, and to `N/pom.xml` the dependencies of `plan.md` — the code compiles and Checkstyle passes. The two existing tests fail until T007, because `/health` then needs a token and the context a database; nothing is committed before T007. [P-01]
- [X] T004 Write `NT/ContainersSupport.java`, `NT/TestTokens.java` and `NT/MigrationTest.java`: every check of `F/data-model.md` refuses its wrong value (kind, change type, required columns, cancelled before created, a second active subscription, a second notification of one change, a notification of an unknown change) and accepts valid rows, a new active subscription after a cancelled one included — seen failing before T005. [FR-004; FR-011; FR-023]
- [X] T005 Create `N/src/main/resources/db/migration/V1__subscriptions_and_notifications.sql` with the tables of `F/data-model.md`: `kind` "`LINE`, `STOP` or `TRIP`"; `target_id` varchar(255) and `label` varchar(500) required; `line_ids`, `stop_ids`, `trip_ids` "text array, required"; `cancelled_at` "Empty while active; not before `created_at`"; "Unique (`account_id`, `kind`, `target_id`) where `cancelled_at` is empty"; `change_type` "`DELAY`, `CANCELLATION`, `DIVERSION` or `STOP`"; `change_id` "references `processed_change`"; "Unique (`account_id`, `change_id`)" — T004 passes. [FR-004; FR-011; FR-023; P-01]
- [X] T006 Write `NT/security/` tests, adapted from `ticketing`: no token, malformed, expired, other key, issuer, audience and algorithm → 401; staff → 403 and passenger allowed on a test endpoint; `/health` public; no public key → service starts and refuses tokens; every error body has code, message and correlation id and never echoes a value. In `NT/HealthControllerTest.java` and `NT/NotificationApplicationTest.java` only the set-up changes (real security; containers), as in `ticketing`, with the same assertions — seen failing before T007. [FR-020; SC-004]
- [X] T007 Create `NJ/security/` from `ticketing` with codes `TARGET_NOT_FOUND` (404) and `NETWORK_UNAVAILABLE` (503), and only `/health` public — T006 passes, and `./mvnw verify` passes. Depends on T003, T005, T006. [FR-020; RNF-11; P-01]

## Phase 3 — US1: Passenger manages subscriptions and preferences (P1)

**Goal**: passengers choose what they follow and which changes they want.
**Independent test**: subscribe to a line, a stop and a trip, change a preference, cancel one; another passenger is unaffected.

- [X] T008 [US1] Write `NT/network/CoreNetworkTest.java` (local HTTP server in place of `core`): copy of a line, a stop and a trip as in `F/data-model.md`, with short trips and a trip after midnight; unknown → empty; slow (2 s per call, 4 s in all), 500, malformed, refused connection → unavailable and not kept; kept 10 minutes; calls in parallel — seen failing before T009. [FR-003; C-04; C-13; P-03]
- [X] T009 [US1] Implement `NJ/network/` (client of the public v2 operations of `core`, target copies) — T008 passes. Depends on T003. [FR-003; P-03]
- [X] T010 [US1] Write `NT/subscriptions/SubscriptionsTest.java`: subscribe, list newest first, cancel, cancel again, subscribe again (new row, old kept); repeated 2 and 10 times in sequence and at once → one; an active one is returned without asking `core`, `core` down included; unknown target and `core` down store nothing; no database connection is held while `core` is asked; **interleaved**: cancelling between the conflict and the second reading, 10 subscribing and 10 cancelling at once → never two active and no error other than 503; two passengers independent — seen failing before T011. [FR-001 to FR-006; FR-023; SC-002; P-03; P-04]
- [X] T011 [US1] Implement subscriptions in `NJ/subscriptions/` — T010 passes. Depends on T005, T009. [FR-001 to FR-006; FR-023; P-04]
- [X] T012 [US1] Write `NT/subscriptions/PreferencesTest.java`: all on without rows; change, repeat, change back; 10 at once; two passengers independent — seen failing before T013. [FR-007]
- [X] T013 [US1] Implement preferences in `NJ/subscriptions/` — T012 passes. Depends on T005. [FR-007]
- [X] T014 [US1] Write `NT/subscriptions/SubscriptionControllerTest.java`: status and body of each operation of subscriptions and preferences in `F/contracts/notification-api.yaml`; visitor, staff, passenger and another passenger; unknown kind and type, malformed body, `enabled` missing or not a boolean → 400 per field; encoded and too long identifiers; database down → 503 — seen failing before T015. [FR-020; SC-004; P-02]
- [X] T015 [US1] Implement the controllers in `NJ/subscriptions/` with `@PreAuthorize("hasRole('PASSENGER')")` — T014 passes. Depends on T007, T011, T013. [FR-020; P-02]
- [X] T016 [P] [US1] Write the subscriptions part of `W/tests/notifications-api.test.ts` (bearer token, 5 seconds, no retry, each error of the contract, 401 → expired session, malformed answer, unavailable) and then `W/lib/notifications-api.ts` — seen failing first, then passes. [FR-001 to FR-007; P-10]
- [X] T017 [US1] Write `W/tests/subscriptions.test.tsx`: list, empty list, subscribe to a line, stop and trip with their choices, already subscribed, target not found, network unavailable with the list still shown, cancel and repeated cancel, the four preferences, service unavailable, session ended in each form → sign in again with a relative address, no `crypto.randomUUID()` in the browser — seen failing before T018. [FR-001 to FR-007; FR-020; FR-021; RNF-18]
- [X] T018 [US1] Create `W/app/account/subscriptions/` (page, forms, actions, state), link it from `W/app/account/page.tsx`, style it in `W/app/globals.css`, and add `NOTIFICATION_API_URL` of `web` to `infra/dev/compose.yaml` and `infra/local/compose.override.yaml` (marked for review by @rodrigomanao) — T017 passes; `docker compose config` is valid; the forms are used through the gateway on port 80. Depends on T015, T016. [FR-001 to FR-007; P-10; O-05]

**Checkpoint**: subscriptions and preferences can be shown.

## Phase 4 — US2: Affected passengers are notified of a disruption (P1)

**Goal**: each disruption gives one notification to each affected subscriber, and nobody else.
**Independent test**: one disruption of each type and scope; compare who was notified with FR-010.

- [X] T019 [P] [US2] Write `NT/inbox/ServiceDayCalendarTest.java` with the dates of `core`'s test and then `NJ/inbox/ServiceDayCalendar.java` — seen failing first, then passes. [A-01; P-06]
- [X] T020 [US2] Write `NT/inbox/MatchingTest.java` (no Spring, no database): every cell of the matching table of `F/data-model.md`, matching and not, over the copied network only (FR-027); first instant, just before the end and the end; after midnight; holiday and day type; clock changes; short trips; both directions; a line that shares stops; unknown identifiers; a very long period ends quickly — seen failing before T021. [FR-010; FR-027; SC-001; C-03; C-13; A-06; A-08]
- [X] T021 [US2] Implement `NJ/inbox/Matching.java` — T020 passes. Depends on T019. [FR-010; P-06]
- [X] T022 [US2] Write `NT/events/DisruptionCreatedTest.java`: each type and scope of the producer's contract read; unknown fields ignored; each required field missing or wrong, wrong type, version or envelope → not accepted — and then `NJ/events/` envelope and reading — seen failing first, then passes. [FR-009; FR-014; disruption-consumer.md]
- [X] T023 [US2] Write `NT/inbox/ProcessingTest.java` (PostgreSQL): exactly the matching passengers, once each, with content as P-07 (direction, service day and departure of a trip; identifiers when no name is known); several matching subscriptions; preferences; cancelled and later subscribers; period ended; nobody; repeated 2 and 10 times in sequence and at once → one; **interleaved**, with transactions held open by the test: the first one rolls back and the waiting copy takes over; cancelling, and turning a type off, before and during the processing → one complete notification or none, none when confirmed before it starts; failure after half of the notifications → none, then all once — seen failing before T024. [FR-008 to FR-013; FR-016; FR-027; SC-001; SC-002; P-05; P-07]
- [X] T024 [US2] Implement processing in `NJ/inbox/` — T023 passes. Depends on T011, T013, T021, T022. [FR-008 to FR-013; P-05; P-07]
- [X] T025 [US2] Write `NT/events/ConsumerTest.java` (PostgreSQL and RabbitMQ): queue and dead letters exist after the start without subscriptions; event to inbox in under 10 seconds; two consumers with the same event at once; commit and then a lost acknowledgement → one notification; malformed → dead letters at once, logged with its event, next one processed; each failure class of P-08 tried again and a constraint violation not; a message delivered again while waiting → one notification; database stopped for longer than the 008 retries and back → nothing lost; broker stopped and back; starts and answers with no broker — seen failing before T026. [FR-009; FR-012; FR-014; FR-022; SC-002; SC-003; SC-007; P-08]
- [X] T026 [US2] Implement the queue, retries and listener in `NJ/events/` — T025 passes. Depends on T024. [FR-009; FR-014; P-08]

**Checkpoint**: recorded disruptions become stored notifications.

## Phase 5 — US3: Passenger reads the inbox (P1)

**Goal**: passengers see their notifications and which they have read.
**Independent test**: two passengers with read and unread notifications; each sees and changes only their own.

- [X] T027 [US3] Write `NT/inbox/InboxTest.java` (PostgreSQL, controller included): newest first, 50 and `before`, `more`; content as `F/contracts/notification-api.yaml`; unread count; mark one, many, again, unknown and of another passenger (ignored, unchanged); first reading time kept under 10 at once; one that arrives meanwhile stays unread; 0 and 101 identifiers, bad `before` → 400; visitor, staff; `core` not configured → works — seen failing before T028. [FR-015 to FR-021; SC-004; SC-005; P-09]
- [X] T028 [US3] Implement the inbox operations in `NJ/inbox/` — T027 passes. Depends on T007, T024. [FR-015 to FR-020; P-09]
- [X] T029 [US3] Write the inbox part of `W/tests/notifications-api.test.ts` (1.5 seconds for the unread number, 5 for the rest, errors as T016) and extend `W/lib/notifications-api.ts` — seen failing first, then passes. Depends on T016. [FR-015 to FR-019; P-10]
- [X] T030 [US3] Write `W/tests/inbox.test.tsx`: each type and scope with line, trip (direction, service day, departure) or stops, planned period in Lisbon time and said to be planned, delay, notice with markup as text, link to the timetables, read state, empty, older ones, mark one, mark all of the page, unread number in `/account` streamed and absent on failure without holding the page, unavailable, session ended — seen failing before T031. [FR-015 to FR-021; RNF-18; C-06]
- [X] T031 [US3] Create `W/app/account/notifications/` and the unread number and link in `W/app/account/page.tsx`, style in `W/app/globals.css` — T030 passes; the forms are used through the gateway on port 80. Depends on T018, T028, T029. [FR-015 to FR-019; P-09; P-10]

**Checkpoint**: the minimum of 2026-12-04 can be shown.

## Phase 6 — Integration and validation

- [X] T032 [P] Update `N/README.md` and the configuration comment about `notification` in `infra/dev/compose.yaml` — matches the contracts and the code. [P-01]
- [X] T033 Run `./mvnw verify` in `Backend/services/notification` and lint, typecheck, test and build in `Frontend/apps/web`, and search the output for passwords, tokens and keys — all pass, zero matches, results in `F/validation.md`. Depends on the stories included. [SC-001 to SC-007; RNF-11]
- [X] T034 Run quickstart scenarios 1 to 11 on a throwaway local stack, the forms through the gateway on port 80, measure 5 first subscriptions after a start (P-03), and record each result and what was not run in `F/validation.md` — every scenario has a recorded result. Depends on T033. [SC-001 to SC-007]
- [X] T035 Merge `main`, run gitleaks 8.24.3 (Docker) over the commits of the branch and `.github/scripts/check-workflows.sh`, and update `Documentation/Registo-de-Prompts.md` and `.ai/sdd/specs/README.md` — zero findings, results recorded; done before the pull request is proposed. Depends on T034. [RNF-11]
- [ ] T036 Hand SC-008 and the Playwright test to @hramos08 (012), O-09 to the owner of 011, and the needs of US4 (O-04) to the owner of 003 — recorded in `F/validation.md` with the date and where it was said. [SC-008; O-04]
- [ ] T037 After the merge, verify scenarios 1, 2 and 5 on the development deployment, with run and commit — recorded in `F/validation.md`; the boxes of `Documentation/Team-Plan.md` are ticked only then. Depends on T035 and the merge. [constitution II, VI] **Partly 2026-12-08** (by the agent; see `validation.md`): scenarios 1 and 3 passed, 2 for line and stop scope, 5 partly, 11 passed; no trip-scope disruption.

## Phase 7 — US4: Timetable changes (P3)

**Goal**: passengers learn of a new timetable before it applies, and follow no trip that no longer exists.
**Independent test**: as staff, change a future timetable and compare who was notified with FR-025.
**Blocked by**: the merge of pull request 101 for T040 to T043; T039 (agreement) for T043 and for any merge; T043 in `main` for T051. T044 to T050 need only the student's answer to C-14 (C-11, risk of rework).
**Paths**: `C/` = `Backend/services/core/`. T040 to T043 are T023 of 003, on their own branch from `main`.

- [X] T038 [US4] Extend `F/plan.md`, `F/data-model.md` and `F/tasks.md` with the consumer, the preference and the end of trip subscriptions, for the proposal of contract — the tasks below cover FR-024 to FR-027. [FR-024 to FR-027; C-09; C-10; A-04; P-11]
- [X] T039 [US4] Show `schedule-changed.md`, P-11, P-12 and C-14 to C-17 to @hramos08 and @MikeCelos, and the question of stop changes to the team — answers recorded in `F/plan.md`, with date and where. [O-01; O-04; C-14; C-15; C-17]

### Producer (003 T023, other branch)

- [X] T040 [US4] Write in `C/src/test/java/metro/core/timetable/` the **interleaved** tests (PostgreSQL): a timetable saved during a stop change keeps its trips; a stop change during a timetable save; two stop changes; a change that propagates to another direction — seen failing before T041. [C-17; P-12]
- [X] T041 [US4] Lock in `TimetableMaintenanceService` as P-12, in its own commit — T040 and the tests of 003 pass, unchanged. Depends on T040. [C-17; P-12]
- [X] T042 [US4] Write the publication tests: envelope and `data` as `schedule-changed.md`; version without trips; refused, conflicting and failed saves publish nothing; failure of the outbox undoes the version; 10 saves of one version at once → one event; broker down → saved, and published after; stop changes and the preview publish nothing; no personal data — seen failing before T043. [003 T023; Q-06; RNF-04; RNF-05]
- [X] T043 [US4] Publish in `TimetableMaintenanceService.replaceTimetable` through the outbox — T042 and `./mvnw verify` pass; 003 `tasks.md` and `validation.md` updated with what was run. Depends on T039, T041, T042. [003 T023]

### Consumer (this branch)

- [X] T044 [US4] Extend `NT/MigrationTest.java` (every rule of `schedule_change`; `SCHEDULE` accepted as a preference, other values refused; rows of `V1` kept by `V2`), then create `N/src/main/resources/db/migration/V2__schedule_changes.sql`: `timetable_version_id` "varchar(255), required, unique"; `service_day_type` "`WEEKDAY`, `SATURDAY` or `SUNDAY_OR_HOLIDAY`"; `effective_from` "date, required"; `change_id` "references `processed_change`" — seen failing first, then passes. [FR-024; TD-06]
- [X] T045 [US4] Write in `NT/events/` the reading tests of `schedule-consumer.md` (valid, unknown fields, each field missing or wrong, wrong type or version) and that `DisruptionCreated` with `SCHEDULE` is still not accepted; then the reading in `NJ/events/` — seen failing first, then passes. [FR-014; FR-024]
- [X] T046 [US4] Write and pass the tests of the end of trip subscriptions in `NT/subscriptions/`: day before, the day, after midnight, clock changes; subscribed before, on and after the first service day; other line, direction or kind of day; two changes in both orders; subscribed after the announcement; not listed, not found and subscribed again after the end, 10 at once; cancelled then ended; the answer of `core` not used on another day; nothing deleted — seen failing first. Then `NJ/subscriptions/` and `NJ/network/`. Depends on T044. [FR-006; FR-026; FR-027; C-09; P-11]
- [X] T047 [US4] Extend `NT/inbox/MatchingTest.java` (each cell of the table; disruptions on service days before, at and after the end, for the three scopes), then `NJ/inbox/Matching.java` — seen failing first, then passes. Depends on T046. [FR-025; FR-026; P-11]
- [X] T048 [US4] Write `NT/inbox/ScheduleProcessingTest.java` as T023 (repeated 2 and 10 times, at once, another `eventId`, **interleaved** with cancelling, the preference and subscribing; failure half way; content), then the processing and the content — seen failing first, then passes. Depends on T045 to T047. [FR-008; FR-011 to FR-013; FR-024 to FR-026; SC-002]
- [X] T049 [US4] Write `NT/events/ScheduleConsumerTest.java` (own queue and dead letters; a bad event of one queue does not stop the other; database and broker down and back; under 10 seconds), `NT/inbox/InboxTest.java` and `NT/subscriptions/` controllers (five preferences; both shapes of notification), then the listener and controllers — seen failing first; `./mvnw verify` passes. Depends on T048. [FR-014; FR-015; FR-022; FR-024; SC-003; SC-007]
- [X] T050 [US4] Extend `W/tests/` (`SCHEDULE` with line, direction, kind of day and first day in Lisbon; trips that end and the way to choose another; five preferences; markup as text; a notification of an unknown type does not break the page), then `W/lib/notifications-api.ts` and the pages — seen failing first; lint, types, tests and build pass; forms used through the gateway on port 80. Depends on T049. [FR-016; FR-024 to FR-026; RNF-18]
- [X] T051 [US4] Merge `main` with T043, run T033 again and scenarios 1 to 11 and 13 on a throwaway stack, with gitleaks and `check-workflows.sh` — results, and what was not run, in `F/validation.md`. Depends on T043, T050. [FR-024 to FR-027; SC-001 to SC-007]

## Dependencies and execution order

```text
T001 → T003 → T004 → T005 ─┬→ T008 → T009 → T010 → T011 ─┬→ T014 → T015 → T017 → T018   (US1)
              T006 → T007 ─┘              T012 → T013 ───┤
                     T019 → T020 → T021 → T022 → T023 ───┴→ T024 → T025 → T026          (US2)
                                                                └→ T027 → T028 → T030 → T031   (US3)
                                            then T032 → T033 → T034 → T035 → T037
```

- US2 needs the subscriptions and preferences of US1 (T011, T013), not its pages. US3 needs T024, not the consumer.
- `[P]` examples: T016 with T014 (contract only); T019 with any of US1; T032 with T033.

## Implementation strategy

1. **Minimum**: phases 1 to 5; US1 alone notifies nobody, so RF-17 is shown only with US2 and US3. Stop after each phase.
2. If time ends, cut in the order of `plan.md`, and report it as not delivered.
