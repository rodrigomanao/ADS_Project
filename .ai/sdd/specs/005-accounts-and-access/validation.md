# Validation — Accounts and Access (005)

What was actually run for T030. The automated checks and earlier local runs are recorded in `tasks.md`.

## Development deployment, 2026-12-08 (about 02:00–02:20 Lisbon, by the agent)

Deploy run 47963683674 of `306c620` (`main`), `https://10.17.0.203` from the DEI VPN. Pages in Chrome (Claude in Chrome); the
student registered the two test passengers and signed in each account, the agent drove the pages. 8 December is a public
holiday: the Sunday-and-holiday timetable was offered. By decision of the student, no service was stopped on the shared VM,
so every "component down" scenario is still open. The five test disruptions had the notice "Teste de validação no dev
(2026-12-08). Pode ignorar.", ran 02:15–04:15 and were all closed by 02:16; a line-1 cancellation recorded at 00:14 by someone
else was left as it was.

- **Scenario 1 (register), through the web: passed.** The student registered passenger A and B at `/register`; each was signed
  in at once and landed on `/account?welcome=1`. The duplicate-email `409` and the database row count: not run (`core` is not
  reachable from the network). SC-001 (time to register and sign in): not measured.
- **Scenario 2 (sign in), through the web: passed** for passenger and staff (the student typed the passwords): the passenger
  lands on `/account`, staff on `/staff` ("Hello, Operations Staff"). Wrong password: not run.
- **Scenario 3 (profile): passed for the passenger.** Name changed at `/account`: "Your changes were saved.", kept after
  reloading, then set back. The staff `PATCH` → 403: not run. Found: the name in the header changes only at the next sign-in.
- **Scenario 4 (no token): passed through the web.** Every `/account/*` page → `/login`; `ticketing` and `notification`
  operations without a token → 401. `GET /api/v1/accounts/me` itself was not called (`core` is bound to the VM's loopback).
- **Scenario 5 (`core` down): not run**, by decision of the student (no service stopped on the shared VM).
- **Scenario 6 (web): passed.** Register, sign in, profile, sign out (then `/account` → `/login`); staff land in the staff area;
  a passenger opening any of eight staff addresses is sent to `/account`.

T030 stays open: scenario 5, the API checks of 1 to 4 and the SC-001 time are missing.
