# Validation — Subscriptions and notifications (009)

Only what was run is recorded here. Machine: Windows 11, JDK 21, Docker 28.4.0; not CI.

## Baseline before any code (T001, 2026-12-03, `948efbf`)

| Command | Result |
|---|---|
| `./mvnw verify` in notification | BUILD SUCCESS, 2 tests |
| `npm ci --ignore-scripts`, lint, typecheck, test, build in web | passed, 25 files, 298 tests |

## Phase 2 (T003 to T007, 2026-12-03, working tree, not committed)

| Command | Result |
|---|---|
| `MigrationTest` before V1 (T004) | seen failing: 43 run, 7 failures, 36 errors (no tables) |
| `MigrationTest` with V1 (T005) | 43 tests passed; run before `security/` existed, with its tests set aside |
| all tests before `security/` (T006) | seen failing: the tests do not compile without the code |
| `./mvnw verify` with `security/` (T007) | BUILD SUCCESS, 76 tests |
| `./mvnw clean verify`, second run | BUILD SUCCESS, 76 tests |

T006 failed only by compilation, so each of these defects was put in the code for one run and removed: no audience
check, no issuer check, no method security, every path public, no 503 without a transaction. Each made at least one
test fail. `HealthControllerTest` and `NotificationApplicationTest` changed in set-up only, with the same assertions.

**Not run**: `make verify`, the local stack and anything through the gateway, the web after the baseline, gitleaks,
`check-workflows.sh`, CI, and concurrency tests (nothing concurrent yet).

**Not verified**: `notification` now needs the database to start. `infra/dev/compose.yaml` already gives it the
database, the broker, the public key and `core` (`service-environment`, read, not run), and `core` does not depend
on it.

## Phase 3, US1 (T008 to T018, 2026-12-03, working tree, not committed)

| Command | Result |
|---|---|
| tests of T008, T010, T012, T014, T016, T017 before their code | each seen failing: the class or module did not exist |
| `./mvnw clean verify` in notification | BUILD SUCCESS, 215 tests, 0 Checkstyle violations |
| lint, typecheck, test, build in web | passed, 27 files, 397 tests; typecheck and build failed first on three forms, fixed |
| `docker compose config` with both files | valid |

Defects put in the code for one run and removed, each found by a test: one attempt instead of three, cancelling before
the start, a failed answer of `core` kept, trips that do not call at the stop, preferences without the profile check.

Through the gateway at `http://localhost` (port 80), throwaway project `metro-009` with its own images, secrets and
data, removed afterwards (`web` was rebuilt twice for the corrections below):

| What | Result |
|---|---|
| Subscriptions and preferences of two passengers, and a visitor, by the API | status and body of the contract; nothing shared |
| The same line 20 times at once | one 201, nineteen 200, one subscription |
| Every real stop and trip | 1167 requests, none refused |
| First subscription to a trip, every timetable read | 642 ms (one measurement, not T034) |
| Forms: line, repeated, stop, trip, nothing chosen, cancel, preference | as expected; no sideways scroll at 375 px |
| `core` stopped | list, cancel and preferences work; following says why not |
| `core` stopped with the form open, then back | nothing saved, form kept; the same choice then saved |
| `notification` stopped | page says so; `/`, `/tickets` and `/account` answer 200 |
| Session ended with the form open | asks to sign in again |
| Token or password in the log of `notification` | none found |

Found by these runs and corrected: a message that stayed after cancelling and contradicted the list; the form, with its
message, lost when `core` went down (test added); CSS names that clashed with those of 006.

**Not run**: `make verify`, gitleaks, `check-workflows.sh`, CI, the database stopped in the stack (covered by tests
only), a browser on an address without secure context (checked by a test of the source only), staff in the browser,
performance (T034).

## Phase 4, US2 (T019 to T026, 2026-12-03, working tree, not committed)

| Command | Result |
|---|---|
| tests of T019 to T023 before their code | seen failing: they do not compile without it |
| two tests of `ConsumerTest` before the queue and listener (T025) | seen failing: no consumer after 30 s |
| `./mvnw clean verify` in notification | BUILD SUCCESS, 491 tests, 0 Checkstyle violations |
| an earlier run of the same | failed: the test's own connection to its database timed out; it now uses a pool |

28 defects were put in the code, one at a time, and removed: 25 found at once. One more (a period without the limit of
400 days) made the test run without end. Without a transaction, a test hung; its latch is now always released and the
defect is found. Only 5 retries was not found: the database is now stopped for 45 s instead of 30, and it is found.

**Found by these runs and corrected**: a connection to the database lost without being closed blocked the consumer for
ever (test seen failing, then a limit of 20 s on reads); `MigrationTest` changed the rows of other tests (its updates are
now limited to its own account, same assertions).

Through the gateway at `http://localhost` (port 80) and the API of `core` for staff, throwaway project `metro-009` with
its own images, secrets and data, removed afterwards; results read from the database, since the inbox is phase 5:

| What | Result |
|---|---|
| 8 disruptions, every type and scope, one passenger following all 459 weekday trips | the trips that matched are those of `core`'s effects, each time |
| The same for passengers of each line and of all 36 stops | notified exactly as FR-010, none twice (39 of 39 distinct) |
| From recording to processed | 0.3 to 1.1 s |
| `notification` stopped | staff record (201, 46 ms) and see it; notified 0.3 s after it is back |
| Broker stopped | staff record (201, 23 ms); subscriptions answer; notified 6 s after it is back |
| Database restarted right after recording | notified |
| `core` stopped, event already out | notified |
| Dead letters; tokens or passwords in the log of `notification` | 0; none found |

With `core` stopped before its outbox sent the event, notification waits for `core`: seen once, and notified when it
came back.

**Not run**: `make verify`, gitleaks, `check-workflows.sh`, CI, the web (not changed in this phase), staff's form
(of 004), the limit of 30 minutes of the broker, performance (T034). `make up` was not used.

## Phase 5, US3 (T027 to T031, 2026-12-03, working tree, not committed)

| Command | Result |
|---|---|
| `InboxTest` before the code | seen failing: it does not compile without it |
| tests of T029 before the code | 56 new cases seen failing, the 53 of before pass |
| `inbox.test.tsx` before the pages | seen failing: the page does not exist |
| `./mvnw clean verify` in notification | BUILD SUCCESS, 560 tests, 0 Checkstyle violations |
| lint, `tsc --noEmit`, test, build in web | pass, 510 tests |

Tests changed after they were written: a path in `InboxTest` (`fieldErrors`, as the error of the contract; the code was
right); the redirect case of `inbox.test.tsx` expected the redirect to be swallowed; an assertion was added after a
defect was not found. `account.test.tsx` (005) has one more stub, for the unread number, as 006 did for the tickets; its
assertions are the same. Two runs of notification failed with lost connections to the test containers: one `InboxTest`
run, and a `clean verify` run together with the web defects below, which was stopped. Alone, both pass; the cause of
the first is not known.

Defects put in the code one at a time, and removed. Notification: 17, 16 found; locking in descending order is as good.
Web: 38, 36 found at first; a line shown also as a trip is now found; asking for the number without a token cannot
happen, because the page has already redirected.

Through the gateway at `http://localhost` (port 80), in the built-in browser, throwaway project `metro-009`, removed
afterwards; 55 notifications made by disruptions recorded in `core`:

| What | Result |
|---|---|
| Inbox: 50 shown, all unread, older ones from the last shown | yes; 5 older, then "Newest" |
| Mark one; mark all of the page | 49 left; 0 left on the page, the 5 older ones stay unread |
| Number in `/account` | 55, then 5; absent with `notification` stopped, the page complete |
| `notification` paused, page read as a stream | profile at 1.4 and 2.0 s, the end 1.0 s later, without the number; not paused: profile at 1.7 s |
| `notification` stopped, marking | says the notifications are temporarily unavailable |
| `core` stopped: inbox and marking | work |
| Session ended, marking; address without a session | "Your session has expired" at sign-in; redirect to `/login` |
| Notice with `<b>` and `<script>` | shown as text, not run |
| 375 px | no horizontal scroll |
| Tokens or passwords in the log of `notification` | none found |

**Not run**: `make verify`, gitleaks, `check-workflows.sh`, CI, staff in the browser, a diversion in the browser (tests
only), other browsers, the page with animations as seen by a person (the pane was hidden), performance (T034).

## Phase 6 (T032 to T036, 2026-12-03, run before the first commit)

**T033**

| Command | Result |
|---|---|
| `./mvnw clean verify` in notification | BUILD SUCCESS, 561 tests, 0 Checkstyle violations |
| lint, typecheck, test, build in web | pass, 510 tests |
| JWT, private keys and passwords in the output of both | none found |

One earlier `clean verify` failed (one error in `InboxTest`, lost connection) and was stopped. While it ran, one request
from Windows to a container took 18.9 s and the next five 7 ms, and the same request inside the container 0 ms: the port
forwarding of Docker Desktop stops at times on this machine. No test or limit was changed because of it.

**Found by T034 and corrected**: with the database stopped, operations waited 30 s and the gateway answered 504 instead
of the 503 of the contract. Test seen failing (30 s), then a limit of 4 s; 503 in 4.0 to 4.1 s in the stack.

**T034**, quickstart, throwaway project `metro-009`, gateway on port 80, removed afterwards:

| # | Result |
|---|---|
| 1 | forms: line, the same again ("already followed"), stop, trip, stop following, preference: as FR-001 to FR-007; the other passenger sees only their own |
| 2 | API: the 7 type and scope pairs, 5 passengers: exactly FR-010, once each, in 0.5 to 4.9 s; staff form: the same 7, exactly FR-010, in 0.1 to 0.9 s |
| 3 | delays off: only the cancellation; the other passenger gets both |
| 4 | a new event sent 2 and 10 times at once: 4 notifications each, one per passenger |
| 5 | marking those shown leaves the one that arrived in between unread, repeated; markup as text: phase 5 |
| 6 | 8 operations: visitor and altered token 401, staff 403, another passenger changes nothing of others; staff in the browser goes to the staff area |
| 7 | `core` stopped: all of FR-021 works; following something new after a restart: 503 `NETWORK_UNAVAILABLE` in 2.3 s |
| 8 | `notification` stopped: record (22 ms), consult and buy work; its two pages say so; notified after the start |
| 9 | broker stopped 35 s: recorded, inbox and subscribing work, notified 11.7 s after its start; database stopped 36 s: notified once, 4.6 and 10.3 s after its start |
| 10 | follow, stop following, preference, mark one (phase 5), mark all: "session has expired"; subscriptions and preference unchanged |
| 11 | closed early: the same notification, planned period kept |
| 12 | not run: feature 012 |
| P-03 | 5 first subscriptions after a start: 0.92, 0.61, 0.58, 0.61, 0.60 s; a second one 0.07 to 0.11 s |
| Logs | no token, key or password in notification, core, web and ticketing |

Only 5 to 7 passengers; phase 4 compared many more. In scenario 2 the first try of the script with the staff form
recorded 7 cancellations (the script chose the wrong button); the rest was repeated with the right types.

**T035**: `origin/main` has nothing new (`948efbf`). `check-workflows.sh`: passes. gitleaks 8.24.3 on the files
changed, not committed: one finding, line 1331 of `Registo-de-Prompts.md`, already in `main`. Over the
5 commits of the branch (`origin/main..a901c12`, local): no leaks found. To be repeated if `main` moves before the pull request.

**T036, not done**: the messages are the student's to send. **T037**: after the merge.

**Not run**: `make verify`, CI, the development deployment, other browsers, performance.

## Test by the student (2026-12-03)

@Gmoreira346 used the local stack (`http://localhost`, code of the branch) and reported that everything went well. Which of
the suggested steps were done was not stated. The log of `notification` and `web` had no error.

## US4 in `notification` (T044 to T049, 2026-12-04)

Local, working tree, not committed. Each test was seen failing before its code (compile error for T045 and T048;
T047 was seen failing with stubs), except `SCHEDULE` in the preference operation and in the inbox answer, which already worked when their tests were written.

| Task | Result |
|---|---|
| T044 | `MigrationTest` 64 |
| T045 | `ScheduleChangedTest` 34, `DisruptionCreatedTest` 112 |
| T046 | `TripEndTest` 26, `CoreNetworkTest` 38 |
| T047 | `MatchingTest` 77 |
| T048 | `ScheduleProcessingTest` 36, `ProcessingTest` 42 |
| T049 | `ScheduleConsumerTest` 19, `ConsumerTest` 35, `InboxTest` 71, `SubscriptionControllerTest` 49, `PreferencesTest` 17 |

**`./mvnw clean verify`**: third run, 725 tests, no failure, Checkstyle passes. The first two failed. First: nearly every
test that uses a container, with PostgreSQL idle after answering and the client still waiting for the answer (thread dump);
stopped by us. Second: 1 of 725, `ConsumerTest.startsAndAnswersWithNoBroker`, where a connection to RabbitMQ
was stuck for 22 s and then reset, and the test waits 30 s; alone it passed 4 of 4. Both look like the
port forwarding of Docker Desktop; that was not proved.

**Tests changed because the requirement changed** (C-16): `SCHEDULE` is now accepted as a preference (`MigrationTest`), and
there are five preferences (`PreferencesTest`). `@EnumSource(ChangeType.class)` in `MatchingTest` and `ProcessingTest` now includes
`SCHEDULE` as a type of disruption, which no event can have.

**Not run**: with `core` (T043) or the web (T050); gateway, `make verify`, CI.

## US4 in `web` (T050, 2026-12-04)

Local, working tree, not committed, without the merge of `main` (which has pull request 101 since `2c1dbd9`).

- Tests: 16 of 233 failed before the code; after it, 531 pass in 28 files. Lint, types and build pass.
- Changed because of C-16 and T050: five preferences in `subscriptions.test.tsx` and `notifications-api.test.ts`; a notification of an
  unknown type is now shown as "Change" instead of making the page unavailable.
- Throwaway stack from the working tree, Chrome through `http://localhost` (port 80), events published by hand in RabbitMQ:
  preference off (nothing arrives) and on; the same change twice, one notification with line, direction, kind of day, first
  day and the trip that ends; link to choose another; marked as read; still followed until that day; no sideways scroll at
  1280 and 375 px; preference and marking with an ended session show "session has expired" and change nothing. No
  error in the page or in the log of `notification`.
- **Not run**: with the real `core` event (T043), other browsers, `make verify`, CI.

## US4 in `core` (T040 to T042, 2026-12-04)

Branch `003-schedule-changed`, from `main` `2c1dbd9`; local commit `e746401` with T040 and T041; the tests of T042 stay uncommitted until T043.

- **T040** `MaintenanceConcurrencyTest` (PostgreSQL; held between the reading and the writing of one operation; 5
  repetitions, except the reading test): 35 of 36 failed before the lock, with lost trips, lost times, foreign key
  errors and deadlocks. The other checks that reading does not wait, and passed before too. With the lock 36 of 36, in
  four runs.
- **T041** the lock: with the tests of `timetable` (those of 003 unchanged, H2 and PostgreSQL), `orderedstops` and
  `disruptions`, 435 tests, no failure, Checkstyle passes.
- **T042** `ScheduleChangedPublicationTest`: 15 of 15 fail for lack of the event, as they must before T043. They were not
  yet seen passing, so they may still need correction in T043.
- **Not run**: full `./mvnw verify` of `core` (it would fail in T042), gateway, `make verify`, CI.

## T043 in `core` (2026-12-04)

Commit `3108ef6`, written on the local branch `003-schedule-changed`. `ScheduleChangedPublicationTest` 15 of 15, unchanged since it failed; `./mvnw verify`
of `core`, 534 tests and Checkstyle, no failure. **Not run**: `notification` with the real event (T051), gateway, `make verify`, CI.
T039: answered by WhatsApp, as stated by the student on 2026-12-04 (`plan.md`).

## `main` and `core` joined in this branch (2026-12-04)

At the student's request, `main` (`2c1dbd9`) and `003-schedule-changed` were merged here (`61abb74`, `18fc64b`), instead of a
pull request of its own for `core` (P-12); @hramos08 still reviews that part. Conflicts only in the prompt log (entries of
2026-12-03 renumbered) and `globals.css` (both sides kept). After it: `core` is the same as verified in T043 and `notification`
is the same as in T049 (compared, not run again); web lint, types, 586 tests and build pass; gitleaks and `check-workflows.sh`
pass. **Not run**: the stack and the scenarios of T051.

## T051, with `main` and the real `ScheduleChanged` (2026-12-04)

**T033 again**: `notification` `./mvnw clean verify` 725 tests, `core` `./mvnw verify` 534 (before the merge, same code), web lint,
types, 586 tests and build: all pass. gitleaks over `origin/main..HEAD` and `check-workflows.sh`: pass.

Throwaway project `metro-009`, built from this branch, gateway on port 80, API and forms (Chrome, Playwright script), removed
afterwards. No check failed.

| # | Result |
|---|---|
| 1 | API and forms: line, again, stop, trip, stop following, preference; 10 at once, one created |
| 2 | API: the 7 type and scope pairs, 6 passengers, exactly FR-010, once each, 0.5 to 1.2 s; staff form: the same 7, 0.4 to 0.8 s |
| 3 | delays off: only the cancellation |
| 4 | one event of each kind sent 2 and 10 times at once: one notification each |
| 5 | the one that arrives in between stays unread, repeated; forms: one, all; notice with markup as text |
| 6 | 8 operations: visitor and altered token 401, staff 403; another passenger's notifications cannot be marked |
| 7 | `core` stopped: all works; new subscription 503 `NETWORK_UNAVAILABLE` in 2.0 s |
| 8 | `notification` stopped: disruption, timetable and purchase work; its pages say so; notified after the start |
| 9 | broker stopped more than 33 s and database more than 34 s: disruption and timetable notified once; database down 503 in 3.9 s |
| 10 | follow, stop following, preference, mark one, mark all: "session has expired", nothing changed |
| 11 | closed early: the same notification, planned period kept |
| 13 | API: exactly FR-025, once each, in 0.3 to 0.5 s; refused as existing: nothing; 10 saves at once: one 201, nine 409, one notification; preference off: nothing; saving the same stops again notifies nobody. Staff form for tomorrow: text, link and ending trip; form with `notification` and broker stopped: saved, notified once 9.3 s after the start; 375 px |
| Logs | no token, key or password; no error in the pages |

**Not run**: 12 (feature 012); the end of a trip subscription on its day in the stack (test of T046, with a clock of the test); P-03
measured again; other browsers; `make verify`; CI; the development deployment.

## Development deployment, 2026-12-08 (about 02:00–02:20 Lisbon, by the agent)

Deploy run 47963683674 of `306c620` (`main`), `https://10.17.0.203` from the DEI VPN. Pages in Chrome (Claude in Chrome); the
student registered the two test passengers and signed in each account, the agent drove the pages. 8 December is a public
holiday: the Sunday-and-holiday timetable was offered. By decision of the student, no service was stopped on the shared VM,
so every "component down" scenario is still open. The five test disruptions had the notice "Teste de validação no dev
(2026-12-08). Pode ignorar.", ran 02:15–04:15 and were all closed by 02:16; a line-1 cancellation recorded at 00:14 by someone
else was left as it was.

Set-up: passenger A follows line 1, the weekday 08:50 trip and (then not) Portagem, with Delays off; passenger B follows line 2
with every preference on.

- **Scenario 1: passed.** A followed a line, a stop and a trip with the forms; the same line again: "You already followed
  República – Serpins." and still one row; stopped following Portagem; Delays off; all kept after reloading. B saw none of it
  and their preferences were all on.
- **Scenario 2, partly: passed for line and stop scope.** Counts from the staff History's Notifications tab: delay on line 1 →
  0 (A has Delays off); cancellation on line 1 → 1; delay on line 2 → 1; diversion on line 3 → 0; Portagem not served → 2 (A by
  line 1, B by line 2, which serves Portagem). As FR-010. No trip-scope disruption was recorded; the 10-second limit was not
  timed (recorded and processed in the same minute).
- **Scenario 3: passed.** A, with Delays off, got the cancellation and not the delay.
- **Scenario 5, partly: passed.** A's inbox: "2 unread", the stop and the cancellation, once each; "Mark as read" on one → 1
  unread; "Mark all on this page as read" → 0. Not run: a notification arriving in between, and a notice with markup.
- **Scenario 11: passed.** After the disruptions were closed, the notifications still show the planned period, 02:15–04:15,
  and "See the timetables for the current state".
- Found: the bell in the header kept "2" after marking all as read, until the page was reloaded.
- Not run: 4, 7, 8, 9 (components down, broker), 13 (would change a real timetable). T037 stays open.
