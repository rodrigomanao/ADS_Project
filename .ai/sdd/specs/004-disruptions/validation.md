# Validation — Disruptions (004)

Only what was run is recorded here. Machine: Windows 11, JDK 21, Docker 28.4.0, Node v26.13.1; not CI.

## Baseline before any code (T001, 2026-12-02, `0cc4c05`)

| Command | Result |
|---|---|
| `./mvnw verify` in core | BUILD SUCCESS, 87 tests, 0 Checkstyle violations |
| `npm ci --ignore-scripts` | passed; npm reports 8 vulnerabilities (7 moderate, 1 critical), already there, not changed |
| lint, typecheck, test, build in web | passed, 77 tests; typecheck failed first on stale `.next` of another branch, deleted |

## Phase 2 (T003 to T008, 2026-12-02, working tree, not committed)

| Command | Result |
|---|---|
| `./mvnw verify` in core, first run | 211 tests, 2 failures: `CoreApplicationStartupTest` expected migration 7 (real, expected version updated); one case of `DisruptionMigrationTest` could not connect to its container (`ConnectException: Connection timed out`, environment) |
| `./mvnw verify` in core, second run | BUILD SUCCESS, 211 tests, 0 Checkstyle violations |
| lint, typecheck, test, build in web | passed, 111 tests |

Tests seen failing before the code are noted task by task in `tasks.md`.

**Not run**: `make verify` and anything through the gateway (no endpoint yet), ticketing tests (not changed), CI,
the performance and concurrency checks of later phases.

**To confirm**: three official trips of line 2 (weekday, Saturday, Sunday) run between 01:00 and 02:00. When the
clock goes forward, `core` moves those times forward by the skipped hour; when it goes back, it uses the first hour.
The trip keeps its duration. A-01 covers the times written by staff, not scheduled ones: this is an assumption.

## Phase 3, US1 (T009 to T018 and T038, 2026-12-02, working tree, not committed)

| Command | Result |
|---|---|
| `./mvnw verify` in core, first run | 311 tests run, 5 failures and 2 errors, all connections to the test containers refused or timed out. Cause: the tests opened one connection per statement. They now use a pool; no case changed |
| `./mvnw verify` in core, second run | BUILD SUCCESS, 351 tests, 0 Checkstyle violations |
| lint, typecheck, test, build in web | passed, 155 tests |
| gitleaks 8.24.3 on the changed and new files (no commits yet) | first 1 false alarm (a test identifier in a constant called KEY, renamed), then none |

Through the gateway at `http://localhost` (port 80), images built from the working tree, throwaway secrets and data,
removed afterwards:

| Step | Result |
|---|---|
| Delay of 181 minutes with the end before the start | an error for each field, values kept, nothing recorded |
| Delay of a line, cancellation of a trip, diversion of a line (first without stops and notice: errors), stop | recorded and listed with the right state and period |
| Close an upcoming one | closed, with author and time; its button goes away |
| Answer lost between browser and web, then record again | same key, "already recorded", one row |
| Closure whose answer is lost, then close again | closed once |
| Session ended while the form is open | nothing recorded; sign in again, record again: recorded |
| Visitor; passenger | page: sign-in; own account. `core`: 401; 403. Trips route: 401; 403 |
| Database after the first 6 disruptions | 6 rows, 6 outbox events, none published (phase 5) |
| Look of the page, 1024 and 375 pixels wide | top of the page only |

Found there:

- A lost answer between browser and web broke the page and lost the key and the values: fixed, two tests first.
- An ended session looks like a lost answer, because `proxy.ts` (005) redirects the request of the form to `/login`.
  The message now says to sign in in another tab; values and key stay. `proxy.ts` was not changed.
- At port 8088 the form answers "Invalid Server Actions request": the known problem of the gateway sending the host
  without the port (006, `validation.md`; not fixed by decision of the student). It also affects `make up` (8000).

**Not run**: `make verify` (`make` is not installed), the virtual machines, CI, ticketing tests (not changed), the
branch merged with `main` (`7ee139e`, not merged here), the times of SC-001, a screen reader, and `core` down in
the browser (covered by the tests only).

**Technical bounds, not business rules**: years 1 to 9999; no null character or half surrogate pair in the notice;
a time with a zone is refused. The stops of a line are those of either direction.

## Phase 4, US2 (T019 to T027, 2026-12-02, working tree, not committed)

| Command | Result |
|---|---|
| `./mvnw verify` in core, first run | 399 tests, 1 error: `TimetableMigrationTest` (003) could not connect to its container (`Connection timed out: getsockopt`), environment |
| `./mvnw verify` in core, second run | BUILD SUCCESS, 399 tests, 0 Checkstyle violations |
| lint, typecheck, test, build in web | passed, 202 tests |
| gitleaks 8.24.3 on the changed and new files (no commits yet) | none |

Through the gateway at `http://localhost` (port 80), throwaway stack removed afterwards. Disruptions recorded through
`core` (the forms were used in phase 3): delay of 10 minutes on line 1, cancellation of one trip, stop Mercado not
served, diversion of line 1 at Câmara.

| Step | Result |
|---|---|
| Line timetable, stops of the line, stop card of the map, planner | scheduled and expected times, "Cancelled", "Not served", every notice as text (one had HTML); line 3 not delayed |
| Next departures | the cancelled one stays, and three not cancelled are listed |
| Close all | the next answer shows the schedule |
| Table of disruptions away | effects 503; the four consultations answer 200 with the warning, in 130 ms or less |
| Table of disruptions locked | the four answer with the warning, the three timed ones in about 1.5 s |
| RabbitMQ, ticketing and notification stopped | disruptions still shown; recording one again: 201 |
| 375 pixels wide, planner | readable; the header is wider than the screen, as before this feature |

**Not run**: `make verify`, the virtual machines, CI, ticketing tests (not changed), the branch merged with `main`
(`7ee139e`), a real day change, a screen reader, SC-008 (012).

**Found, to decide**: the home page opens the stops of a line in a dialog (`AvailableLines.tsx`), which no task
covers; it shows no "Not served" mark. FR-017 names the stops of the line.

**Known limits**: with the effects and the occupancy both unanswered, departures and planner take up to 3 s (the
occupancy of 008 is asked for after them). On the two nights of clock change, an expected time that crosses the
change is an hour off, because the web adds minutes to the local time. "Not served" counts as "not cancelled" in
A-12.

## Phase 5, US3 (T028 to T031, 2026-12-02 and 03, working tree on `1ef830f`, not committed)

| Command | Result |
|---|---|
| `./mvnw verify` in core after T028, no broker | BUILD SUCCESS, 399 tests |
| `./mvnw verify` in core after T030, first run | 416 tests, 1 error: `CreateRepetitionTest` (existing) lost its connection to PostgreSQL (`Connection reset`), environment |
| `./mvnw verify` in core, second run | BUILD SUCCESS, 416 tests, 0 Checkstyle violations |
| Publisher without the wait for the confirm (changed on purpose, put back) | 1 of 9 tests fails, as it must |
| `docker compose config` | valid |
| `.github/scripts/check-workflows.sh` | passed |
| gitleaks 8.24.3 on the changed and new files | none |

Throwaway stack with the gateway on port 80, removed afterwards; a queue of the test bound to the key of the event.

| Step | Result |
|---|---|
| Broker up, record one | published; persistent, `message_id`, type and envelope as in the contract |
| Broker stopped, record two through the API | 201 in 40 ms or less; two events wait |
| `core` restarted with the broker stopped | starts, health and timetable 200; records one more |
| Broker started again | nothing waits 7 s after the start command; the queue has each of the 4 events once |
| Broker stopped, record with the form of the staff page through the gateway | "The disruption was recorded."; published once after the broker returned |
| RabbitMQ, ticketing and notification stopped | recording 201, timetable 200 |
| Log of `core` | the three generated passwords, private keys and tokens: 0 matches |

Six events sent before the queue existed reached nobody although they count as published: O-08 seen in practice, for
the owner of 009. A first attempt of the steps was repeated because the queue of the test had not been created.

**Not run**: `make verify`, CI, the virtual machines, web tests again (the web did not change in this phase), the
branch merged with `main`, a broker that accepts connections and never answers.

**Known limits**: the envelope is the proposal of 008 (O-01, U4 open). While the broker is down and events wait, `core`
logs a warning every second. Events go one at a time: one that the broker keeps refusing holds the later ones.
