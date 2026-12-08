# Validation — Ticket Types and Purchase (006)

What was run, where, and what happened. The scenarios are those of [quickstart.md](quickstart.md). Nothing here ran
on the development deployment yet (T026).

## Automated checks (T024, 2026-12-02)

Code of `b3124b1` (branch `006-staff-types`, with the fix of the review of PR #95 and the fix of PR #96), on the
development machine of the feature owner. A first run on `a6a4c5d`, before those fixes, also passed (155 and 144).

| Check | Result |
|---|---|
| `./mvnw verify` in `ticketing` (JDK 21, Docker 28.4.0) | BUILD SUCCESS, 157 tests, 0 Checkstyle violations |
| `npm run lint`, `typecheck`, `test`, `build` in `web` (Node 26; the project targets Node 22) | all pass, 144 tests |
| Search of the outputs of the first run for tokens, private keys, BCrypt hashes and the literal test passwords of the web tests | 0 matches |

- Some earlier runs failed with lost or refused connections to the PostgreSQL container (also in classes of 008) and
  one hung and was stopped; in that one no database session was blocked. The same code passed when run again. The
  cause on this machine was not confirmed.
- CI: not run for this branch. The backend part (PR #95, `b849c04`) passed every job except "Secret scan", which
  reported the text `routing_key = 'ticket.purchased.v1'` of a test as an API key (false positive; narrow exception
  added in `ab29768`, CI not run since).

## Scenarios on a local stack (T025, 2026-12-02)

Seven containers built from branch `006-staff-types` (`infra/dev/compose.yaml` and `infra/local/compose.override.yaml`,
started with `docker compose`, because `make` is not installed on this machine), with throw-away keys and accounts,
removed afterwards. API calls through the gateway, by a script; its 27 checks passed on `a6a4c5d` and again on
`b3124b1`. The browser steps were made by the agent in the built-in browser, earlier on the same day, and not repeated
on `b3124b1`.

| # | Scenario | Result |
|---|---|---|
| 1 | Buy | **Pass** (script; browser on `688cf33`) |
| 2 | Repeat | **Pass.** 2 and 10 requests, in sequence and in parallel: one `201`, the rest `200`, one ticket, one event. Same key with another type: `PURCHASE_REQUEST_REUSED`. Browser (`688cf33`): answer lost with `ticketing` paused, page reloaded, purchase finished: one ticket, one event |
| 3 | Access | **Pass** (script): visitor 401/401/401, passenger 201/200/403, staff 403/403/200 (buy, list, staff types); two passengers see only their own |
| 4 | Staff edit | **Pass** (script, and browser on the code of `a6a4c5d`): earlier ticket unchanged, `PRICE_CHANGED`, off sale, outdated version refused |
| 5 | Expiry | **Automated only**, as planned (`OwnTicketsTest`) |
| 6 | Broker down | **Pass** (script): purchase confirmed with `rabbitmq` stopped, event published after it returned |
| 7 | `core` down | **Pass** (script; browser on `688cf33`) |
| 8 | `ticketing` down | **Pass** (script): `/tickets` says it is unavailable; `/`, `/timetables` and `core`'s lines answer 200; the tickets are there when it returns |
| 9 | Time (SC-006) | **Pending 012** |

Logs of the stack: 0 generated passwords, tokens, keys or hashes (the search was checked against a known match). The
only `ERROR` lines are 5 of `ticketing`, from the RabbitMQ listener of 008 while the broker was stopped.

## Success criteria

| Criterion | State |
|---|---|
| SC-001, SC-002, SC-003, SC-004, SC-005 | Met locally; development deployment pending (T026) |
| SC-006 | Pending 012 (O-05) |

## Found on the way

- A retry that raced with the first purchase and a staff change was refused instead of returning the ticket: found by
  @MikeCelos in the review of PR #95, not by the scenarios above; fixed (T009) with `PurchaseRetryRaceTest`.
- A price of 150.9 was cut to 150: fixed (T010).
- `/api/session/expired` (005) redirects to `http://0.0.0.0:3000` in the container: fixed in PR #96, merged.
  On `b3124b1`, an invalid cookie leads to `/login?expired=1` through the gateway.
- Forms that use server actions (registration, profile, purchase, staff types) answer an error at
  `http://localhost:8000`: the gateway sends the host without the port and Next.js refuses the request. Found by the
  student; the browser steps above used port 3000, without the gateway. Not fixed (`infra/dev/gateway/nginx.conf`,
  `$host`); with `$http_host` in a temporary gateway the request was accepted. The virtual machines use port 80, where
  it should not happen; not checked.
- Known limit (P-09): closing the tab, or opening another one, after a lost answer loses the stored request.

## Development deployment, 2026-12-08 (about 02:00–02:20 Lisbon, by the agent)

Deploy run 47963683674 of `306c620` (`main`), `https://10.17.0.203` from the DEI VPN. Pages in Chrome (Claude in Chrome); the
student registered the two test passengers and signed in each account, the agent drove the pages. 8 December is a public
holiday: the Sunday-and-holiday timetable was offered. By decision of the student, no service was stopped on the shared VM,
so every "component down" scenario is still open. The five test disruptions had the notice "Teste de validação no dev
(2026-12-08). Pode ignorar.", ran 02:15–04:15 and were all closed by 02:16; a line-1 cancellation recorded at 00:14 by someone
else was left as it was.

- **Scenario 1: passed.** Passenger A bought a single ticket (1.50 €) and a 24-hour pass (4.50 €) at `/tickets`: "Purchase
  confirmed."; both in `/account/tickets`, newest first, with the price paid.
- **Scenario 3, partly:** as a visitor, `GET /api/ticketing/api/v1/tickets` and `POST` → 401, `ticket-types` → 200; passenger B
  saw none of A's tickets ("You have no tickets yet."). As staff: not run.
- Not run: 2 (repetition through the API: no token outside the browser), 4 (would change a price on the shared VM), 6, 7, 8
  (components down). T026 stays open.
