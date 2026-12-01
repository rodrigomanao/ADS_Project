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

The ratified project constitution is `Documentation/Constituicao.md`. `.specify/memory/constitution.md` contains only the uninitialized template and is not treated as the governing constitution.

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
