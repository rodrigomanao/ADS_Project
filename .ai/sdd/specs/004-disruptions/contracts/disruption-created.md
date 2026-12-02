# Contract — `DisruptionCreated`

**Version**: 1 | **Status**: Proposal of 2026-12-02, for U4 (O-01)
**Producer**: `core` (004) | **Consumers**: notifications (009); candidate: history (011)
**Routing key**: `disruption.created.v1` on `metro.events` | **Envelope**: 008
[events.md](../../008-occupancy/contracts/events.md) (proposal, presumed here)
**Requirements**: FR-018; RF-20; RNF-02, RNF-04, RNF-06

Published once per disruption recorded, at least once, through the outbox, always with the same `eventId`. A repeated
or refused request publishes nothing new. A disruption closed before its event goes out is still announced. Closing
is not announced (O-02): consumers know only the planned end. The consumer declares its own queue; events published
before it exists reach nobody (O-08).

## `data`

| Field | Type | Present | Meaning |
|---|---|---|---|
| `disruptionId` | string (UUID) | always | **Idempotency key for consumers.** |
| `type` | string | always | `DELAY`, `CANCELLATION`, `DIVERSION` or `STOP` |
| `scope` | string | always | `LINE`, `TRIP` or `STOP` |
| `lineId` | string | `LINE`, `TRIP` | The line (the trip's line) |
| `directionId` | string | `TRIP` | The trip's direction |
| `tripId` | string | `TRIP` | Scheduled trip of 003 |
| `serviceDate` | string (`YYYY-MM-DD`) | `TRIP` | Service day of the trip, Lisbon |
| `stopIds` | array of string | `DIVERSION`, `STOP` | Stops not served, at least one |
| `periodStart`, `periodEnd` | string (ISO-8601 instant, UTC) | always | Start included, end excluded |
| `delayMinutes` | integer | `DELAY` | |
| `notice` | string | when given | Operator's text, as written |
| `createdAt` | string (ISO-8601 instant, UTC) | always | |

Absent fields are left out. `stopIds` is `affectedStopIds` (`DIVERSION`) or `stopId` (`STOP`) of
`disruptions-api.yaml`. No account identifier, name, email or credentials. `notice` is free text: consumers show it
as text, never as markup.

## Example

```json
{
  "eventId": "0f6a1c52-7d0b-4d0e-8a55-3f1d8a3c9b11",
  "eventType": "DisruptionCreated",
  "version": 1,
  "occurredAt": "2026-12-03T09:40:00Z",
  "producer": "core",
  "data": {
    "disruptionId": "9b2f7c1e-54a3-4f0b-9a0e-6f2b1d7c8e40",
    "type": "DELAY",
    "scope": "LINE",
    "lineId": "line-1",
    "periodStart": "2026-12-03T10:00:00Z",
    "periodEnd": "2026-12-03T12:00:00Z",
    "delayMinutes": 10,
    "notice": "Road works.",
    "createdAt": "2026-12-03T09:40:00Z"
  }
}
```
