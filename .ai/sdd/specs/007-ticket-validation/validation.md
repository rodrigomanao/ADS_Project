# Validation — Ticket Validation (007)

What was actually run, by whom and with what result. A scenario not listed here was not run.

## Automated checks — 2026-12-04, by the agent (Claude Code), on branch `007-ticket-validation`

| Check | Command | Result |
|---|---|---|
| `ticketing` build, tests, checkstyle | `./mvnw -o verify` in `Backend/services/ticketing` | **Pass**: 195 tests, 0 failures (33 new: `ServiceDayResolverTest` 4, `ValidationControllerTest` 6, `ValidationFlowTest` 19, `StaffValidationTest` 4); checkstyle clean |
| `web` lint | `npm run lint` | **Pass** |
| `web` types | `npm run typecheck` | **Pass** |
| `web` tests | `npm test` | **Pass**: 371 tests (18 new in `validations-api.test.ts`, `validate.test.tsx`, `validate-trips.test.ts`, `staff-validations.test.tsx`) |
| `web` build | `npm run build` | **Pass**; routes `/account/validate` and `/staff/validations` built |

The first full `./mvnw verify` failed: with two new Spring test contexts the shared test PostgreSQL reached its
limit of 100 connections ("too many clients already"). `ContainersSupport` now starts the test container with
`max_connections=300`; the second run passed. No test or acceptance criterion was changed to pass.

What the automated tests cover (quickstart "Automated checks"): each refusal reason and the order of FR-002; expiry
at the exact instant for a single ticket and a pass; `ALREADY_VALIDATED_ON_TRIP`; a trip after midnight; repetition 2
and 10 times in sequence and at once; a reused identifier → `409`; 10 different attempts at once on one single ticket
→ one accepted; `core` unavailable → refused, ticket unchanged, then accepted once back; the event's fields; no event
for refusals; 008's occupancy counting one boarding per accepted validation through RabbitMQ; staff filters, totals,
ticket look-up and access by profile.

## Local stack — 2026-12-04 at about 01:25 (Portugal), by the agent

`make up` (stack rebuilt from this branch; database kept). A test passenger was registered on the local `core`, and
the local seed staff account was used. Trips of line 1 outbound of the current service day (2026-12-04).

| Quickstart scenario | What was done | Result |
|---|---|---|
| 1, 2 (API, through the gateway) | single on trip A; same request again; single on trip B; pass on A, A again, B; unknown trip; stop not on trip; another account's ticket; reused identifier with another trip; no token | `201 ACCEPTED`; `200` same decision; `TICKET_USED`; `ACCEPTED`, `ALREADY_VALIDATED_ON_TRIP`, `ACCEPTED` (pass expiry 24 h after its first validation); `TRIP_NOT_SCHEDULED`; `STOP_NOT_ON_TRIP`; `TICKET_NOT_FOUND`; `409 VALIDATION_REQUEST_REUSED`; `401` — **as expected** |
| 6 (occupancy, 008) | staff `GET /api/v1/occupancy/trips` | trip A 2 boardings, trip B 1 (one per accepted validation) — **as expected** |
| 9 (staff) | `GET /api/v1/staff/validations` and the page `/staff/validations`; ticket look-up | 3 accepted, 5 refused, each with its reason; the single ticket `USED` with its two attempts; a passenger token gets `403` |
| 1, 2 (pages) | passenger at `/account/tickets` → "Validate" → `/account/validate`, Validate twice | "Ticket validated", then "Ticket not validated. This ticket was already used."; no console errors |

Found and fixed during this run: the validator listed tonight's after-midnight trips (`dayOffset` 1) first, because
it sorted departures as text; it now sorts by time with the day offset and labels them "(after midnight)"
(`validate-trips.test.ts`).

Known limitation: the validator page offers only trips of the current service day; a trip of the previous service day
still running after midnight is accepted by `ticketing` (V-06) but not offered by the page.

## "Use a ticket" on the timetables — 2026-12-04 at about 02:00 (Portugal), by the agent

Added after the first build (research V-11, T023).

| Check | Command or action | Result |
|---|---|---|
| `web` lint, types, tests, build | `npm run lint`, `npm run typecheck`, `npm test`, `npm run build` | **Pass**: 379 tests (8 new in `use-ticket.test.tsx`; `validate.test.tsx` unchanged and passing after the move to `useValidation`) |
| Page, on `make up` (web rebuilt) | test passenger at `/timetables`, Coimbra-B to Lousã – Estação, weekday, open the 06:44 trip with a change; "Use a ticket at Coimbra-B" with the 24-hour pass → Validate, then Validate again | "Ticket validated. Have a good trip." with the pass's expiry; then "This ticket was already validated on this trip."; the change note shown; no console errors |

Not run for this addition: a visitor and staff in the browser (covered by tests only).

## "Quick use" in the map's stop card — 2026-12-04 at about 02:05 (Portugal), by the agent

| Check | Command or action | Result |
|---|---|---|
| `web` lint, types, tests, build | `npm run lint`, `npm run typecheck`, `npm test`, `npm run build` | **Pass**: 385 tests (6 new in `quick-use.test.tsx`) |
| Page, on `make up` (web rebuilt) | test passenger on the home map, stop Arnado; "Quick use · 04:57 to Coimbra-B" with the 24-hour pass, then again after a reload | "Ticket validated. Have a good trip." with the pass's expiry; then "This ticket was already validated on this trip."; no console errors. The decision text was squeezed into two columns in the card; fixed in CSS and checked again |

Not run for this addition: a visitor and staff in the browser, and a passenger with several tickets (tests only).

Fixed afterwards (PR-2026-12-04-07): with a long destination the button ("Quick use · 05:05 to Vale das Flores") did
not wrap and widened the card, cutting off the departure times. The button now says "Quick use · <time>", the
destination and ticket go on the line below, and both may wrap. Checked at Coimbra-B: card width 298 px with no
overflow and times shown (the passenger view was mimicked with the same markup, because the browser's session had no
active tickets); lint, typecheck and 385 tests pass.

## Not run

- `make verify` (whole stack) and the CI workflow.
- Quickstart scenarios 3 (24 h boundary by hand), 5 as staff in the page, 7 (broker down), 8 (`core` down), 10 (`ticketing` down) on the stack; all scenarios on the development deployment (T022). Scenarios 7 and 8 are covered by automated tests only.
- SC-005 (validations under 1 s under load): feature 012.

## Development deployment, 2026-12-08 (about 02:00–02:20 Lisbon, by the agent)

Deploy run 47963683674 of `306c620` (`main`), `https://10.17.0.203` from the DEI VPN. Pages in Chrome (Claude in Chrome); the
student registered the two test passengers and signed in each account, the agent drove the pages. 8 December is a public
holiday: the Sunday-and-holiday timetable was offered. By decision of the student, no service was stopped on the shared VM,
so every "component down" scenario is still open. The five test disruptions had the notice "Teste de validação no dev
(2026-12-08). Pode ignorar.", ran 02:15–04:15 and were all closed by 02:16; a line-1 cancellation recorded at 00:14 by someone
else was left as it was.

- **Scenario 1: passed.** A's single ticket on line 1, to Serpins, 10:05 trip, Portagem: "Ticket validated."; `/account/tickets`
  shows it "Used".
- **Scenario 2: passed.** Same single again: "This ticket was already used."; the pass on 10:05: accepted, again on 10:05: "This
  ticket was already validated on this trip.", on 11:05: accepted.
- **Scenario 3: passed** (by hand part): after its first validation the pass is "valid until 9 Dec, 02:01", also in
  `/account/tickets`.
- **Scenario 5: passed.** Visitor: `POST /api/ticketing/api/v1/validations` → 401, `/account/validate` → `/login`. Passenger B,
  with A's pass identifier put into the page's ticket list: "This ticket was not found in your account."; `/staff/validations`
  as a passenger → `/account`. Staff (403) through the API: not run.
- **Scenario 6: passed.** `/staff/occupancy`, line 1 to Serpins, 8 Dec: 10:05 "2 of 80 · 3% Low", 11:05 "1 of 80 · 1% Low", one
  boarding per accepted validation.
- **Scenario 9: passed.** `/staff/validations` opens the History's Validations tab. Filter by A's single ticket: 1 accepted, 1
  refused; plus "Refused": only the refusal; line 1 and the 11:05 trip: the pass's one acceptance.
- Not run: 4 (repetition through the API), 7, 8, 10 (components down). T022 stays open.
