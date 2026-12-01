# Validation — Network and Timetables

**Status:** Partial; official data, PostgreSQL, end-to-end, staff, and full-stack checks remain outstanding.

## Completed checks

- `Backend/services/core`: `./mvnw -B -ntp -Dtest=OrderedStopsApiIntegrationTest,TimetableApiIntegrationTest test` — passed; 6 tests. Both integration suites applied Flyway V4 and exercised the APIs against H2.
- `Backend/services/core`: `./mvnw -B -ntp -Dtest=TimetableApiIntegrationTest,TimetableMigrationTest test` — passed; 5 tests, including the PostgreSQL V4/V5 legacy-seed reconciliation path.
- `Backend/services/core`: `./mvnw -B -ntp verify` — passed; 85 tests.
- `Frontend/apps/web`: `npm test` — passed; 47 tests across 10 files.
- `Frontend/apps/web`: `npm run lint` — passed.
- `Frontend/apps/web`: `npm run typecheck` — passed.
- `Frontend/apps/web`: `npm run build` — passed, including Next.js production compilation and TypeScript checks.
- Timetable tests use synthetic sample times and explicitly label their source as not official; no synthetic timetable is seeded into production migrations.

## Outstanding checks and evidence

- The existing local database had the old V3 checksum and original demo rows. Flyway repair was run against the local `core` schema, then `make up` applied V4/V5 without deleting the database volume. The local database now has the three Metro Mondego line designations and ordered stop counts 31/32/9; old demo stops are absent.
- `make health` passed: core `UP`, web and gateway HTTP 200, ticketing and notification `UP`.
- The user provided the official trip planner, travel/schedules pages, and both timetable PDF URLs. These identify source publications, but do not by themselves confirm the exact directional stop sequences, trip-to-line/direction mapping, or initial effective service date. PDF metadata dates are not treated as effective service dates. No official seed data has been added.
- Playwright is not configured in the web application, so the planned passenger end-to-end journey has not been run.
- Staff maintenance has not been implemented. `ScheduleChanged` publication must wait for U4's approved event contract.
- The full passenger/staff acceptance scenarios have not been run.
