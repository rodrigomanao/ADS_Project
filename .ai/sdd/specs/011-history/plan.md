# Implementation Plan: History

**Branch**: `011-history` | **Date**: 2026-12-05 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `.ai/sdd/specs/011-history/spec.md`

**Status**: Built 2026-12-05 (tasks.md); awaiting review by the student and by the owners of the operations changed (004, 006/007, 009).

## Summary

Every TD-06 record is already kept, without deletion, by the service that owns it. This feature adds read-only
operations in those same services — `ticketing` (validations, tickets and state changes), `core` (disruptions in a
period, timetable versions) and `notification` (processed changes and subscription counts, no passenger identified) —
and two web pages that compose them: `/staff/history` and `/account/history`. No table, migration, event or new
service. A test per service guards that nothing deletes a history record. Decisions: [research.md](research.md).

## Technical Context

**Language/Version**: Java 21, Spring Boot 4.2.0 (`core`, `ticketing`, `notification`); TypeScript, Next.js 16.4,
React 19.3 (`web`)

**Primary Dependencies**: none new; the JDBC, security and resource-server setup already in each service

**Storage**: shared PostgreSQL 17, schemas `core`, `ticketing`, `notification` (TD-02); read only, no migration;
[data-model.md](data-model.md)

**Messaging**: none

**Testing**: JUnit 5, WebMvc tests, Testcontainers PostgreSQL (as in 004, 007, 009); Vitest and Testing Library for the
web; source-scan test per service (H-09)

**Target Platform**: the Docker Compose stack of `infra/dev/compose.yaml`, development and production VMs

**Project Type**: three web services and the web application

**Performance Goals**: SC-003 — 95% of history consultations of one service day under 2 s at the load of TD-05

**Constraints**: read-only (FR-013); each part works when another service is down (FR-015); passenger answers select by
the token's `sub` (FR-014); staff answers about notifications carry no account id (C-02); changes to existing
operations are additive only

**Scale/Scope**: 7 new operations, 3 changed operations (additive), 2 new pages, 2 links; demonstration data volume

## Constitution Check

*GATE: checked before Phase 0 and again after Phase 1.*

| Principle | Check | Result |
|---|---|---|
| I. Traceable requirements | Every FR cites RF-21/RNF-07/TD-06 and its source; C-01, C-02 recorded with the student's answer; assumptions A-01 to A-07 | Pass |
| II. Vertical deliveries | US1 to US4 each cross service, web and test; US1 and US2 form the minimum | Pass |
| III. Boundaries and contracts | Each service reads only its own schema (H-01); [contracts/history-api.yaml](contracts/history-api.yaml) lists every operation, with `x-service` and `x-access` | Pass |
| IV. Failures and repetition | Read-only, so no duplicate effect; a part whose service is down is shown unavailable (H-02); a repeated request appears once (FR-002, keys of 006/007) | Pass |
| V. Verification of AI | Plan drafted by an agent; review by the student and owners required before tasks | Pending review |
| VI. CI/CD | No pipeline change; tests run in the existing `verify` jobs | Pass |
| VII. Operations | No new configuration or secret; errors carry `correlationId` as today | Pass |
| VIII. Evidence | Prompts recorded in `Registo-de-Prompts.md`; validation evidence in `validation.md` after build | Pass |

Post-design re-check: unchanged; no violation, so Complexity Tracking is empty.

## Project Structure

### Documentation (this feature)

```text
.ai/sdd/specs/011-history/
├── spec.md
├── plan.md               # this file
├── research.md           # H-01 to H-10
├── data-model.md         # tables read and views returned
├── quickstart.md         # validation scenarios
├── contracts/
│   └── history-api.yaml  # all operations, per service
├── checklists/
│   └── requirements.md
└── tasks.md              # next: /speckit-tasks
```

### Source Code (repository root)

```text
Backend/services/ticketing/src/main/java/metro/ticketing/
├── history/                              # new
│   ├── StaffHistoryController.java       # GET /api/v1/staff/history/validations
│   ├── OwnHistoryController.java         # GET /api/v1/history/tickets, /api/v1/history/validations
│   ├── TicketHistory.java                # state changes + derived EXPIRED (H-06)
│   └── HistoryCursor.java                # period check, keyset cursor (H-04)
├── validation/ValidationRepository.java  # + period, ticketId and account queries
├── validation/StaffValidationController  # ticket answer gains price, name, stateChanges (additive)
└── tickets/TicketRepository.java         # + state changes of a ticket / of an account

Backend/services/core/src/main/java/metro/core/
├── disruptions/DisruptionController      # optional from/to (additive)
├── disruptions/DisruptionService/Repo    # period selection
└── timetable/StaffTimetableVersionsController.java + query   # new: list and one version

Backend/services/notification/src/main/java/metro/notification/
├── history/StaffHistoryController.java   # new: changes, subscription counts
├── history/HistoryRepository.java        # new: counts, no account ids
└── inbox/Notification.java, InboxRepository  # + readAt (additive)

Each service: src/test/.../history/*Test.java, plus NoDeletionTest.java (H-09)

Frontend/apps/web/
├── app/staff/history/page.tsx            # tabs: validations, tickets, disruptions, timetables, notifications
├── app/account/history/page.tsx          # tabs: tickets, validations, notifications
├── app/staff/page.tsx, app/account/page.tsx   # links
└── lib/history-api.ts                    # server-side calls with the session token, one per part
```

**Structure Decision**: no new component. Operations go in the service that owns the data (TD-02); the web composes
them, as the existing staff and account pages do.

## Delivery order

1. **US1 + US2 (P1, minimum)**: `ticketing` operations, ticket answer extension, both pages with their ticketing parts.
2. **US3 (P2)**: `core` period filter and timetable versions; staff page tabs.
3. **US4 (P2)**: `notification` counts and `readAt`; staff tab and passenger notifications tab.
4. **Cross-cutting**: no-deletion tests in the three services; access tests (SC-002); unavailability test (SC-004);
   load check of SC-003 with 012 if available.

## Risks and open items

- **R-01**: changing operations of 004, 007 and 009 (additive) needs those owners' review (A-04).
- **R-02**: confirmed while building: 003's stop-order change deletes and rewrites stop times of every version of a
  direction (H-09). Listed as known in core's `NoDeletionTest`; the owner of 003 decides whether to keep it.
- **R-03**: Team-Plan dates 011 for Dec 1–4; the build follows the freeze, so US3 and US4 may be reported as not
  delivered (RF-21 is a candidate requirement).
- **O-01**: confirm with @rodrigomanao the place of the two links in the web navigation (010).

## Complexity Tracking

No violations.
