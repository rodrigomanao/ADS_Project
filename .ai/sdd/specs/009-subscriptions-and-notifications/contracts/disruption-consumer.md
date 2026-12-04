# Contract — Consumption of `DisruptionCreated` by `notification`

**Version**: 1 | **Producer**: `core`, [disruption-created.md](../../004-disruptions/contracts/disruption-created.md)
**Requirements**: FR-009 to FR-014; RNF-02, RNF-04 to RNF-06; 004 O-07, O-08

- **Queue**: durable `notification.disruption-created`, declared by this service and bound on `metro.events` to the key
  of the producer's contract. Dead letters: `notification.disruption-created.dlq`.
- **Idempotency key**: `disruptionId`. The order of events does not matter.
- **Accepted**: the envelope, `eventType` `DisruptionCreated`, `version` 1, the fields that the contract requires for the
  type and scope, and `periodEnd` after `periodStart`. Unknown fields are ignored.
- **Not accepted**: dead letters at once, without any notification. An unknown line, stop or trip is not an error: it
  matches nobody.
- **Temporary failure** of the database: tried again without limit (research P-08).
- **004 O-07**: no new field is needed. **004 O-02**: no closure is expected. **004 O-08**: the queue exists from the
  first start of this service; it never depends on a passenger being subscribed.
