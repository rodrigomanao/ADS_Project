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

- **Production.** Not to be run there (test data).

## Development VM, 2026-12-08

### End to end, 22:46 UTC

**Target**: `https://10.17.0.203`, from a laptop on the DEI VPN. The deployed commit was `cfeaf2c` (Deploy green).

**How it was run**: in `Frontend/apps/web`, `E2E_CHANNEL= E2E_BASE_URL=https://10.17.0.203 E2E_IGNORE_HTTPS_ERRORS=1
npx playwright test e2e/passenger.spec.ts`. It was run directly, not through `e2e/run.sh`, which would read the
**local** staff account. No development staff account was given, so the notification journey was skipped:

```
✓ 1 consultation: the network, a line's stops and the timetables answer without an account (1.7s)
✓ 2 account: register as a passenger and land on the account (1.3s)
✓ 3 errors are said plainly: a wrong password, an email already used (797ms)
✓ 4 purchase and validation: buy a single ticket, validate it once; then it is no longer offered (1.7s)
✓ 5 subscription: follow a line, turn a kind of change off and on, stop following (2.6s)
- 6 notification of a disruption (needs a staff account) › a passenger who follows a line is told when staff record a delay on it
1 skipped
5 passed (8.7s)
```

**Data written**: one test passenger (`e2e-<time>@example.test`), one single ticket and one validation. No disruption
was created, because the staff journey was skipped.

The notification journey (a staff delay reaching a follower's inbox) was checked on development by hand in Chrome on
2026-12-08 (009 `validation.md`, PR-2026-12-08-05), not by this suite.

### End to end with the staff account, 23:19 UTC

The same command, run again with the development staff account in `E2E_STAFF_EMAIL` and `E2E_STAFF_PASSWORD`. They
were read from a file outside the repository (`~/.metro-dev-staff`, mode 600) and never printed. The deployed commit
was still `cfeaf2c`.

```
✓ 1 consultation: the network, a line's stops and the timetables answer without an account (1.7s)
✓ 2 account: register as a passenger and land on the account (1.3s)
✓ 3 errors are said plainly: a wrong password, an email already used (846ms)
✓ 4 purchase and validation: buy a single ticket, validate it once; then it is no longer offered (1.7s)
✓ 5 subscription: follow a line, turn a kind of change off and on, stop following (3.0s)
✓ 6 notification of a disruption (needs a staff account) › a passenger who follows a line is told when staff record a delay on it (7.9s)
6 passed (17.1s)
```

**Data written**:
- one more test passenger, ticket and validation;
- one "E2E 012 delay" disruption on República – Serpins, which the test closed at its end.

### Resilience, about 23:35 UTC

**Where**: on the development VM (`ubuntu24`), over SSH, against the running `metro-dev` stack (`cfeaf2c`). The script
was copied to the VM for the run and deleted afterwards.

**How it was run**: `PROJECT=metro-dev BASE=https://localhost CORE=http://localhost:8080 SEED=~/staff-seed
MQ_PASSWORD_FILE=~/mq-pass bash resilience.sh`.
- The staff seed was typed on the VM for the run.
- The RabbitMQ password was read from the running container.
- Both files were mode 600 and deleted after the run.

```
PASS  R1 notification stopped: consultation, tickets and sign-in work; inbox says unavailable (back in 16s)
PASS  R2 ticketing stopped: tickets page says unavailable, consultation works (back in 17s)
PASS  R3 disruption recorded while notification was stopped reached the follower 15s after it started again
PASS  R4 the same disruption delivered twice more: both consumed (not dead-lettered), still 1 notification
PASS  R5 one purchase sent 7 times (1 + 1 + 5 at once): one ticket, the same id every time
PASS  R6 one validation sent 5 times at once: one decision (ACCEPTED), recorded once; a new request on the used single ticket: REFUSED
PASS  R7 core's process ended; Docker restarted it and passengers could consult again after 15s (target 15 min)
passed: 7, failed: 0
```

**Data written**: `resilience-…@example.test` accounts, tickets, validations and one disruption on line-1
(`60fe5639-…`), which the script closed.

**What this covers**: RNF-03 (R1, R2), RNF-04 (R2, R3), RNF-05 (R4 to R6), RNF-06 (R3 to R6), and the 15-minute
recovery of RNF-10 (R7). It does not show the 99.5% monthly availability of RNF-10.
