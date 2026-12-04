# Contract — `TicketValidated`

**Version**: 1 | **Status**: Adopted by 007 (producer) on 2026-12-04 from the proposal of 008
([`008-occupancy/contracts/ticket-validated.md`](../../008-occupancy/contracts/ticket-validated.md)), without
changes (A-03); team agreement pending under U4 and 008 T032
**Producer**: `ticketing` (007) | **Consumers**: occupancy (008); history (011, candidate)
**Routing key**: `ticket.validated.v1` on `metro.events` | **Envelope**: [008 events.md](../../008-occupancy/contracts/events.md)
**Requirements**: RF-11, RF-13; Q-01, Q-02; RNF-05; 007 FR-010

## Rules

- Published once per **accepted** validation, written to the outbox in the transaction that records it, so it is
  delivered at least once even if the broker is down (FR-010, FR-013).
- Refused attempts publish nothing. A repeated `validationRequestId` publishes nothing (FR-005).
- `validationId` is the `id` of the accepted `validation_attempt` row and is the consumers' idempotency key.
- `occurredAt` equals `validatedAt` (the decision's server time).

## `data`

Identical to the 008 proposal, §2: `validationId`, `validationRequestId`, `ticketId`, `ticketType`, `tripId`,
`serviceDate`, `lineId`, `directionId`, `stopId`, `validatedAt`. No account identifier, name or email.

`lineId` and `directionId` are those confirmed against `core`'s timetable (research V-05); `serviceDate` follows
research V-06 (a trip after midnight keeps the day it started).

## Compatibility

Adding fields keeps version 1 (008's reader ignores unknown fields). Removing or renaming a field is
`ticket.validated.v2`, published side by side until 008 and 011 move.
