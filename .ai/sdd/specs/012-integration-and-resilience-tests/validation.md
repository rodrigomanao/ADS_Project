# Validation: Integration and Resilience Tests

## Local stack, 2026-12-08

**Target**: `make up` on a Mac (Docker Desktop), through the gateway at `https://localhost:8443`.

**Code**: the working tree on `1eddb0b` (the same content as `main` after PR #107), with the uncommitted 012 and 013
changes. 013 adds metrics to the services, but the tests do not depend on them.

### End to end: `npm run e2e -- e2e/passenger.spec.ts`

Run with `E2E_CHANNEL=` (Playwright's Chromium), `E2E_BASE_URL=https://localhost:8443`, `E2E_IGNORE_HTTPS_ERRORS=1`,
and the local staff account from `.local/staff-seed` (read by `e2e/run.sh`, never printed):

```
✓ 1 consultation: the network, a line's stops and the timetables answer without an account (744ms)
✓ 2 account: register as a passenger and land on the account (399ms)
✓ 3 errors are said plainly: a wrong password, an email already used (377ms)
✓ 4 purchase and validation: buy a single ticket, validate it once; then it is no longer offered (1.1s)
✓ 5 subscription: follow a line, turn a kind of change off and on, stop following (893ms)
✓ 6 notification of a disruption (needs a staff account) › a passenger who follows a line is told when staff record a delay on it (5.6s)
6 passed (9.7s)
```

Found while the suite was being written:

- **Rate limit.** The first versions registered a passenger per test, and the gateway answered 429 to the sixth
  registration in a minute (zone `auth`, gateway log). That is the RNF-11 limit working. The suite now uses one
  passenger per run (4 sign-ins and registrations).
- **Cleanup.** Checked in the database afterwards: the E2E disruption (`E2E 012 delay …`) has `closed_at` set, so the
  test closed it.

### Resilience: `bash tests/resilience/resilience.sh`

```
PASS  R1 notification stopped: consultation, tickets and sign-in work; inbox says unavailable (back in 7s)
PASS  R2 ticketing stopped: tickets page says unavailable, consultation works (back in 6s)
PASS  R3 disruption recorded while notification was stopped reached the follower 4s after it started again
PASS  R4 the same disruption delivered twice more: both consumed (not dead-lettered), still 1 notification
PASS  R5 one purchase sent 7 times (1 + 1 + 5 at once): one ticket, the same id every time
PASS  R6 one validation sent 5 times at once: one decision (ACCEPTED), recorded once; a new request on the used single ticket: REFUSED
PASS  R7 core's process ended; Docker restarted it and passengers could consult again after 4s (target 15 min)
passed: 7, failed: 0
```

Notes:

- **R7.** After the run, `docker inspect` showed RestartCount 1 and a new start time, and core's log showed a shutdown
  followed by "Started CoreApplication in 2.058 seconds". So the restart was real, not a missed kill. Recovery in a
  few seconds is the local figure; a VM is slower.
- **First versions of the script.** They failed for reasons in the script, not in the platform: a wrong line-page path
  (`/lines/line-1` instead of `/lines/line-1/stops`), and the history's field name (`records`). R4 was then made
  stricter: it checks that both messages were routed, and that the dead-letter count did not change, so a rejected
  message cannot pass as a deduplicated one.
- **ShellCheck** is clean.

### Not run

- **Development VM.** Neither suite has run on the development VM yet (tasks T005, T006).
- **Production.** Not to be run there (test data).
