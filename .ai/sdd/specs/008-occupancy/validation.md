# Validation: Occupancy

Results of running the scenarios in [quickstart.md](quickstart.md). Each entry says where it ran, what was run, and what
happened. T031 asks for a run on the **development deployment**, which has not happened yet. Every result below comes
from the **local stack** (`make up`, built from branch `feat/008-occupancy-impl`, 2026-12-01). Feature 007 does not
publish yet, so events were published by hand with `rabbitmqadmin`.

## Automated checks (2026-12-01)

- `ticketing`: `./mvnw -B -ntp verify` in `eclipse-temurin:21-jdk` with Docker (Testcontainers PostgreSQL 17 and
  RabbitMQ 4.1). Result: 48 tests, 0 failures, Checkstyle passed.
- `web`: `npm run lint`, `npx tsc --noEmit`, `npx vitest run` (13 files, 77 tests), `npm run build`. All passed.
- **Order of work:** the tests were written right after the code in the same session, not before it, so the
  "fails before" condition of the test tasks was not observed.

## Scenarios on the local stack (2026-12-01)

The trip used is `mm-2026-11-28-u2-Dom-0-192`, line-1 outbound, 2026-12-01. That day is a public holiday, so the
Sunday timetable applies.

| # | Scenario | Result |
|---|---|---|
| 1 | Counting | **Pass (API).** Validations were published by hand and counted. The level answered by the gateway and the staff route updated within about 3 seconds. The staff page itself was not opened in a browser. |
| 2 | Duplicates | **Pass.** The same `validationId` was published 3 times and counted once. Of the 40 counted validations, 40 outbox events were published. Automated with 10 duplicates and one event in `TicketValidatedFlowTest`. |
| 3 | Level boundaries | **Partly checked.** On the stack, 40 boardings gave `MEDIUM` and 0 gave `LOW`. The boundaries 39, 40, 68 and 69 are covered by `OccupancyLevelTest`. |
| 4 | Above capacity | **Automated only.** In `TicketValidatedFlowTest`, 81 validations give 81 of 80 and `HIGH`. |
| 5 | Unknown trip | **Pass.** A validation for `trip-that-does-not-exist` was not counted. It was logged with its `validationId` and the next messages were counted. |
| 6 | Staff only | **Pass (API).** Through the gateway, staff got 200 and an anonymous caller got 401 with the structured error. The web route gave 401 to an anonymous caller. Passenger 403 is covered by the tests only. |
| 7 | Passengers | **Pass (API).** `/api/departures` carried `level` for each departure and no `boardings` or `capacity`. The labels in the stop card and the planner were not checked visually. |
| 8 | `ticketing` down | **Pass.** With `ticketing` stopped, `/api/departures` answered 200 in 54 ms without levels. A validation published while it was stopped was counted after it started again (40 → 41). |

## 007's real events (T032, 2026-12-07)

- On `make up` with 007 merged (PR #103): signed in as a passenger, `/account/validate` validated a ticket for line República – Serpins, trip leaving at 06:46, at República ("Ticket validated. Have a good trip."). On `/staff/occupancy`, signed in as staff, that trip went from "0 of 80 · 0% Low" to "1 of 80 · 1% Low". No change to 008's mapping was needed.

## Still to do

- Visual check of `/staff/occupancy` and of the passenger labels at 1440 and 390 px (T024, T029).
- CI job "Backend (ticketing)" on the pull request (T030).
- The eight scenarios on the development VM after the merge (T031). The variable `METRO_JWT_PUBLIC_KEY` must hold
  core's public key in both GitHub environments, or every staff token is refused.
- 007's real `TicketValidated` (T032).
