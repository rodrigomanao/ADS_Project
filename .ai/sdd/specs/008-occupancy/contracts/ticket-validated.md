# Contract — `TicketValidated` (proposal to the owner of 007)

**Version**: 1 | **Status**: Proposal of 2026-12-01 by the owner of 008 (consumer), to be agreed with
@hramos08, owner of 007 and producer of this event (U4; was @Paulo71092 until 2026-12-08)
**Producer**: `ticketing` (feature 007) | **Consumers**: `ticketing` occupancy (feature 008); candidate:
history (011)
**Routing key**: `ticket.validated.v1` on `metro.events` | **Envelope**: [events.md](events.md)
**Requirements**: RF-11, RF-13; Q-01, Q-02; RNF-05; 008 FR-002, FR-003, FR-013

The contract belongs to 007: its owner decides the final fields. This proposal lists what 008 needs and what
Q-02 already fixes, so the two plans meet.

## 1. When it is published

Once for every **successful** validation recorded by 007 (RF-11), after the validation is committed. Refused
attempts (invalid ticket, `ALREADY_VALIDATED_ON_TRIP`, expired, …) publish nothing: no consumer needs them
today, and their record stays in 007 for RF-12.

A retried request with the same `validationRequestId` returns the first result (Q-02) and **does not**
publish again; if the first publication is lost, at-least-once delivery (events.md §3) covers it.

## 2. `data`

| Field | Type | Required | Meaning |
|---|---|---|---|
| `validationId` | string (UUID) | yes | Identifier of the recorded validation, unique. **Idempotency key for consumers.** |
| `validationRequestId` | string (UUID) | yes | The client's idempotency key of the attempt (Q-02). |
| `ticketId` | string (UUID) | yes | The ticket validated (Q-02). |
| `ticketType` | string | yes | `SINGLE` or `PASS_24H` (Q-01). |
| `tripId` | string | yes | Scheduled trip, as in the timetables of `core` (feature 003). |
| `serviceDate` | string (`YYYY-MM-DD`) | yes | Service day of the trip in Portugal's local time (Q-02 "scheduled trip of the service day"); a trip after midnight keeps the day it started. |
| `lineId` | string | yes | Line of the trip. |
| `directionId` | string | yes | Direction of the trip (`outbound`, `return`). |
| `stopId` | string | yes | Stop where the ticket was validated (Q-02). |
| `validatedAt` | string (ISO-8601 instant, UTC) | yes | Server time of the validation (Q-02: "the time is set by the server"). |

No passenger account identifier: no consumer needs it, and a ticket can be looked up in 007 when allowed.
`lineId` and `directionId` save consumers a call to `core` (principles §5).

## 3. Example

```json
{
  "eventId": "6f1c2a8e-3b5d-4e0f-9a71-2c4d8e6b1f30",
  "eventType": "TicketValidated",
  "version": 1,
  "occurredAt": "2026-12-01T08:24:05Z",
  "producer": "ticketing",
  "data": {
    "validationId": "0b7e3c1d-5a2f-4c8e-b9d6-1e4f7a2c3b58",
    "validationRequestId": "9d2e4f6a-1b3c-4d5e-8f70-a1b2c3d4e5f6",
    "ticketId": "3c5e7a9b-2d4f-4a6c-8e0b-1d3f5a7c9e2b",
    "ticketType": "SINGLE",
    "tripId": "mm-2026-11-28-s2-DU-0-612",
    "serviceDate": "2026-12-01",
    "lineId": "line-1",
    "directionId": "outbound",
    "stopId": "stop-portagem",
    "validatedAt": "2026-12-01T08:24:05Z"
  }
}
```

## 4. What 008 does with it

Counts one boarding for (`tripId`, `serviceDate`) unless `validationId` was already counted (008 FR-002,
FR-003); a trip unknown for that service date is logged and not counted (FR-013).
