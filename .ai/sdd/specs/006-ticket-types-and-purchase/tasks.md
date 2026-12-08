# Tasks — Ticket Types and Purchase (006)

**Input**: [spec.md](spec.md), [plan.md](plan.md), [research.md](research.md), [data-model.md](data-model.md),
[contracts/](contracts/), [quickstart.md](quickstart.md)
**Status**: `[x]` = done **and** its completion condition was checked; `[~]` = done but not checked yet (reason
given); `[ ]` = not done.
**Format**: `- [ ] T### [P?] [US#] Action in path — completion condition [ids]`. `[P]` = can run in parallel with the
other `[P]` tasks of the same phase.
**Tests**: required (constitution V). Each test is written right before the task that makes it pass, and seen
failing (a compilation error for a class that does not exist yet counts). Java tests are not written ahead of other
tasks: one that does not compile stops every test of `ticketing`.
**Paths**: `T/` = `Backend/services/ticketing/src/main/java/metro/ticketing/`, `TT/` =
`Backend/services/ticketing/src/test/java/metro/ticketing/`, `W/` = `Frontend/apps/web/`. Test classes are named
`*Test` (the build runs surefire only).

## Phase 1 — Setup

- [x] T001 Bring the code of PR #92 into branch `006-ticket-types-and-purchase` (merge `main` after #92 is merged; before that only if the feature owner says so) — `./mvnw verify` in `Backend/services/ticketing` passes with 008's tests and before any 006 code. [P-02; O-04] **Done 2026-12-02**: `main` (`e1ac9eb`) merged in `2c532a2`; `./mvnw verify` there: BUILD SUCCESS, 52 tests, 0 Checkstyle violations.
- [ ] T002 [P] Show [spec.md](spec.md), `contracts/ticket-purchased.md` and O-03 to the team and record answers in `.ai/sdd/specs/006-ticket-types-and-purchase/plan.md` — O-02 and O-03 have a recorded answer or an assumption labelled as such. [C-01 to C-03; A-01 to A-05; O-02; O-03]

## Phase 2 — Foundation (blocks every story)

- [x] T003 Write `TT/tickets/TicketMigrationTest.java` (Testcontainers PostgreSQL) for `V2`: the two initial rows of `data-model.md`; a third type, a price of 0 or 100 001, an empty name or conditions, an invalid status and a second ticket with the same `account_id` and `purchase_request_id` are rejected; the same key with another account is accepted — seen failing before T004. [FR-001; FR-005; FR-014; FR-018] **Done 2026-12-02**: `TicketMigrationTest`, 19 cases, all seen failing (tables missing) before `V2`.
- [x] T004 Create `Backend/services/ticketing/src/main/resources/db/migration/V2__tickets.sql` with the tables of `data-model.md`: `ticket_type` (`code` "`SINGLE` or `PASS_24H`"; `name` "1 to 100 characters after trimming"; `price_cents` "1 to 100 000"; `conditions` "1 to 1000 characters after trimming"; `on_sale`; `version` "starts at 1"; `updated_at`), `ticket` (`purchase_request_id` "unique with `account_id`"; `status` "`ACTIVE` or `USED`"; `expires_at` optional) and `ticket_state_change` — T003 passes. Depends on T001, T003. [FR-001; FR-004; FR-005; FR-018; P-01; P-04; P-05; P-06; O-01] **Done 2026-12-02**: T003 passes (19). Also refuses a name over 100 or conditions over 1000 characters and a state change of an unknown ticket.
- [x] T005 Extend `T/security/ErrorCode.java`, `ApiError.java`, `ApiErrorHandler.java` and `ErrorResponseWriter.java` with `VALIDATION_FAILED` (400, `fieldErrors`, for invalid bodies; 008 keeps `INVALID_PARAMETER`), `TICKET_TYPE_NOT_FOUND` (404), `TICKET_TYPE_NOT_ON_SALE`, `PRICE_CHANGED`, `PURCHASE_REQUEST_REUSED` and `TICKET_TYPE_CHANGED` (409), with `TT/security/ApiErrorHandlerTest.java` — body, status and correlation id per code; a malformed JSON body is `VALIDATION_FAILED`; 008's error answers unchanged. Depends on T001. [FR-006; FR-014; tickets-api.yaml; 005 access-token.md section 4] **Done 2026-12-02**: `ApiErrorHandlerTest`, 12 cases, 9 seen failing first (the other 3 check that 008's answers stay). A value of the wrong type names its field and never shows the value. `ErrorResponseWriter` needed no change. `./mvnw verify`: BUILD SUCCESS, 83 tests, 0 Checkstyle violations.

## Phase 3 — US1: Passenger buys a ticket (P1)

**Goal**: types on sale are public and a passenger buys one ticket per request key.
**Independent test**: buy a single ticket, repeat the request, find exactly one ticket and one event.

### API and event

- [x] T006 [US1] Write `TT/tickets/TicketTypesTest.java`: `GET /api/v1/ticket-types` without a token answers the types on sale with `validity` and `permittedTrips` of `tickets-api.yaml`; a type off sale is absent — seen failing before T007. [FR-001; FR-002; A-01] **Done 2026-12-02**: `TicketTypesTest`, 3 tests, seen failing first (401).
- [x] T007 [US1] Implement `TicketTypeCode`, `TicketType`, `TicketTypeRepository` and `TicketTypeController` in `T/tickets/` and make `GET /api/v1/ticket-types` public in `T/security/SecurityConfig.java` — T006 passes and 008's access tests still pass. Depends on T004. [FR-001; FR-002; P-02] **Done 2026-12-02**: T006 passes; 008's access tests still pass.
- [x] T008 [US1] Write `TT/tickets/PurchaseFlowTest.java` (Testcontainers PostgreSQL and RabbitMQ): one purchase stores the ticket, price, conditions, server time, 720-hour expiry for `SINGLE` and none for `PASS_24H`, one state change and one event; 2 and 10 repetitions, in sequence and in parallel → one ticket, one event, same id; same key with another type or price → `PURCHASE_REQUEST_REUSED`; same key with another account → its own ticket; repetition after a price or sale change → first ticket; changed price, or type off sale → refused and nothing stored; `core` address unreachable → purchase works; broker stopped → purchase works and the event is published after it returns, with the fields of `ticket-purchased.md` — seen failing before T009. [FR-003 to FR-005; FR-007; FR-008; FR-016; FR-017; SC-001; SC-003; SC-005] **Done 2026-12-02**: `PurchaseFlowTest`, 15 tests, seen failing first (classes missing). The broker is stopped and started with `rabbitmqctl`; the address of `core` is unreachable in every test.
- [x] T009 [US1] Implement `Ticket`, `TicketRepository` and `PurchaseService` in `T/tickets/` with the five steps of P-03 in one transaction, an injected clock, and routing key `ticket.purchased.v1` in `T/events/EventsConfig.java` — T008 passes. Depends on T007. [FR-003 to FR-005; FR-007; FR-008; FR-016; FR-018; P-03; P-05; P-06; P-08] **Done 2026-12-02**: T008 passes. A repetition answers the same times because the purchase time is cut to the precision of PostgreSQL. `Ticket.stateAt` (P-06) is already here because the answer of a purchase needs it; T015 tests its boundaries. **Corrected 2026-12-02** (review of PR #95 by @MikeCelos): a retry that missed the ticket and locked the type after the first purchase and a staff change were confirmed answered `PRICE_CHANGED` or `TICKET_TYPE_NOT_ON_SALE`; the ticket is now looked for again after the lock. `PurchaseRetryRaceTest` (2 cases) was seen failing with both codes.
- [x] T010 [US1] Write `TT/tickets/PurchaseControllerTest.java`: 201 for a passenger; no token, expired token or a token signed with another key → 401; staff → 403; missing or malformed field → `400 VALIDATION_FAILED` per field; unknown type → 404; each 409 of the contract — seen failing before T011. [FR-003; FR-006; FR-007; FR-008; SC-002] **Done 2026-12-02**: `PurchaseControllerTest`, 20 tests, seen failing first. It found a defect: a price of 150.9 was cut to 150; fixed with `spring.jackson.deserialization.accept-float-as-int=false`.
- [x] T011 [US1] Implement `POST /api/v1/tickets` in `T/tickets/TicketController.java` with `@PreAuthorize("hasRole('PASSENGER')")` and `sub` as the account — T010 passes. Depends on T005, T009. [FR-003; FR-006; P-11] **Done 2026-12-02**: T010 passes. `./mvnw verify`: BUILD SUCCESS, 121 tests, 0 Checkstyle violations. Not yet tried on a running stack.

### Pages

- [x] T012 [P] [US1] Write `W/tests/tickets.test.tsx`: types with price in euros; visitor sees a sign-in link and staff no buy button; the purchase sends the rendered `purchaseRequestId` and price; a lost answer keeps the same key and the message leads to "my tickets"; after a reload the stored request is repeated with the same key, type and price, and it is removed after a confirmation or a refusal, or when the account differs; success gives a new key; `PRICE_CHANGED` shows the new price and needs a new confirmation; `TICKET_TYPE_NOT_ON_SALE` message; 401 → expired-session route; `ticketing` unavailable message — seen failing before T014. [FR-002; FR-003; FR-005 to FR-008; FR-017; P-09] **Done 2026-12-02**: `tickets.test.tsx`, 15 cases, seen failing first (no page).
- [x] T013 [US1] Write `W/tests/tickets-api.test.ts` (bearer token, 5-second timeout, no automatic retry, error mapping, 401, unavailable, cents to euros and back) and then implement `W/lib/tickets-api.ts` (server code, `TICKETING_API_URL`) — the test is seen failing first and then passes, without any page. Depends on the contract. [FR-017; P-04; P-09] **Done 2026-12-02**: `tickets-api.test.ts`, 30 cases, seen failing first, then passing without any page.
- [x] T014 [US1] Create `W/app/tickets/page.tsx` with its form and server action, and the link in `W/app/ui/SiteHeader.tsx` — T012 passes. Depends on T012, T013; contract of T011. [FR-002; FR-003; FR-005; FR-007; FR-008; P-09] **Done 2026-12-02**: T012 passes. Tried by the agent in a browser on a local stack built from branch `006-web-passenger`: types as visitor; a purchase; a purchase whose answer was lost (`ticketing` paused), then a reload and "Finish this purchase" -> one pass and one event in the database; a purchase with `core` stopped; with `ticketing` stopped the page says so and `/` and `/timetables` answer 200. A 401 leads to `/api/session/expired`; that route of 005 redirects to `http://0.0.0.0:3000` in the container (defect found here, not fixed yet).

## Phase 4 — US2: Passenger consults their tickets (P1)

**Goal**: a passenger sees all and only their own tickets, with the right state.
**Independent test**: buy with two accounts; each sees only its own.

- [x] T015 [P] [US2] Write `TT/tickets/OwnTicketsTest.java` (PostgreSQL, clock under test): newest first; two accounts; empty list; single ticket `ACTIVE` just before and `EXPIRED` at 30 days, still listed later; pass with no expiry `ACTIVE` after a year; pass with a past `expires_at` (set directly in the test) `EXPIRED`; `USED` wins over expiry; no token → 401, staff → 403 — seen failing before T017. [FR-006; FR-009 to FR-011; FR-018; SC-002] **Done 2026-12-02**: `OwnTicketsTest`, 11 tests, 10 seen failing first (405; the visitor case already answered 401).
- [x] T016 [P] [US2] Write `W/tests/my-tickets.test.tsx`: every field of FR-010; no expiry shown for an unused pass; empty list leads to `/tickets`; unavailable message; 401 → expired-session route — seen failing before T018. [FR-009; FR-010; FR-017] **Done 2026-12-02**: `my-tickets.test.tsx`, 10 cases, seen failing first (no page).
- [x] T017 [US2] Implement `GET /api/v1/tickets` in `T/tickets/TicketController.java` and the computed state in `T/tickets/Ticket.java` — T015 passes. Depends on T011. [FR-009 to FR-011; P-06; P-11] **Done 2026-12-02**: T015 passes. The computed state came with T009. `./mvnw verify`: BUILD SUCCESS, 132 tests, 0 Checkstyle violations. Not yet tried on a running stack.
- [x] T018 [US2] Create `W/app/account/tickets/page.tsx`, linked from `W/app/account/page.tsx` and from a confirmed purchase — T016 passes. Depends on T013; contract of T017. [FR-009; FR-010] **Done 2026-12-02**: T016 passes. Tried in the same stack: the three tickets, newest first, in Portugal's time, with `core` stopped; no horizontal scroll at 390 px; unavailable message with `ticketing` stopped.

## Phase 5 — US3: Staff maintain ticket types (P2)

**Goal**: staff change the two types; earlier tickets do not change.
**Independent test**: change a price; the next purchase uses it and the earlier ticket keeps its own.

- [x] T019 [P] [US3] Write `TT/tickets/StaffTicketTypesTest.java` (PostgreSQL): both types listed, on sale or not; valid change → new version; each invalid field → its `fieldErrors` and nothing changed; outdated version, in sequence and at once → `TICKET_TYPE_CHANGED`; unknown code → 404; validity not editable; no token → 401, passenger → 403; an earlier ticket keeps name, price and conditions — seen failing before T021. [FR-006; FR-012 to FR-015; SC-002; SC-004] **Done 2026-12-02**: `StaffTicketTypesTest`, 23 cases, all seen failing first (404).
- [x] T020 [P] [US3] Write `W/tests/staff-ticket-types.test.tsx`: both types; price in euros with more than two decimals refused; field errors next to fields; outdated version shows the current values; unavailable message — seen failing before T022. [FR-012; FR-014; FR-015; FR-017; P-04] **Done 2026-12-02**: `staff-ticket-types.test.tsx`, 12 cases, seen failing first (no page).
- [x] T021 [US3] Implement `T/tickets/StaffTicketTypeController.java` (`GET` and `PUT` of `tickets-api.yaml`, `@PreAuthorize("hasRole('STAFF')")`, update only when `version` matches) — T019 passes. Depends on T005, T007, T009. [FR-006; FR-012 to FR-015; P-07; P-10] **Done 2026-12-02**: T019 passes. `./mvnw verify`: BUILD SUCCESS, 155 tests, 0 Checkstyle violations. The price message is in euros.
- [x] T022 [US3] Create `W/app/staff/ticket-types/page.tsx` with its form and server action, linked from `W/app/staff/page.tsx` — T020 passes. Depends on T013; contract of T021. [FR-012 to FR-015] **Done 2026-12-02**: T020 passes; lint, typecheck, 144 tests and build pass. Tried by the agent in a browser on a local stack: price over the limit (message next to the field), save with a comma, two tabs (the outdated one refused, current values shown), type taken off sale, no horizontal scroll at 390 px; and, as passenger, `PRICE_CHANGED` with the new price and a new confirmation. The ticket bought at 1.75 kept its price after the change to 2.00.

## Phase 6 — Integration and validation

- [x] T023 [P] Update `Backend/services/ticketing/README.md` (what it owns now, operations) — matches `tickets-api.yaml`. [P-01] **Done 2026-12-02**: README updated; its five operations are those of `tickets-api.yaml`.
- [x] T024 Run `./mvnw verify` in `Backend/services/ticketing` and lint, typecheck, test and build in `Frontend/apps/web`, and search the output for passwords, tokens and keys as in 005 T029 — all pass, zero matches, results recorded in `.ai/sdd/specs/006-ticket-types-and-purchase/validation.md`. Depends on the stories included. [SC-001 to SC-005; RNF-11] **Done 2026-12-02**: All pass (155 and 144 tests on `a6a4c5d`, 157 and 144 on `b3124b1`), zero matches; recorded in `validation.md`.
- [x] T025 Run quickstart scenarios 1 to 4 and 6 to 8 on the local stack (`make up`), pages in a browser, and record them in `.ai/sdd/specs/006-ticket-types-and-purchase/validation.md` — each has a real result or the reason it was not run. Depends on T014, T018, T022. [SC-001 to SC-005] **Done 2026-12-02**: Scenarios 1 to 4 and 6 to 8 passed; recorded in `validation.md` (repeated on `b3124b1`). Started with `docker compose` (no `make` on the machine); some browser steps ran on an earlier commit, as noted there.
- [ ] T026 Repeat T025 on the development deployment after the merge, with the Deploy run and SHA in `.ai/sdd/specs/006-ticket-types-and-purchase/validation.md` — recorded; SC-006 stays "pending 012" and is not marked met before 012 measures it (O-05). Depends on T025. [SC-001 to SC-006; constitution II] **Partly 2026-12-08** (by the agent; see `validation.md`): scenario 1 passed, 3 partly; 2, 4, 6, 7, 8 not run.
- [ ] T027 Tick 006 in `Documentation/Team-Plan.md` as the evidence allows and update `.ai/sdd/specs/README.md` — both match `validation.md`. [AGENTS.md]

## Dependencies

`T001 -> {T003 -> T004, T005}`; `T004 -> T007 -> T009 -> T011 -> T017`; `T005 -> {T011, T021}`;
`{T007, T009} -> T021`; `T013 -> {T014, T018, T022}`; `T012 -> T014`; each test task comes before its implementation;
`{T014, T018, T022} -> T025 -> T026 -> T027`.

- US1 is needed by US2 and by the earlier-ticket case of US3. The pages depend only on the contract, so they can be
  written while the API is.
- **007** needs T004 (tables) and the answer to O-03.
- T002 does not block the code; a different answer to O-02 or O-03 changes the event or 007, not the purchase.

## Parallel opportunities

- Phase 1 and 2: T002 at any time; T005 alongside T003 and T004.
- US1: T012 can be written with the API tasks; the API (T006 to T011) and the pages (T012 to T014) can be done by two sessions.
- US2: T015 and T016 (Java and web). US3: T019 and T020.

## Implementation strategy

1. **MVP**: T001, T003 to T011 and T017 (with T015): buy and list through the API, with `TicketPurchased`. Unblocks 007.
2. Passenger pages: T012 to T014, T016, T018.
3. Staff (US3): T019 to T022; if time is short, the initial prices remain usable and the slip is recorded in
   `Team-Plan.md`.
4. T023 to T027.

End-to-end tests with a browser tool belong to 012.
