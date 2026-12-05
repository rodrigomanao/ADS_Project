# Quickstart — History (011)

How to check the feature end to end. Operations: [contracts/history-api.yaml](contracts/history-api.yaml); views:
[data-model.md](data-model.md).

## Prerequisites

- Docker; the local stack from the repository root: `make up` (key and passwords in `.local/`).
- Seed staff account and two passenger accounts (register them on `/register`).

## Automated checks

```bash
(cd Backend/services/ticketing && ./mvnw verify)
(cd Backend/services/core && ./mvnw verify)
(cd Backend/services/notification && ./mvnw verify)
(cd Frontend/apps/web && npm ci --ignore-scripts && npm run lint && npm test && npm run build)
```

Expected: history tests, access tests and `NoDeletionTest` pass in each service.

## Scenarios

| # | Steps | Expected | Spec |
|---|---|---|---|
| 1 | Passenger A buys a single ticket and a 24-hour pass; validates the single ticket on a trip; tries it again on the same trip | `/account/history` lists both tickets; the single ticket shows `ACTIVE` then `USED`; validations list one accepted and one refused (`ALREADY_VALIDATED_ON_TRIP`, "not a use") | US2, FR-010, FR-011 |
| 2 | Passenger B signs in, opens `/account/history`; asks for A's ticket id in the URL of any operation | B sees only their own (empty) history; A's ticket is "not found" | FR-014, SC-002 |
| 3 | Staff open `/staff/history`, Validations, period covering today | A's two attempts, totals 1 accepted / 1 refused; filter "refused" shows one | US1, FR-001, FR-004 |
| 4 | Staff open A's ticket from the list | purchase, state changes in order, both attempts | FR-005 |
| 5 | Staff ask for a 40-day period | refused with a clear message | FR-003 |
| 6 | Staff record a delay on a line A follows, then close it | Disruptions tab lists it with creator, closer and times; Notifications tab shows the change with notified = 1, read = 0; A's history notifications tab lists it; after A reads it in the inbox, read = 1 | US3, US4, FR-006, FR-008, FR-012 |
| 7 | Staff change a future timetable (003), open Timetables for that line, direction and kind of day | previous and new versions listed with their effective days; the previous one opens with its trips | FR-009 |
| 8 | Staff open subscription counts for the line A follows | active ≥ 1, today's created ≥ 1; no passenger shown | FR-007, C-02 |
| 9 | `docker compose stop notification`; reload both history pages | notification parts say "unavailable"; tickets, validations, disruptions, timetables and the network consultation still work | FR-015, SC-004 |
| 10 | Passenger and visitor request any `/staff/history` operation | 403 / 401 | FR-014 |

Record the outcome of each scenario, with the version deployed, in `validation.md`.
