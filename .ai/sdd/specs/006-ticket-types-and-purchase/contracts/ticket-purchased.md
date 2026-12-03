# Contract — `TicketPurchased`

**Version**: 1 | **Status**: Proposal of 2026-12-02 by the owner of 006, for U4 (plan O-02)
**Producer**: `ticketing` (006) | **Consumers**: none known yet; candidate: history (011)
**Routing key**: `ticket.purchased.v1` on `metro.events` | **Envelope**: 008
[events.md](../../008-occupancy/contracts/events.md) (proposal)
**Requirements**: FR-016; RNF-02, RNF-04, RNF-06

Published once per ticket created, at least once, through the outbox. A repeated request publishes nothing new.

## `data`

| Field | Type | Meaning |
|---|---|---|
| `ticketId` | string (UUID) | The ticket. **Idempotency key for consumers.** |
| `ticketType` | string | `SINGLE` or `PASS_24H` |
| `pricePaidCents` | integer | Price paid, euro cents |
| `purchasedAt` | string (ISO-8601 instant, UTC) | Server time of the purchase |

No account identifier, name, email or credentials.

## Example

```json
{
  "eventId": "6f1c2a8e-3b5d-4e0f-9a71-2c4d8e6b1f30",
  "eventType": "TicketPurchased",
  "version": 1,
  "occurredAt": "2026-12-02T08:24:05Z",
  "producer": "ticketing",
  "data": {
    "ticketId": "3c5e7a9b-2d4f-4a6c-8e0b-1d3f5a7c9e2b",
    "ticketType": "SINGLE",
    "pricePaidCents": 150,
    "purchasedAt": "2026-12-02T08:24:05Z"
  }
}
```
