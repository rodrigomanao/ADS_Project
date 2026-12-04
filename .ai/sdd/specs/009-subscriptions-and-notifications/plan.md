# Implementation Plan: Subscriptions and Notifications

**Branch**: `009-subscriptions-and-notifications` | **Date**: 2026-12-03 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `.ai/sdd/specs/009-subscriptions-and-notifications/spec.md`

**Status**: Draft, awaiting review by the student and the affected owners. US1 to US3 are built. US4 is planned for the
proposal of `ScheduleChanged` (P-11, P-12), and built. T039: @hramos08 and @MikeCelos answered by WhatsApp; they keep the
contract as it is, and a change of stops publishes no event (stated by the student on 2026-12-04).

## Summary

`notification` keeps subscriptions, preferences and the inbox in its schema. It checks and copies a target with `core`
when a passenger subscribes, consumes `DisruptionCreated`, matches it locally and stores one notification per affected
passenger. The web adds two passenger pages. Decisions and alternatives: [research.md](research.md).

## Technical Context

**Language/Version**: Java 21, Spring Boot 4.2.0 (`notification`); TypeScript, Next.js 16, React 19 (`web`)

**Primary Dependencies**: `notification` gains those of `ticketing` (JDBC, Flyway, PostgreSQL, RabbitMQ, security,
resource server, validation; Testcontainers for tests), versions managed by the Spring Boot parent. `web`: none.

**Storage**: shared PostgreSQL 17, schema `notification` (TD-02), migration `V1`; [data-model.md](data-model.md)

**Messaging**: RabbitMQ of U6; envelope of 008 (a U4 proposal)

**Testing**: JUnit 5, WebMvc tests, Testcontainers (PostgreSQL 17, RabbitMQ); Vitest and Testing Library for the web

**Target Platform**: the Docker Compose stack of `infra/dev/compose.yaml`, development and production VMs

**Project Type**: web service (`notification`) and web application (`web`)

**Performance Goals**: SC-007 (10 seconds, testing bound); SC-008: 95% of inbox consultations under 2 seconds (TD-05)

**Constraints**: one notification per passenger and disruption under concurrency; no lost notification; starts and answers
without the broker and without `core`; `core` unchanged; no password or token in logs

**Scale/Scope**: 8 operations, 1 consumer, 2 new pages, 1 changed page; feature freeze 2026-12-04

## Constitution Check

*GATE: checked before research and again after design (2026-12-03). Result: pass, with open questions below.*

| Principle | Check | Result |
|---|---|---|
| I. Traceable requirements | FR cite their source; C (student), A and O apart from team decisions; P-01 to P-11 recorded | Pass |
| II. Vertical deliveries | Storage, API, consumer and passenger pages | Pass (to be shown by `validation.md`) |
| III. Boundaries and contracts | [contracts/](contracts/); own schema; independent service | Pass |
| IV. Failures, consistency, repetition | P-02 to P-05, P-08, P-09 | Pass |
| V. Independent verification of AI | Tests in [quickstart.md](quickstart.md), seen failing first; team review | Pass |
| VI. CI and delivery | `notification` is already in the CI and the deployment; no workflow change | Pass |
| VII. Operations | Versioned configuration; existing secrets; failures logged and set aside | Pass |
| VIII. Evidence | Prompt log; `tasks.md`, `validation.md` later | Pass |

## Decisions (local to this plan)

| Id | Decision |
|---|---|
| P-01 | In `notification`, schema `notification`, migration `V1` |
| P-02 | Account from the token; no identifiers of other people's data |
| P-03 | Target checked and copied with `core` when subscribing |
| P-04 | Partial unique index; cancelled rows kept |
| P-05 | Claim, match and notify in one transaction |
| P-06 | Matching without Spring or SQL, rules of 004 for trips |
| P-07 | Notification content stored as processed, with names |
| P-08 | Database failures tried again without limit; the rest to dead letters |
| P-09 | Pages of 50; marking by the identifiers shown |
| P-10 | Two passenger pages; unread number only in the passenger area |
| P-11 | US4: own queue, migration `V2`, ends of trip subscriptions calculated from first service days |
| P-12 | 003 T023: published through the outbox of `core`, with a lock between staff changes; own branch |

## Open Questions

O-01 to O-06, and O-09 (staff consultation, 011), are in the [spec](spec.md#open-questions). New ones:

| Id | Question | Proposal | Who answers | Blocks |
|---|---|---|---|---|
| O-05 | `NOTIFICATION_API_URL` of `web` in `infra/dev/compose.yaml` (and the local override) | Add one line to each | @rodrigomanao | the pages on the VMs |
| O-07 | Is a stop told of a delay or cancellation of one trip that does not call there? | **Answered 2026-12-03 by the student**: no (C-13) | — | — |
| O-08 | Are database failures tried again without limit, unlike `events.md` §3? | Yes | team (U4) | nothing |

## Deviation from the team process

As in 004 (C-11): code starts before the reviewed specification, the approved plan and U4, because of the freeze of
2026-12-04. **Risk**: rework. Nothing is merged without the reviews. Playwright did not exist in the web when this was planned (pull request
101 adds it); journeys are run through the gateway and the Playwright test is left to 012, reported as not done here.

**Deployment risk**: the deployment checks `/health` of `notification`; a migration or start that fails returns the whole
environment to the previous version.

## Delivery order

(1) base of the service; (2) subscriptions and preferences, with their page; (3) consumer and matching; (4) inbox, with its
page; (5) validation. Each can be shown. If time ends, first US4, then the trip rules of FR-010 that need the calendar are cut
and reported as not delivered.

## Project Structure

### Documentation (this feature)

```text
.ai/sdd/specs/009-subscriptions-and-notifications/
├── spec.md
├── plan.md              # this file
├── research.md          # P-01 to P-12
├── data-model.md
├── quickstart.md
├── contracts/
│   ├── notification-api.yaml
│   ├── disruption-consumer.md
│   └── schedule-consumer.md
├── checklists/requirements.md
└── tasks.md
```

### Source Code (repository root)

```text
Backend/services/notification/
├── pom.xml
├── src/main/java/metro/notification/
│   ├── security/        # as in ticketing
│   ├── events/          # queue, envelope, retries, listener
│   ├── network/         # public API of core, target copies
│   ├── subscriptions/   # subscriptions and preferences
│   └── inbox/           # processing, matching, calendar, notifications
├── src/main/resources/application.properties
├── src/main/resources/db/migration/V1__subscriptions_and_notifications.sql
└── src/test/java/metro/notification/

Frontend/apps/web/
├── app/account/notifications/  app/account/subscriptions/  app/account/page.tsx
├── lib/notifications-api.ts
└── tests/

infra/dev/compose.yaml  infra/local/compose.override.yaml   # web: one variable (O-05)
```

**Structure Decision**: existing `notification` and `web`; `core`, the gateway and the workflows are not changed on this
branch (T023 of 003 is another one). The work
on 003 may change `globals.css` and the prompt log; `main` is merged into this branch when it lands.

## Complexity Tracking

No violations to justify.
