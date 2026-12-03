# Quickstart — Network and Timetables

This guide validates the passenger and staff journeys after implementation.

## Prerequisites

- Docker is available for the full local stack and Testcontainers.
- The official source data and confirmed effective date have been reviewed and loaded.
- The local development configuration and staff test account are set up as described in the repository's existing development documentation. Do not commit credentials.

If an existing local database reports the known V3 seed checksum mismatch, run `make repair-local` once, then `make up`. V5 reconciles the original local demo rows to the current Metro Mondego network. This command is for the local database only; never use it for shared or production databases.

## Run focused verification

From the repository root:

```sh
cd Backend/services/core
./mvnw -B -ntp verify
```

Then run the web checks:

```sh
cd Frontend/apps/web
npm test
npm run lint
npm run typecheck
npm run build
```

`core` integration tests use the configured test database and may require Docker.

## Run the passenger journey

From the repository root:

```sh
make up
curl --fail-with-body http://localhost:8080/api/v2/lines
```

Use a returned `lineId` and one of its `directionId` values to request the selected day type:

```sh
curl --fail-with-body \
  'http://localhost:8080/api/v2/lines/{lineId}/timetables?directionId={directionId}&serviceDayType=WEEKDAY'
```

Replace the placeholders with identifiers from the line response. Repeat for `SATURDAY` and `SUNDAY_OR_HOLIDAY`, and for each direction. Open the passenger web application and verify that line, direction, and service-day selections show the same trips and stop times as the API.

## Acceptance checks

1. The network view lists República–Serpins, Coimbra-B–Serpins, and Coimbra-B–República.
2. Each line offers its published directions; each direction shows its own ordered stops.
3. Weekday, Saturday, and Sunday/holiday selections return the matching official trips and times in both directions.
4. A valid selection with no published trips displays a clear no-service state; it does not invent values.
5. Compare the loaded network, trips, and stop times against the two official documents linked from the [Metro Mondego schedules page](https://www.metromondego.pt/pt/viajar#schedules). Confirm the effective service date separately; PDF creation metadata is not a validity date.
6. As staff, update a future-effective timetable version and verify that passenger reads use the applicable version, the previous version remains available, and `ScheduleChanged` follows the approved U4 event contract.
7. As staff, in `/staff/timetables`: choose a line, direction and day type; the grid has one column per trip and one row per stop; copy a trip with a shift, shift a trip, delete a trip; a wrong time is flagged in its cell; the date defaults to tomorrow; the before/after preview appears before saving; the version is saved without a source (D-1, D-2).
8. As staff, in `/staff/network`: swap two stops that another line also serves consecutively; the page lists the lines and directions that will change and the trips that need new times; type the times and confirm; the home map, the edited line and the other line show the new order (D-3, D-5).
9. As staff, add a new stop between two stops and save; the home map shows its marker and name between its neighbours (D-4). Restore the original order and remove the test stop afterwards.
10. Verify that non-staff users cannot change network or timetable information and that a core-service failure is shown as unavailable rather than as an empty timetable.
