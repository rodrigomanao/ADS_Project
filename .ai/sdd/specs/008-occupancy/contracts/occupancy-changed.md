# Contract — `OccupancyChanged`

**Version**: 1 | **Status**: Draft of 2026-12-01 (owner of 008), part of U4
**Producer**: `ticketing` (feature 008) | **Consumers**: none required in this delivery; available to
notification (009) or history (011) if they choose to use it
**Routing key**: `occupancy.changed.v1` on `metro.events` | **Envelope**: [events.md](events.md)
**Requirements**: RF-13, RNF-02; TD-04; 008 FR-004, FR-006

## 1. When it is published

Once for every validation that 008 counts (decision of 2026-12-01), after the new count is committed. A
duplicate validation, which changes nothing, publishes nothing (008 FR-003).

## 2. `data`

| Field | Type | Meaning |
|---|---|---|
| `tripId` | string | Scheduled trip (timetables of feature 003). |
| `serviceDate` | string (`YYYY-MM-DD`) | Service day of the trip, Portugal's local time. |
| `lineId` | string | Line of the trip. |
| `directionId` | string | Direction of the trip. |
| `boardings` | integer ≥ 1 | Validations counted for this trip and day, after this change. Never decreases (boardings only, TD-04). |
| `capacity` | integer | Capacity of the trip: 80 for every trip in this delivery (TD-04). |
| `level` | string | `LOW` (under 50% of capacity), `MEDIUM` (50% to 85% inclusive) or `HIGH` (over 85%), as 008 FR-004. |
| `causedBy` | string (UUID) | `validationId` of the validation that caused the change, for tracing. |
| `countedAt` | string (ISO-8601 instant, UTC) | When 008 counted it. |

Boardings above capacity are reported as they are (for example 81 of 80, `HIGH`): occupancy never blocks a
validation (008 FR-005). The event carries no ticket or passenger data.

## 3. Consumer rules

- Idempotency key: `causedBy` (one event per counted validation), or `eventId`.
- Events of a trip may arrive out of order: a consumer keeps the highest `boardings` it has seen for
  (`tripId`, `serviceDate`).

## 4. Example

```json
{
  "eventId": "c4a1e9f2-7b3d-4f5a-8c6e-0d2b4a6c8e1f",
  "eventType": "OccupancyChanged",
  "version": 1,
  "occurredAt": "2026-12-01T08:24:05Z",
  "producer": "ticketing",
  "data": {
    "tripId": "mm-2026-11-28-s2-DU-0-612",
    "serviceDate": "2026-12-01",
    "lineId": "line-1",
    "directionId": "outbound",
    "boardings": 41,
    "capacity": 80,
    "level": "MEDIUM",
    "causedBy": "0b7e3c1d-5a2f-4c8e-b9d6-1e4f7a2c3b58",
    "countedAt": "2026-12-01T08:24:05Z"
  }
}
```
