---
description: "Implementation tasks for network and timetables"
---

# Tasks: Network and Timetables

**Input**: Design documents in `.ai/sdd/specs/003-network-and-timetables/`

**Prerequisites**: `plan.md`, `spec.md`, `data-model.md`, `research.md`, `contracts/`, and `quickstart.md`

**Tests**: Included because the specification and plan require API, database, web, and end-to-end verification.

**Organization**: Tasks are grouped by user story and ordered by dependency.

## Phase 1: Setup

**Purpose**: The existing Maven/Spring Boot, Flyway, Next.js, Vitest, and Docker setup is reused; no new project or runtime dependency is planned.

No setup changes are required.

---

## Phase 2: Foundational

**Purpose**: Add the database structures used by directional network queries, timetables, and staff maintenance.

- [X] T001 Create `Backend/services/core/src/main/resources/db/migration/V4__directional_network_and_timetables.sql` with the direction, ordered-stop, timetable-version, scheduled-trip, and scheduled-stop-time tables; add `V5__reconcile_legacy_network_seed.sql` without changing the applied V3 migration.
- [X] T002 Add PostgreSQL migration, legacy-seed reconciliation, and relational-invariant coverage in `Backend/services/core/src/test/java/metro/core/timetable/TimetableMigrationTest.java`, using `PostgresTestSupport`.

**Checkpoint**: The new schema migrates successfully and enforces the documented relationships and ordering constraints.

---

## Phase 3: User Story 1 — Consult the network (Priority: P1)

**Goal**: Passengers can select any of the three lines and consult direction-specific ordered stops.

**Independent Test**: Compare the public line/direction/stop responses and passenger display against the network data approved for both directions.

### Tests for User Story 1

- [X] T003 [US1] Extend `Backend/services/core/src/test/java/metro/core/orderedstops/OrderedStopsApiIntegrationTest.java` to verify the v2 line list, available directions, ordered stops, and distinct `LINE_NOT_FOUND`/`DIRECTION_NOT_FOUND` errors.
- [X] T004 [P] Update `Frontend/apps/web/tests/available-lines-open.test.tsx` and `Frontend/apps/web/tests/ordered-stops.test.tsx` to cover direction selection, ordered stop rendering, and unavailable/error states.

### Implementation for User Story 1

- [X] T005 [US1] Add direction domain types and the repository contract in `Backend/services/core/src/main/java/metro/core/orderedstops/NetworkDirection.java`, `StopOnDirection.java`, `DirectionalNetworkLine.java`, and `DirectionalNetworkRepository.java`.
- [X] T006 [US1] Implement ordered direction and stop queries in `Backend/services/core/src/main/java/metro/core/orderedstops/JdbcDirectionalNetworkRepository.java` and `DirectionalStopsQuery.java`.
- [X] T007 [US1] Implement the documented public v2 line and direction-specific stop operations in `Backend/services/core/src/main/java/metro/core/orderedstops/LinesV2Controller.java`, its response records, `Backend/services/core/src/main/java/metro/core/security/ErrorCode.java`, and `SecurityConfig.java`; retain existing v1 behavior for existing consumers.
- [X] T008 [US1] Update `Frontend/apps/web/lib/core-api.ts`, `app/AvailableLines.tsx`, `app/api/network/route.ts`, `app/lines/[lineId]/stops/page.tsx`, `app/LineStopsView.tsx`, and network journey tests to select a direction and display its stops from the v2 API.
- [ ] T009 [US1] Add `Backend/services/core/src/main/resources/db/migration/V6__seed_directional_network.sql` with the verified direction endpoints and stop sequences for the three specified lines; use only network data approved by the team.

**Checkpoint**: A passenger can open each configured line, select a direction, and see its verified stop sequence.

---

## Phase 4: User Story 2 — Consult a timetable (Priority: P1)

**Goal**: Passengers can select a line, direction, and service-day category and see the applicable official trips and stop times.

**Independent Test**: Compare each supported line/direction/service-day response with the applicable official publication; an empty published service must remain a clear empty result.

### Tests for User Story 2

- [X] T010 [US2] Add `Backend/services/core/src/test/java/metro/core/timetable/TimetableApiIntegrationTest.java` covering service-day selection, effective-version selection, trip and stop ordering, midnight day offsets, empty service, and unknown line/direction errors.
- [X] T011 [P] Add `Frontend/apps/web/tests/timetable.test.tsx` covering line/direction/day selection, returned stop times, no-service, and unavailable states.

### Implementation for User Story 2

- [X] T012 [US2] Implement timetable response/domain types and effective-date selection in `Backend/services/core/src/main/java/metro/core/timetable/TimetableQueryService.java` and `TimetableRepository.java`, applying Q-06.
- [X] T013 [US2] Implement PostgreSQL timetable retrieval and stop-time ordering in `Backend/services/core/src/main/java/metro/core/timetable/JdbcTimetableRepository.java`.
- [X] T014 [US2] Add `GET /api/v2/lines/{lineId}/timetables` with direction and service-day validation in `Backend/services/core/src/main/java/metro/core/timetable/TimetablesController.java`, using the documented structured errors.
- [X] T015 [US2] Extend `Frontend/apps/web/lib/core-api.ts` and add `Frontend/apps/web/app/lines/[lineId]/timetables/page.tsx` plus `Frontend/apps/web/app/LineTimetableView.tsx` for passenger timetable selection and rendering.
- [ ] T016 [US2] Add `Frontend/apps/web/e2e/timetable.spec.ts` to verify the passenger journey from line selection through direction/day selection and displayed official trip times.
- [ ] T017 [US2] Add `Backend/services/core/src/main/resources/db/migration/V7__seed_official_timetables.sql` with trips and stop times transcribed from the official publications, retaining source provenance and the team-confirmed effective service date; do not infer missing times or line mappings.

**Checkpoint**: All configured timetable results match the official sources for each supported direction and service-day category.

---

## Phase 5: User Story 3 — Maintain network and timetable information (Priority: P2)

**Goal**: Authorized staff can maintain directional stop sequences and future-effective, source-backed timetable versions; passenger reads reflect the applicable version.

**Independent Test**: A staff update creates a preserved version with the approved effective date and source; passenger reads use it only on applicable future service days, while non-staff writes are rejected.

### Tests for User Story 3

- [ ] T018 [US3] Add `Backend/services/core/src/test/java/metro/core/timetable/TimetableMaintenanceApiIntegrationTest.java` covering staff authorization, input validation, version preservation, future effective dates, and same-day change rejection.
- [ ] T019 [P] Add `Frontend/apps/web/tests/staff-network-timetables.test.tsx` covering staff maintenance forms, saved results, and API error states.

### Implementation for User Story 3

- [ ] T020 [US3] Implement validated staff maintenance requests and transactional version updates in `Backend/services/core/src/main/java/metro/core/timetable/TimetableMaintenanceService.java` and its request/response types.
- [ ] T021 [US3] Add the documented protected v2 stop-order and timetable update operations in `Backend/services/core/src/main/java/metro/core/timetable/StaffTimetablesController.java`, enforcing `ROLE_STAFF` and Q-06.
- [ ] T022 [US3] Add staff network/timetable maintenance pages under `Frontend/apps/web/app/staff/network/page.tsx` and `Frontend/apps/web/app/staff/timetables/page.tsx`, and link the feature from `Frontend/apps/web/app/staff/page.tsx`.
- [ ] T023 [US3] Publish `ScheduleChanged` for timetable changes from `Backend/services/core/src/main/java/metro/core/timetable/TimetableMaintenanceService.java` only after U4 approves the event contract; add contract-aligned publication and failure tests without defining an event payload here.

**Checkpoint**: Staff edits are authorized, versioned, effective only on future service days, and reflected in passenger reads; event publication follows the approved U4 contract.

---

## Phase 6: Polish and cross-cutting validation

**Purpose**: Verify the complete feature against its requirements and preserve implementation evidence.

- [ ] T024 Update `.ai/sdd/specs/003-network-and-timetables/validation.md` with the official-source comparison, effective-date evidence, migration/API results, and passenger/staff verification results.
- [X] T025 Run `./mvnw -B -ntp verify` in `Backend/services/core` and `npm test`, `npm run lint`, `npm run typecheck`, and `npm run build` in `Frontend/apps/web`.
- [ ] T026 Run the passenger and staff acceptance scenarios in `.ai/sdd/specs/003-network-and-timetables/quickstart.md` against the local stack and record results in `.ai/sdd/specs/003-network-and-timetables/validation.md`.

---

## Dependencies and execution order

### Phase dependencies

- Setup requires no work; the existing project structure and tooling are reused.
- Foundational schema work must finish before the user-story implementation.
- User stories depend on the foundational migration.
- Polish depends on the relevant user stories and their evidence being complete.

### User-story dependencies

- **US1 (P1)** depends on the foundational schema. Its verified directional seed data also depends on approved stop sequences.
- **US2 (P1)** depends on the v2 line/direction model from US1. Its official seed data depends on confirmed trip-to-line mapping and effective date.
- **US3 (P2)** depends on the schema and timetable read model from US1/US2. `ScheduleChanged` publication is additionally gated on U4's approved contract.

### Parallel opportunities

- T003 and T004 can be developed in parallel after T001/T002.
- T010 and T011 can be developed in parallel after the v2 direction contract is established.
- T018 and T019 can be developed in parallel after the maintenance contract is implemented.
- Timetable querying and passenger UI work can proceed in parallel once the v2 response contract is stable.
- T024 can be prepared alongside final verification; T025 and T026 should follow completed implementation.

## Implementation strategy

1. Complete the schema and migration verification.
2. Deliver US1 as the first independently verifiable increment.
3. Deliver US2 consultation using test fixtures while official source mapping and effective-date confirmation are pending; import production seed data only after both are verified.
4. Deliver US3 maintenance, preserving Q-06 version behavior. Do not complete event publication until U4 is approved.
5. Run the full quickstart and record evidence before marking tasks complete.

## Open prerequisites — do not infer

- The exact official timetable trip-to-line mapping and initial effective service date require team confirmation before T017.
- `ScheduleChanged` publication in T023 requires the approved U4 event contract.
- Directional stop-sequence seed data in T009 must be verified against approved network data.
