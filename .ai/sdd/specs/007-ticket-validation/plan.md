# Implementation Plan: Ticket Validation

**Branch**: `007-ticket-validation` | **Date**: 2026-12-04 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `.ai/sdd/specs/007-ticket-validation/spec.md`

**Status**: Draft, awaiting team review

## Summary

`ticketing` decides each validation attempt of a signed-in passenger: it checks the trip and stop against `core`'s
timetable (cached, with timeout, retry and circuit breaker), then, under a lock on the ticket, applies Q-01 and Q-02,
records the decision once per attempt identifier, updates the ticket (single → `USED`, pass → 24-hour expiry) and
writes `TicketValidated` to the outbox, all in one transaction. Staff consult the day's activity and one ticket's
usage. The web adds `/validate` and `/staff/validations`. Decisions and alternatives: [research.md](research.md).

## Technical Context

**Language/Version**: Java 21, Spring Boot 4.2.0 (`ticketing`); TypeScript, Next.js 16, React 19 (`web`)

**Primary Dependencies**: already in `ticketing` (JDBC, Flyway, RabbitMQ, resource server, validation,
Resilience4j). No new dependency.

**Storage**: shared PostgreSQL 17, schema `ticketing` (TD-02), migration `V3__validations.sql`; tables in
[data-model.md](data-model.md)

**Messaging**: the outbox and envelope of 008 ([events.md](../008-occupancy/contracts/events.md), a U4 proposal);
`TicketValidated` as in [contracts/ticket-validated.md](contracts/ticket-validated.md)

**Synchronous integration**: `core` `GET /api/v2/lines/{lineId}/timetables` (003) through 008's `CoreTripCatalogue`,
moved to a shared package and extended (V-05)

**Testing**: JUnit 5, WebMvc tests, Testcontainers (PostgreSQL 17, RabbitMQ), `core` stubbed over HTTP; Vitest and
Testing Library for the web; Playwright for the validator page

**Target Platform**: the Docker Compose stack of `infra/dev/compose.yaml`, development and production VMs

**Project Type**: web service (`ticketing`) and web application (`web`)

**Performance Goals**: SC-005: 95% of validations under 1 second (TD-05, RNF-09)

**Constraints**: one decision per attempt identifier and at most one accepted validation of a single ticket under
concurrency (FR-005, FR-007); no database lock held while calling `core` (V-04); `core` check within 1 s or
`TRIP_CHECK_UNAVAILABLE` (V-05); no account identifier in events, logs or staff views (A-04)

**Scale/Scope**: 3 operations, 1 event, 2 pages, demonstration load (TD-05)

## Constitution Check

*GATE: checked before research and again after design (2026-12-04). Result: pass, with open points below.*

| Principle | Check | Result |
|---|---|---|
| I. Traceable requirements | FR cite RF/RNF/Q/TD; C-01, C-02 (owner) and A-01 to A-08 (agent) kept apart; V-01 to V-12 recorded | Pass |
| II. Vertical deliveries | Storage, API, event, two pages; demonstrable on the development deployment with 008's occupancy | Pass (to be shown by `validation.md`) |
| III. Boundaries and contracts | [contracts/](contracts/); `ticketing` owns its tables; `core` only through its public API | Pass |
| IV. Failures, consistency, repetition | V-04, V-05, V-07; broker, `core`, occupancy down; concurrent and repeated attempts tested | Pass |
| V. Independent verification of AI | Tests in [quickstart.md](quickstart.md); team review of spec and plan | Pass |
| VI. CI and delivery | Existing CI of `ticketing` and `web`; no workflow change | Pass |
| VII. Operations | Correlation id, one log line and a counter per decision (V-12); no new secret | Pass |
| VIII. Evidence | Prompt log; `tasks.md`, `validation.md` later | Pass |

Post-design re-check: no new component, no new dependency, no cross-schema write. Pass.

## Decisions (local to this plan)

| Id | Decision |
|---|---|
| V-01 | Package `metro.ticketing.validation`, migration `V3` |
| V-02 | Request carries `lineId` and `directionId` besides Q-02's fields, to find and check the trip |
| V-03 | A refusal is a recorded decision (`201`/`200`), not an HTTP error; malformed requests are `400` and not recorded |
| V-04 | Check order of FR-002; `core` asked outside the transaction; ticket row locked while judging |
| V-05 | `CoreTripCatalogue` moves to `metro.ticketing.core`, gains `trip(...)` with stop times; validation uses a 0.8 s timeout, one attempt |
| V-06 | Current service day in `Europe/Lisbon`; yesterday's after-midnight trip until its last stop time |
| V-07 | Unique request id per account; partial unique index on accepted (ticket, trip, day) |
| V-08 | Single → `USED` + state change row; pass → `expires_at` once |
| V-09 | `TicketValidated` = 008's proposal, through the outbox |
| V-10 | Staff: day activity (≤ 500 rows + totals) and ticket usage; no account data |
| V-11 | Pages `/validate` and `/staff/validations`; attempt id kept in `sessionStorage` until decided |
| V-12 | One log line and `ticketing_validations_total{result,reason}` per decision |

## Open Points

| Id | Question | Proposal | Who answers | Blocks |
|---|---|---|---|---|
| O-01 | Team-Plan.md names @Paulo71092 as owner of 007; @hramos08 is building it | Update Team-Plan.md in the PR of this plan | team | nothing |
| O-02 | U4 / 008 T032: does the team accept `TicketValidated` as 008 proposed it? | Yes (A-03) | team (U4), @rodrigomanao | freezing the event |
| O-03 | V-05 moves and extends 008's `CoreTripCatalogue` | Accept; `exists` and 008's tests unchanged | @rodrigomanao | the move only (a copy would also work) |
| O-04 | 011 Q3: may staff see which account a ticket belongs to? | No here (A-04); 011 decides for its own pages | team | nothing in 007 |
| O-05 | Will 012 measure SC-005 (validations under 1 s) under TD-05? | Yes | @hramos08 (012) | SC-005 |

## Project Structure

### Documentation (this feature)

```text
.ai/sdd/specs/007-ticket-validation/
├── spec.md
├── plan.md              # this file
├── research.md          # V-01 to V-12
├── data-model.md
├── quickstart.md
├── contracts/
│   ├── validation-api.yaml
│   └── ticket-validated.md
├── checklists/requirements.md
└── tasks.md             # next: /speckit-tasks
```

### Source Code (repository root)

```text
Backend/services/ticketing/src/
├── main/java/metro/ticketing/
│   ├── validation/      # ValidationController, StaffValidationController, ValidationService,
│   │                    # ValidationRepository, ServiceDayResolver, Reason, request/response records
│   ├── core/            # CoreTripCatalogue, TripCatalogue, CoreCallPolicy, ServiceDays (moved from occupancy/)
│   ├── tickets/         # TicketRepository: lock, mark used, set expiry (006)
│   ├── events/          # (008) unchanged; TICKET_VALIDATED already declared
│   └── security/        # + VALIDATION_REQUEST_REUSED, TICKET_NOT_FOUND error codes
├── main/resources/db/migration/V3__validations.sql
└── test/java/metro/ticketing/validation/

Frontend/apps/web/
├── app/validate/               # validator page (passenger)
├── app/staff/validations/      # activity and ticket lookup, linked from app/staff/page.tsx
├── app/account/tickets/        # link "Validate" next to an ACTIVE ticket
├── lib/validations-api.ts      # server calls to ticketing with the session token
├── tests/                      # Vitest
└── e2e/                        # Playwright: buy → validate → see USED
```

**Structure Decision**: existing `ticketing` and `web`; no new component, no gateway change (`/api/ticketing/` is
already routed).

## Complexity Tracking

No violations to justify.
