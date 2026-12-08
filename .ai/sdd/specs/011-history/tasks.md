---
description: "Tasks of feature 011 history"
---

# Tasks: History

**Input**: [plan.md](plan.md), [spec.md](spec.md), [research.md](research.md), [data-model.md](data-model.md),
[contracts/history-api.yaml](contracts/history-api.yaml), [quickstart.md](quickstart.md)

**Tests**: requested by the spec (SC-001 to SC-006) and by `AGENTS.md`; each story has its tests.

**Format**: `[ID] [P?] [Story] Description`. A task is marked done only when its check was run.

## Phase 1: Setup

- [x] T001 Read the existing code the plan reuses: `ValidationRepository`, `TicketRepository`,
  `StaffValidationController` (ticketing); `DisruptionRepository`, `DisruptionController`, `JdbcTimetableRepository`
  (core); `InboxRepository`, `InboxController`, `SubscriptionRepository` (notification); `lib/validations-api.ts`,
  `lib/notifications-api.ts`, `app/staff/validations/page.tsx` (web). No file changes.

## Phase 2: Foundational

- [x] T002 [P] Period rule of H-04 in `Backend/services/ticketing/src/main/java/metro/ticketing/history/Period.java`:
  `from` and `to` required, `from ≤ to`, at most 31 service days ("`to` at most 30 days after `from`"); otherwise
  `ApiException(INVALID_PARAMETER)`; unit test `history/PeriodTest.java`.
- [x] T003 [P] Same rule in `Backend/services/notification/src/main/java/metro/notification/history/Period.java`
  with `PeriodTest.java`. Built: tested through `StaffHistoryTest` (400 `INVALID_PARAMETER`), no separate `PeriodTest`.
- [x] T004 [P] Same rule in `Backend/services/core/src/main/java/metro/core/disruptions/Period.java` (both
  parameters or neither) with `PeriodTest.java`. Built: tested through `HistoryApiTest`, no separate `PeriodTest`.

## Phase 3: User Story 1 — Staff consult tickets and validations (P1) 🎯 MVP

**Goal**: FR-001 to FR-005. **Independent test**: quickstart scenarios 3 to 5.

- [x] T005 [US1] `ValidationRepository` (ticketing): a period filter (`service_date BETWEEN :from AND :to`, optional
  `lineId`, `tripId`, `ticketId`, `result`), keyset page "newest first" on (`decided_at` DESC, `id`) with an opaque
  `before` cursor, and totals for the whole filter.
- [x] T006 [US1] `TicketRepository.stateChanges(ticketId)` and `stateChangesOfAccount(accountId)` from
  `ticket_state_change` ordered by `changed_at`, `id`.
- [x] T007 [US1] `history/TicketHistory.java`: ticket fields plus `stateChanges[]` (`status`, `at`, `derived`); adds
  `EXPIRED` at `expiresAt`, `derived: true`, when now ≥ `expiresAt` and the ticket is not `USED` (H-06).
- [x] T008 [US1] `history/StaffHistoryController.java`: `GET /api/v1/staff/history/validations` (staff only, page of
  50, `ValidationDecision` of 007 per record, `accepted`, `refused`, `before`).
- [x] T009 [US1] `StaffValidationController.ticket`: add `name`, `pricePaidCents`, `stateChanges` (additive; existing
  fields unchanged).
- [x] T010 [US1] Test `history/StaffValidationHistoryTest.java`: period over two days, filters, totals, paging with
  cursor, 31-day limit, bad cursor, access (401/403), no account id in answers; and the ticket answer's new fields.

## Phase 4: User Story 2 — Passenger "my history" (P1)

**Goal**: FR-010 to FR-012, FR-014. **Independent test**: quickstart scenarios 1 and 2.

- [x] T011 [US2] `ValidationRepository.ofAccount(accountId, before, limit)`: attempts of the caller, accepted and
  refused (C-01), newest first.
- [x] T012 [US2] `history/OwnHistoryController.java`: `GET /api/v1/history/tickets` and
  `GET /api/v1/history/validations` (passenger only; select by the token's `sub`).
- [x] T013 [US2] Test `history/OwnHistoryTest.java`: own tickets with state changes (purchase, use, derived expiry),
  own attempts with refused reasons, another account's records never shown, staff and visitors refused.
- [x] T014 [P] [US2] Web `lib/history-api.ts`: server-side calls for tickets, validations, notifications (with
  `readAt`), each returning `{ ok, data }` or `{ ok: false, unavailable }`.
- [x] T015 [US2] Web `app/account/history/page.tsx` (+ components): tabs Tickets, Validations, Notifications; a
  refused attempt labelled "Not a use of the ticket"; a part whose service fails says it is unavailable; empty state
  text; link from `app/account/page.tsx`. Tests next to the page.

## Phase 5: User Story 3 — Staff consult disruptions and timetables (P2)

**Goal**: FR-006, FR-009. **Independent test**: quickstart scenarios 6 (disruptions) and 7.

- [x] T016 [US3] `DisruptionRepository.inPeriod(start, end)` (core): period overlaps, or created or closed in it
  (Lisbon days); `DisruptionController.list` takes optional `from`/`to` (both or neither, ≤ 31 days).
- [x] T017 [US3] `timetable/TimetableVersionHistory.java` repository methods: list versions of a line, direction and
  kind of day (`effective_from` DESC, source columns nullable, `inEffect` for today in Lisbon); one version with its
  trips (reusing the trip read of `JdbcTimetableRepository`).
- [x] T018 [US3] `timetable/StaffTimetableVersionsController.java`: the two `versions` operations (staff only; 404 for
  an unknown line, direction or version; 400 for an unknown kind of day).
- [x] T019 [US3] Tests `disruptions/DisruptionHistoryTest.java` and `timetable/TimetableVersionHistoryTest.java`. Built: merged into
  one `HistoryApiTest.java` (one Spring context; two exhausted the database connections).
- [x] T020 [US3] Web staff tabs Disruptions and Timetables in `app/staff/history/`.

## Phase 6: User Story 4 — Staff consult subscriptions and notifications (P2)

**Goal**: FR-007, FR-008, FR-012 (`readAt`). **Independent test**: quickstart scenarios 6 (counts), 8 and 9.

- [x] T021 [US4] `history/HistoryRepository.java` (notification): processed changes of a period with kind
  (`SCHEDULE` if a `schedule_change` row exists, else `DISRUPTION`), `processedAt`, `notified`, `read`, and the
  content of one notification without `because` (H-07); subscription counts of a target (`active`, `cancelled`, per
  Lisbon day `created` and `cancelled`). No account id selected into any answer.
- [x] T022 [US4] `history/StaffHistoryController.java`: `GET /api/v1/staff/history/changes` and
  `GET /api/v1/staff/history/subscriptions` (staff only).
- [x] T023 [US4] `Notification` gains `readAt`; `InboxRepository.page` selects it (additive).
- [x] T024 [US4] Tests `history/StaffHistoryTest.java` and an `InboxTest` assertion for `readAt`. Built: the `readAt`
  assertion is in `StaffHistoryTest`.
- [x] T025 [US4] Web staff tab Notifications (changes with counts; subscription counts for a line, stop or trip).

## Phase 7: Polish and cross-cutting

- [x] T026 [P] `NoDeletionTest.java` in each service (H-09): scans `src/main` and the migrations for `DELETE` or
  `TRUNCATE` on the TD-06 tables of that service; core's exceptions, if any, are listed with their reason (R-02).
- [x] T027 Web `app/staff/history/page.tsx` tab shell, Validations and Tickets tabs, link from `app/staff/page.tsx`
  (US1 web part).
- [x] T028 Run `./mvnw verify` in the three services and lint, typecheck, test and build in the web; record results.
- [ ] T029 Run quickstart scenarios on `make up` in the browser; record in `validation.md`. Partly done 2026-12-05: run through the API (see validation.md); signed-in pages not checked in the browser. **Partly 2026-12-08** (by the agent; see `validation.md`): run on the development deployment in Chrome: 1 to 5 and 8 passed, 6 adapted, 10 partly; 7 and 9 not run.
- [x] T030 Update contract, research, specs README, Team-Plan and prompt log.

## Dependencies

- Phase 2 before the stories. US1 and US2 share `ticketing` (T005, T006 before T011, T012). US3 (core) and US4
  (notification) are independent of US1 and US2 and of each other. Web tasks need their service operations.

## Parallel opportunities

- T002, T003, T004; then the `ticketing`, `core` and `notification` phases can run side by side; T014 with T016–T019.

## Implementation strategy

MVP = US1 + US2 (both P1). Then US3, then US4, then Phase 7.
