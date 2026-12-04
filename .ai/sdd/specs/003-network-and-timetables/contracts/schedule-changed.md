# Contract — `ScheduleChanged`

**Version**: 1 | **Status**: Proposal of 2026-12-03, for U4; written by the student who does 009 (consumer), to be
accepted by @hramos08 (owner of 003) and reviewed by @MikeCelos (`Team-Plan.md`). Both agreed by WhatsApp, as the student
stated on 2026-12-04.
**Producer**: `core` (003, T023) | **Consumers**: notifications (009); candidate: history (011)
**Routing key**: `schedule.changed.v1` on `metro.events` | **Envelope**: 008
[events.md](../../008-occupancy/contracts/events.md) (proposal, presumed here, as in 004)
**Requirements**: Q-06; RF-18, RF-20; RNF-02, RNF-04, RNF-06

Published once per timetable version saved by staff, at least once, through the outbox of `core`, always with the same
`eventId`. It is recorded in the transaction that saves the version: a refused or failed save publishes nothing, and a
broker that is down does not prevent the save. A version without trips is announced too. The versions of the seed (V7)
are not announced. The consumer declares its own queue; events published before it exists reach nobody.

## `data`

| Field | Type | Present | Meaning |
|---|---|---|---|
| `timetableVersionId` | string | always | The new version, unique. **Idempotency key for consumers**, as is `eventId`: each version has one event. |
| `lineId` | string | always | |
| `directionId` | string | always | |
| `serviceDayType` | string | always | `WEEKDAY`, `SATURDAY` or `SUNDAY_OR_HOLIDAY` |
| `effectiveFrom` | string (`YYYY-MM-DD`) | always | First service day on which the version may apply, Lisbon; after the day of the change (Q-06) |
| `createdAt` | string (ISO-8601 instant, UTC) | always | When the version was saved |

Trips of the new version have new identifiers. No account identifier, name, email or credentials.

The replaced trips are not listed: a list made when a version is saved is wrong when another version is saved later for
an earlier day. The version that applies on a day is the one with the latest `effectiveFrom` not after it, so a consumer
that knows the first days of a line, direction and kind of day knows until when each version applies.

## Open points, to be decided before T023

- **SC-1** (003 O-01, O-02; team): does a change of stops also publish an event? This version says no, accepted by the
  student on 2026-12-03 (009 C-15). **Answered**: kept as no, by WhatsApp, as the student stated on 2026-12-04. Such a change rewrites times
  of existing versions at once (003 O-01, not confirmed against Q-06), has no future first day and replaces no trip.
  Announcing it needs another event or a new major version.
- **SC-2**: the versions that staff save have no last day. If that changes, the rule above needs a new field.

## Example

```json
{
  "eventId": "5f0d3c52-1b64-4b8e-9a0f-0c8b6f1f2a77",
  "eventType": "ScheduleChanged",
  "version": 1,
  "occurredAt": "2026-12-04T15:00:00Z",
  "producer": "core",
  "data": {
    "timetableVersionId": "staff-line-1-outbound-weekday-2026-12-14",
    "lineId": "line-1",
    "directionId": "outbound",
    "serviceDayType": "WEEKDAY",
    "effectiveFrom": "2026-12-14",
    "createdAt": "2026-12-04T15:00:00Z"
  }
}
```
