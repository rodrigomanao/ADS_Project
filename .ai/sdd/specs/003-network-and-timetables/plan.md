# Implementation Plan: Network and Timetables

**Branch**: `feat/003-network-and-timetables` | **Date**: 2026-11-30 | **Spec**: [spec.md](spec.md)

**Input**: The team selected three real Metro Mondego lines and official timetable sources, with weekdays, Saturdays, Sundays/holidays, and both directions. On 2026-11-30, the team also superseded feature 001's A-01 decision so each direction has its own ordered stop sequence.

## Summary

Implement passenger network, direction, and timetable consultation for República–Serpins, Coimbra-B–Serpins, and Coimbra-B–República, plus staff maintenance of the network and timetables. `core` owns the data and exposes public v2 read operations; the existing web application consumes them, while protected staff operations use the existing staff profile. Populate the initial dataset from official Metro Mondego publications, record source provenance and confirmed effective dates, and preserve timetable versions under Q-06. Extend feature 001's stop model and API for direction-specific order. Do not fetch timetable PDFs in the passenger request path.

## Technical Context

**Language/Version**: Java 21 for `core`; TypeScript for the Next.js web application.

**Primary Dependencies**: Existing Spring Boot/Maven, Flyway, and PostgreSQL stack in `Backend/services/core`; existing Next.js/TypeScript web stack in `Frontend/apps/web`.

**Storage**: Shared PostgreSQL database, `core` schema; `core` remains the sole owner of network and timetable tables.

**Testing**: JUnit 5 and Spring integration tests for core; Vitest for web components and clients; Playwright for the passenger journey; PostgreSQL/Testcontainers for migration and integration verification.

**Target Platform**: Existing containerized development and production environments.

**Project Type**: Full-stack distributed web feature spanning the passenger/staff web application and the independently deployable `core` service.

**Performance Goals**: Meet TD-05: under normal load of 10 concurrent users for 15 minutes, at least 95% of consultations complete in under 2 seconds. Passenger reads use local `core` data; no external PDF request is made per page request.

**Constraints**: Use only the three selected real lines and official schedule data; support weekdays, Saturdays, Sundays/holidays, and both directions; do not invent times. Keep passenger reads public and staff writes restricted to staff. Apply Q-06 timetable version/effective-date rules. Use the existing five-second web-to-core timeout behavior. The `ScheduleChanged` event must follow U4; its payload is not invented here.

**Scale/Scope**: Three lines and the published trips, stop sequences, and time variations in the two official Metro Mondego schedule documents. Ticketing, occupancy, disruption management, and live vehicle location remain outside this feature.

## Constitution Check

The ratified project constitution is `Documentation/Constituicao.md`. `.specify/memory/constitution.md` holds the same ratified text (version 1.0.0, re-checked on 2026-12-03).

### Before Phase 0

- **Traceable requirements — PASS.** RF-01, RF-03, RF-04, RF-18, Q-05, Q-06, and amended Q-08 are identified in the specification and this plan.
- **Vertical delivery — PASS.** The feature includes independently testable passenger consultation and staff maintenance journeys across web and core.
- **Distributed boundaries and contracts — PASS.** `core` owns the domain data; public and staff APIs are documented separately; no new service is proposed.
- **Failures, consistency, and repetition — PASS.** Reads have explicit unavailable behavior; timetable versions and effective dates follow Q-06; schedule-change event work is gated by U4.
- **Independent verification of AI — PASS.** Official source data, migrations, contracts, and user journeys have direct verification steps.
- **Continuous delivery and evidence — PASS.** Changes remain within existing build, test, and deployment pipelines.
- **Observable and reproducible operations — PASS.** Source URL, document metadata, retrieval date, and confirmed effective date are retained with imported timetable versions.

No constitution violation or additional component is required.

## Phase 0 — Research Decisions

Research and source verification are recorded in [research.md](research.md).

- The operator page lists an official suburban schedule and an official urban schedule/frequency document. The PDFs distinguish the relevant service-day categories and direction-specific service.
- The documents' PDF creation dates are 2026-11-16 and 2026-11-09; neither creation date is treated as an effective date. Staff must confirm the initial effective service date before publishing the import.
- Initial schedules are curated from the official publications into `core`; future changes use the staff maintenance flow. This avoids making passenger consultation dependent on an external site and permits Q-06 versioning.
- Each line direction has its own ordered stops. The existing v1 stop operation is insufficient; feature 003 extends the data model and adopts the direction-aware v2 contract in feature 001.
- A service-day timetable may contain after-midnight times. Store the displayed local time with a day offset from the selected service day and verify ordering against the published table during import.
- U4's `ScheduleChanged` contract is an external dependency for timetable-change publication. Read-only passenger consultation and initial data preparation can proceed; staff timetable updates must not be declared complete until publication follows the agreed U4 contract.

## Phase 1 — Design

### Data and ownership

[data-model.md](data-model.md) defines `Line`, `Direction`, `Stop`, `StopOnDirection`, `TimetableVersion`, `ScheduledTrip`, and `ScheduledStopTime`. The model keys ordered stops by line and direction; schedule versions retain source and effective-date provenance. Existing migrations are immutable; the implementation adds a new Flyway migration using the next available version.

### Interfaces

- [contracts/ordered-stops.md](../001-query-sorted-stops/contracts/ordered-stops.md) defines the v2 line/direction/ordered-stops contract.
- [contracts/network-timetables.md](contracts/network-timetables.md) defines public timetable reads and staff maintenance operations.
- `ScheduleChanged` is referenced but not redefined; its payload and delivery contract remain owned by U4.

### Web and service behavior

- Passenger pages select a line, direction, and service-day category, then show source-backed trips and stop times.
- A valid selection with no published service returns an empty trip list and a clear no-service state.
- Staff maintain stop sequences and timetable versions using Q-05 authorization and Q-06 effective dates.
- Errors and core unavailability remain distinct from valid empty results. The web client uses the existing bounded core request behavior.

### Validation

[quickstart.md](quickstart.md) provides the runnable checks. Core tests cover source-data mapping, ordering per direction, service-day variations, midnight rollover, effective-date version selection, structured errors, and staff authorization. Web tests cover selection and rendering; Playwright covers the complete passenger journey. Testcontainers verifies the new migration and data against PostgreSQL.

### Post-design Constitution Check

- **Traceability — PASS.** Entities, API operations, and verification checks map to the feature requirements and Q-08/Q-06 decisions.
- **Vertical delivery — PASS.** Passenger and staff journeys each have end-to-end acceptance coverage.
- **Distributed boundaries — PASS.** Data remains owned by `core`; the web client uses documented operations; event publication depends on U4 without duplicating its contract.
- **Failure handling and consistency — PASS.** Empty results, missing entities, unavailability, service-day boundaries, and timetable versions are distinct and testable.
- **Verification and delivery — PASS.** Unit, integration, contract, and end-to-end checks use the repository's existing toolchain.
- **Operational evidence — PASS.** Official source and version provenance are retained; no new infrastructure is introduced.

No constitution violations remain. The U4 event contract and confirmed source effective date are explicit implementation prerequisites, not unresolved business-rule assumptions in this plan.

## Addendum of 2026-12-03 — decisions D-1 to D-5

Source: [spec.md › Clarifications](spec.md#clarifications), decisions of the feature owner to be confirmed by the team. FR-001 to FR-010 trace to this section.

### Migrations

`main` already has `V8__disruptions.sql` (feature 004), so this branch's `V8__optional_timetable_source.sql` collides with it and Flyway refuses to start. The file has only been applied to developers' local databases, never to a shared environment, so it is renamed to `V9__optional_timetable_source.sql` with the same content. A local database that applied it as V8 is repaired with `make repair-local` (local only). No other schema change is needed: propagation and typed times use the existing tables.

### D-1 — timetables without a source (FR-001)

Already in place since 2026-12-02 (`source` optional, columns nullable). The staff page sends no source; V7 rows keep theirs. Q-06 checks are unchanged (`EFFECTIVE_DATE_NOT_FUTURE`, `TIMETABLE_VERSION_EXISTS`).

### D-2 — timetable grid (FR-002 to FR-005)

Web only. `lib/staff-maintenance.ts` gains pure helpers, tested with Vitest:
- `checkGrid(grid, stops)` → per-cell errors (`not a time`, `earlier than the stop before`) and the inferred `dayOffset` of each cell. A step back of more than 12 hours is a midnight crossing (`dayOffset + 1`); a smaller step back is an error in that cell.
- `copyTrip(trip, minutes)`, `shiftTrip(trip, minutes)` (whole trip, wraps past midnight), and `compareTimetables(before, after)` → trips added, removed and changed (with the changed stops) for the preview.

`TimetableForm.tsx` is transposed (rows = stops, columns = trips), shows errors in the cell (`aria-invalid` and a message), marks next-day cells, and replaces the direct submit with "Preview changes" → preview panel → "Confirm and save". The date input defaults to tomorrow (`nextDay(lisbonNow().date)`). No new dependency; existing `globals.css` classes, plus a few `maintenance__*` rules.

### D-3 and D-4 — the map follows saved stops (FR-006, FR-007)

`/api/network` and `core-api.ts` already read `core` with `no-store`, and the home map fetches `/api/network` with `no-store`; only `timetable-cache.ts` keeps answers (10 minutes). The staff stop action already clears it; the timetable action and the propagated change clear it too, and `/lines/...` pages stay dynamic. `layoutNetwork` already places a line's stops in `core`'s order; tests in `network-map.test.ts` pin: a new stop gets a marker with its name between its neighbours' positions along the shape; a new stop on two lines has one marker (MERGE); a reordered line is drawn in the new order. Any defect the tests expose is fixed in `network-geometry.ts`.

### D-5 — propagation (FR-008 to FR-010)

`core`, package `metro.core.timetable`:

- `StopSequencePropagation` (pure, unit-tested): given the edited direction's old sequence `O` and new sequence `N`, and another direction `D`, it finds each *shared stretch*: a maximal run `D[i..j]` (j > i) whose consecutive pairs are consecutive in `O` all forwards or all backwards. For each stretch with stop set `S`, the stretch becomes the stops of `S` in `N`'s order (reversed for a backwards stretch); stops of `S` missing from `N` are removed. Stops outside `S` (new stops, stops of this direction only) never enter `D`. A direction with a repeated stop (in `O` or `D`) is skipped (O-03).
- `TimetableMaintenanceService.replaceStopSequence` builds the plan: the edited direction plus every changed direction. For each, stop times follow their stop (existing `mapPositions`), times of removed stops are deleted, typed `stopTimes` replace the matching `(tripId, stopId)` times, and every trip is checked: times (with `dayOffset`, to the minute as the API shows them) never go backwards. Any failing trip → `409 STOP_TIMES_NOT_INCREASING`, nothing written. Otherwise all directions are written in the same `@Transactional` call.
- `POST .../stops/preview` runs the same plan without writing and returns the changed directions (before/after) and the trips that would fail, with their stops and times in the new order, so the page can ask for confirmation and offer the cells to type.
- `stopTimes` entries must name a trip of an affected direction and a stop it has after the change; otherwise `VALIDATION_FAILED`.

Web: `StopSequenceForm` calls the preview before saving, shows the directions that will change and any trips needing times (editable cells, grouped by direction and day type), and saves with the typed times after confirmation.

### Tests (TDD)

- `TimetableMaintenanceApiIntegrationTest` (H2, MockMvc) with a synthetic three-line network: propagation to another line, to the reverse direction, removal in a shared stretch, a stop of one line only, a new stop, refusal with `STOP_TIMES_NOT_INCREASING` and the listed trips, saving with typed times, atomicity, Q-06 and `ROLE_STAFF` on the new operation. The earlier `movingAStopMovesItsPublishedTimesWithIt` assertion (a swap that makes times go backwards is saved) contradicts FR-010 and is replaced by a refusal plus a save with typed times.
- `StopSequencePropagationTest` (unit).
- Web: `staff-network-timetables.test.tsx`, `network-map.test.ts`.
- E2E: Playwright (`@playwright/test`, the tool named in `tech-stack.md`) for the passenger timetable journey (T016) and the staff journey, run against `make up`.

### Constitution check (addendum)

No new component or runtime dependency. `@playwright/test` is a development dependency already chosen in `tech-stack.md`. The in-place change of timetable versions by stop-sequence changes is an owner decision recorded as O-01 for team confirmation.

## Project Structure

### Documentation

```text
.ai/sdd/specs/003-network-and-timetables/
├── spec.md
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   └── network-timetables.md
└── tasks.md                 # generated by /speckit-tasks
```

### Source Code

```text
Backend/services/core/src/main/java/metro/core/orderedstops/  # extend directional line/stop queries
Backend/services/core/src/main/java/metro/core/timetable/    # timetable query and maintenance
Backend/services/core/src/main/resources/db/migration/       # next migration: directions and schedules
Backend/services/core/src/test/java/metro/core/              # unit, API, and PostgreSQL-backed tests
Frontend/apps/web/app/lines/                                  # passenger line, direction, and timetable views
Frontend/apps/web/app/staff/                                  # staff network/timetable maintenance
Frontend/apps/web/lib/core-api.ts                             # bounded API client
Frontend/apps/web/tests/                                      # component and client tests
```

**Structure Decision**: Extend the existing `core` and web applications. Keep domain persistence and schedule rules in `core`; use the web application for passenger and staff interaction. Do not add a service, database, or runtime dependency on Metro Mondego's website.

## Complexity Tracking

No constitution violations or additional architectural components are introduced.
