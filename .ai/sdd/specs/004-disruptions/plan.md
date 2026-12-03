# Implementation Plan: Disruptions

**Branch**: `004-disruptions` | **Date**: 2026-12-02 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `.ai/sdd/specs/004-disruptions/spec.md`

**Status**: Draft, awaiting review by the student and the affected owners

## Summary

`core` records disruptions in its schema, computes their effects on a service day and writes `DisruptionCreated` to an
outbox in the same transaction. The web adds the staff page and marks timetables, stops, next departures and journeys.
Decisions and alternatives: [research.md](research.md).

## Technical Context

**Language/Version**: Java 21, Spring Boot 4.2.0 (`core`); TypeScript, Next.js 16, React 19 (`web`)

**Primary Dependencies**: `core` gains `spring-boot-starter-rabbitmq` and, for tests, `testcontainers-rabbitmq`, both
already used by `ticketing` and with versions managed by the Spring Boot parent. `web`: none.

**Storage**: shared PostgreSQL 17, schema `core` (TD-02), migration `V8__disruptions.sql`; [data-model.md](data-model.md)

**Messaging**: RabbitMQ of U6; envelope of 008 ([events.md](../008-occupancy/contracts/events.md), a U4 proposal)

**Testing**: JUnit 5, WebMvc tests, Testcontainers (PostgreSQL 17, RabbitMQ); Vitest and Testing Library for the web

**Target Platform**: the Docker Compose stack of `infra/dev/compose.yaml`, development and production VMs

**Project Type**: web service (`core`) and web application (`web`)

**Performance Goals**: SC-008: 95% of consultations under 2 seconds (TD-05)

**Constraints**: one disruption per request key under concurrency; `core` starts without the broker; consultation works
without disruptions; migration valid on PostgreSQL and H2; no password or token in logs

**Scale/Scope**: 4 operations, 1 new page, 4 changed consultations, 1 event; feature freeze 2026-12-04

## Constitution Check

*GATE: checked before research and again after design (2026-12-02). Result: pass, with open questions below.*

| Principle | Check | Result |
|---|---|---|
| I. Traceable requirements | FR cite their source; C (student), A and O separated from team decisions; P-01 to P-12 recorded | Pass |
| II. Vertical deliveries | Storage, API, event, staff and passenger pages | Pass (to be shown by `validation.md`) |
| III. Boundaries and contracts | [contracts/](contracts/); `core` owns the tables; asynchronous event | Pass |
| IV. Failures, consistency, repetition | P-05 to P-09: repetition, interleaved closure, broker and `core` down | Pass |
| V. Independent verification of AI | Tests in [quickstart.md](quickstart.md), seen failing first; team review | Pass |
| VI. CI and delivery | Existing CI of `core` and `web`; no workflow change | Pass |
| VII. Operations | Versioned configuration; structured errors; existing secret `RABBITMQ_PASSWORD` | Pass |
| VIII. Evidence | Prompt log; `tasks.md`, `validation.md` later | Pass |

## Decisions (local to this plan)

| Id | Decision |
|---|---|
| P-01 | In `core`, package `metro.core.disruptions`, migration `V8`, H2-compatible |
| P-02 | Effects computed in `core`, merged by the web |
| P-03 | `ServiceDayCalendar` in `core`, same rule as the web |
| P-04 | Local times in, instants stored; trip period from the trip |
| P-05 | Claim the request key first, then judge time and network |
| P-06 | Closing is one conditional update; an ended disruption cannot be closed |
| P-07 | Reads need no lock |
| P-08 | Outbox as in `ticketing`; `core` does not wait for the broker |
| P-09 | Server-only web client, no cache, warning on failure |
| P-10 | Delayed departures follow their expected time |
| P-11 | Stops page marks what is active now |
| P-12 | Only the effects are public |

## Open Questions

O-01 to O-06 are in the [spec](spec.md#open-questions). Their effect on the work, and two new ones:

| Id | Question | Proposal | Who answers | Blocks |
|---|---|---|---|---|
| O-01 | U4 envelope | 008's proposal | team (U4) | freezing the event contract |
| O-02 | Is closing announced? | No | team (U4), 009 | 009's behaviour after a closure |
| O-03 | Handover of 004 | Record in `Team-Plan.md` | @MikeCelos, team | merge |
| O-04 | RabbitMQ variables for `core` in `infra/dev/compose.yaml`, no `depends_on` | Yes | @rodrigomanao | publication on the VMs; not the rest |
| O-05 | Period as a scope by itself | No | team | nothing in the minimum |
| O-06 | No editing | Accept | team | nothing in the minimum |
| O-07 | Does the event need the stops served by a line or trip, for stop subscribers? | Not in version 1; fields may be added | owner of 009 | matching by stop in 009 |
| O-08 | 009 declares its queue before disruptions matter, since earlier events reach nobody | Yes | owner of 009 | 009 |

`V8` needs the review of @hramos08.

## Deviation from the team process

`Team-Plan.md` asks for a reviewed specification, a plan approved by the affected owners, and U4, before 004 is built.
On 2026-12-02 the student chose to start the code before them, because of the freeze of 2026-12-04. **Risk**: a change
to the event contract, to `V8` before it is merged, or to C-01 to C-04 and A-01 to A-15 means rework. Nothing is merged
without the reviews. Playwright, which `Team-Plan.md` also asks for, does not exist in the web; the journeys are run
through the gateway (T034) and the Playwright test is left to 012, reported as not done here.

## Delivery order

The freeze is in two days, so the work lands in three parts that can each be shown: (1) record, close and list, with the
event written to the outbox; (2) effects and passenger pages; (3) publication through the broker. The staff page is in
part 1. If time ends, part 3 is the last one, and what is missing is reported as not delivered.

## Project Structure

### Documentation (this feature)

```text
.ai/sdd/specs/004-disruptions/
├── spec.md
├── plan.md              # this file
├── research.md          # P-01 to P-12
├── data-model.md
├── quickstart.md
├── contracts/
│   ├── disruptions-api.yaml
│   └── disruption-created.md
├── checklists/requirements.md
└── tasks.md             # next: /speckit-tasks
```

### Source Code (repository root)

```text
Backend/services/core/
├── pom.xml                          # + RabbitMQ
├── src/main/java/metro/core/
│   ├── disruptions/                 # controller, service, repository, effects, calendar
│   ├── events/                      # outbox, publisher, exchange
│   └── security/                    # public path, error codes, field errors
├── src/main/resources/application.properties
├── src/main/resources/db/migration/V8__disruptions.sql
└── src/test/java/metro/core/{disruptions,events}/

Frontend/apps/web/
├── app/api/staff/trips/             # trips of a line and date, for the form
├── app/staff/disruptions/           # staff page, linked from app/staff/page.tsx
├── app/lines/[lineId]/{stops,timetables}/  app/LineStopsView.tsx  app/LineTimetableView.tsx
├── app/api/{departures,journeys}/   app/StationDepartures.tsx  app/timetables/JourneyPlanner.tsx
├── app/ui/                          # disruption marks and warning
├── lib/disruptions-api.ts  lib/departures.ts
└── tests/

infra/dev/compose.yaml               # core: RabbitMQ variables (O-04)
```

**Structure Decision**: existing `core` and `web`; no new component. `app/staff/page.tsx`, `globals.css` and the prompt
log are also changed by PR #97; `main` is merged into this branch when that one lands.

## Complexity Tracking

No violations to justify.
