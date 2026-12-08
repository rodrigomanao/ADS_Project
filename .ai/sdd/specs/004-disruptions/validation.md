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

## Phase 6 (T032 to T035, 2026-12-03, `4eef9a9`: the branch merged with `main` at `7ee139e`)

`main` was merged before T033 and T034, earlier than the order of `tasks.md`, so that they judge the merged code. One
conflict, in the prompt log (both sides kept); `.input--plain`, now twice in `globals.css`, was left once.

| Command | Result |
|---|---|
| `./mvnw verify` in core | BUILD SUCCESS, 416 tests, 0 Checkstyle violations |
| `./mvnw verify` in ticketing, notification | BUILD SUCCESS, 157 and 2 tests |
| lint, typecheck, test, build in web | passed, 269 tests |
| Search of the output of core and web for passwords, tokens and keys | 0 matches |
| gitleaks 8.24.3 over `origin/main..HEAD`, and on the files not committed | none |
| `.github/scripts/check-workflows.sh` | passed |
| `V8` in the other branches of `origin` | none |

Quickstart on a throwaway stack, gateway on port 80, removed afterwards:

| Scenario | Result |
|---|---|
| 1 Create and close | Pass. One of each type recorded with the forms, through the gateway; the delay closed, with author and time |
| 2 Repeat | Pass. 2 and 10 times, in sequence and at once: one 201, the rest 200, one id; 5 closures at once: one time; repeated after the closure: 200, closed; other content, also interleaved (6 and 4 requests): `DISRUPTION_REQUEST_REUSED`; as many events as disruptions |
| 3 Access | Pass. Visitor 401, passenger 403, staff 201/200; effects 200 for all |
| 4 Passenger | Pass. Line 1 weekday: 445 and 512 expected times by direction, 1 cancelled, Mercado and Câmara not served. Line 3: only Mercado. Saturday and Sunday: unchanged. Stops, departures and planner marked |
| 5 Immediate | Pass. Marked in the next consultation after creation, clean after closure |
| 6 Several | Pass, with a trip outside the period of the line delay: cancellation and delay of 25: cancelled; cancellation closed: delay of 25; that closed: none. Two delays at once: automated tests only |
| 7 Broker down | Pass. Two recorded with it stopped, one of them after `core` restarted; each published once when it came back |
| 8 Disruptions failing | Pass. Table renamed: effects 503, four consultations 200 with the warning, then normal again |
| 9 Other components down | Pass. ticketing and notification stopped: recording 201, the four consultations 200, with the marks known |
| 10 Session expired | **Differs.** Save with an invalid cookie: nothing recorded, values kept, message "There was no answer… sign in in another tab", but not the sign-in page. Opening the page with it: 307 to the relative address |
| 11 Logs | Pass. core, web, gateway, ticketing: 0 matches |

20 effects answers with a whole line, a stop and a diversion: 42 to 59 ms, median 50 ms, one caller, warm. Not SC-008.

**Cause of 10**: `proxy.ts` (005) answers the POST of the form with a 307 to `/api/session/expired`, which only has GET
(405). It affects every server action when the cookie is no longer readable, not only 004. When the cookie is readable
and `core` refuses it, the redirect of 004 is covered by its tests only. Not changed: outside 004, to decide with 005.

Some first attempts were repeated because of mistakes in the scripts of the test (wrong direction and day names), and
once because the machine stopped opening connections.

**Not run**: `make verify` (`make` is not installed here), CI, the virtual machines, PR #98 together with this state,
a screen reader, SC-008 (012). T036 (handover) was not done: nothing was sent to anyone. T037 comes after the merge.

## Correction of scenario 10 (2026-12-03, asked for by the student)

`W/proxy.ts` (005, review by its owner pending) no longer redirects the request of a form (POST with `next-action`) when
there is no readable session: it reaches its action, which asks to sign in again. Pages are guarded as before, and the
rule of the profile is unchanged. Test first, in `W/tests/proxy.test.ts`: 3 of the 5 new cases seen failing; the other
two guard what must not change.

Run: lint, typecheck, 274 web tests; the production build inside the image. Through the gateway on port 80:

| Case | Result |
|---|---|
| Record with an unreadable cookie | Sign-in page, "Your session has expired"; signing in from there works |
| Record with a cookie that only `core` refuses | Same |
| Close without a cookie | Same; not closed |
| Save a ticket type (006) with an unreadable cookie | "Your session has ended. Sign in again to save.", its own message |
| Open a page without a session; POST without a session and with an unknown action | 307 to `/login`; 400 and no staff page |

Nothing was recorded or closed in any of them. **Scenario 10: pass.** Not repeated: core (not changed), the other
scenarios. **Known limits**: the address bar keeps `/api/session/expired`, and the old cookie stays until signing in or
the next page opened, because Next.js follows the redirect inside the server; the values of the form are lost.

## Merge of `main` with PR #98 (2026-12-03, `abbe261`)

Conflicts: the comment of `W/app/staff/page.tsx` (that of `main` kept, link of 004 kept) and the prompt log (both kept; the
entries of 004 of 2026-12-02 renumbered by one). `StaffPage` is now asynchronous, so the test "is linked from the staff
area" awaits it; its assertion is the same.

| Command | Result |
|---|---|
| lint, typecheck, test, build in web | passed, 290 tests |
| `./mvnw verify` in core | BUILD SUCCESS, 416 tests |
| `V8` in the other branches of `origin`; `check-workflows.sh` | none; passed |
| Throwaway stack, scenarios 2, 3, 5 and 6, and 4 without the cancelled trip on the pages | as before |
| Browser, gateway on port 80: staff area, record and close with the form | recorded, closed |
| Generated passwords in the logs of core, web, gateway, ticketing | 0 matches |

The script first failed because connections from Windows to the published port timed out (`core` answered inside Docker);
it was run inside the Docker network. Not repeated after this merge: scenarios 7 to 9 (broker and components down), the
form of scenario 10 (covered by `proxy.test.ts`), ticketing and notification (not changed), `make verify`, CI, the VMs.

## Development deployment, 2026-12-08 (about 02:00–02:20 Lisbon, by the agent)

Deploy run 47963683674 of `306c620` (`main`), `https://10.17.0.203` from the DEI VPN. Pages in Chrome (Claude in Chrome); the
student registered the two test passengers and signed in each account, the agent drove the pages. 8 December is a public
holiday: the Sunday-and-holiday timetable was offered. By decision of the student, no service was stopped on the shared VM,
so every "component down" scenario is still open. The five test disruptions had the notice "Teste de validação no dev
(2026-12-08). Pode ignorar.", ran 02:15–04:15 and were all closed by 02:16; a line-1 cancellation recorded at 00:14 by someone
else was left as it was.

- **Scenario 1: passed.** At `/staff/disruptions`: a 10-minute delay on line 1, a cancellation on line 1, a 5-minute delay on
  line 2, a diversion on line 3 skipping Açude and Portagem not served, all listed "Upcoming" with "Recorded by Operations
  Staff on …". The line-2 delay closed: "Closed", "Closed by Operations Staff on 8 Dec 2026, 02:12".
- Scenario 3, visitor part: every `/staff/*` page redirects to `/login`; as a passenger, to `/account`. The API with a token
  (403 for a passenger) was not run: `core` is not reachable from the network.
- **Scenario 4: not run in practice.** The period 02:15–04:15 has no trips (the last leaves at 00:40), so no timetable or
  departure could show an effect. **Scenario 7** (broker down): not run.
- So T037 stays open: scenario 1 only. The notifications of these disruptions are in 009's `validation.md`.
