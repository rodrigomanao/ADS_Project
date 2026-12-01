# Contract — Occupancy REST API

**Version**: 1 | **Producer**: `ticketing` (feature 008) | **Consumers**: `web` (server code)
**Base**: `http://ticketing:8080` inside the stack; `/api/ticketing/` through the gateway
**Requirements**: FR-004, FR-007, FR-008, FR-010, FR-011; RNF-11; TD-04; Q-05
**Errors**: structured as `conventions.md` (`code`, `message`, `correlationId`); authentication as
[access-token.md](../../005-accounts-and-access/contracts/access-token.md)

## 1. `GET /api/v1/occupancy/trips` — counts for staff

Access: `ROLE_STAFF` (401 without a valid token, 403 for a passenger).

Query: `serviceDate` (`YYYY-MM-DD`, required), `lineId` (required), `directionId` (required).

`200`:

```json
{
  "serviceDate": "2026-12-01",
  "lineId": "line-1",
  "directionId": "outbound",
  "capacity": 80,
  "trips": [
    { "tripId": "mm-2026-11-28-s2-DU-0-612", "boardings": 41, "capacity": 80, "level": "MEDIUM", "updatedAt": "2026-12-01T08:24:05Z" }
  ]
}
```

Only trips with at least one boarding are listed; the web shows the other trips of the timetable with 0
(FR-008). `capacity` at the top is the one a trip without boardings has. `400 INVALID_PARAMETER` for a missing
or malformed parameter.

## 2. `GET /api/v1/occupancy/levels` — levels for passengers

Access: public. Query: `serviceDate` (required) and `tripId` repeated, at most 50.

`200`:

```json
{ "serviceDate": "2026-12-01", "levels": [ { "tripId": "mm-2026-11-28-s2-DU-0-612", "level": "MEDIUM" } ] }
```

Every requested trip is in the answer; a trip without boardings is `LOW`. The answer never contains boardings,
capacity or any number (FR-010, SC-005). `400 INVALID_PARAMETER` for a missing parameter or more than 50 trips.

## 3. Behaviour for callers

The web calls both with a 1.5-second timeout and no retry on the request path; a failure is shown as "no
occupancy" and never fails the page (FR-012).
