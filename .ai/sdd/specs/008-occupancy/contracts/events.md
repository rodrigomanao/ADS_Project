# Contract — Domain events: envelope and transport (proposal for U4)

**Version**: 1 | **Status**: Proposal of 2026-12-01, by the owner of 008, for the team's U4 agreement
**Applies to**: `TicketValidated` ([ticket-validated.md](ticket-validated.md)), `OccupancyChanged`
([occupancy-changed.md](occupancy-changed.md)); offered to the other three U4 events (`DisruptionCreated`,
`ScheduleChanged`, `TicketPurchased`) so all five travel the same way
**Requirements**: RNF-02, RNF-04, RNF-05; `conventions.md` "APIs and events"; principles §4

No messaging convention exists yet in the project (U4 is open). This file proposes one so that 007 and 008 can
be planned; the other event owners may adopt it or propose changes. Nothing here is a team decision until U4
is ticked in `Team-Plan.md`.

## 1. Transport

- **Broker**: the RabbitMQ of the platform skeleton (U6, `infra/dev/compose.yaml`), user `metro`.
- **Exchange**: one durable **topic** exchange, `metro.events`, declared by every producer and consumer
  (declaration is idempotent).
- **Routing key**: `<entity>.<change>.v<major>`, lower case, e.g. `ticket.validated.v1`,
  `occupancy.changed.v1`. A breaking change publishes under a new major key, side by side with the old one
  until every consumer has moved.
- **Queues**: each consumer owns a durable queue named `<consumer>.<event>`, e.g. `occupancy.ticket-validated`,
  bound to the routing key it needs; a producer never declares consumers' queues.
- **Messages**: persistent (`delivery_mode` 2), `content_type` `application/json`, UTF-8; AMQP `message_id`
  equal to the envelope's `eventId`, `type` equal to `eventType`.

## 2. Envelope

Every event body is one JSON object:

| Field | Type | Meaning |
|---|---|---|
| `eventId` | string (UUID) | Unique per event. Consumers use it, or a business key named in the event's contract, to ignore duplicates. |
| `eventType` | string | `TicketValidated`, `OccupancyChanged`, … |
| `version` | integer | Major version of the event's data, the same as in the routing key. |
| `occurredAt` | string (ISO-8601 instant, UTC, `Z`) | When the change happened in the producer. |
| `producer` | string | Service that published it: `core`, `ticketing` or `notification`. |
| `data` | object | The event's fields, defined by its contract. |

Rules:

- `data` identifies the entity and the change without requiring access to the producer's database
  (`conventions.md`). It carries no secrets and no personal data beyond what its consumers need.
- Fields may be **added** to `data` in the same version; consumers must ignore fields they do not know.
  Removing, renaming or changing the meaning of a field is a new major version.

## 3. Delivery semantics

- **At least once.** A producer publishes after its own transaction commits (an outbox table or a publish
  retried until the broker confirms); the same event may therefore arrive more than once.
- **No ordering guarantee** between events. A consumer must give the same result whatever the order.
- **Idempotent consumers.** Each consumer records what it has processed (the key named in the event's
  contract) in the same transaction as its effect, and acknowledges a message only after that commit.
- **Failures.** A message that fails processing is retried (redelivered) at most 5 times with the consumer
  backing off; after that it goes to the consumer's dead-letter queue `<queue>.dlq` and is logged with its
  `eventId`. A business rejection (for example an unknown trip) is not retried: it is logged and acknowledged.
- **Unavailability.** If the broker is down, producers keep their own operation working and publish when it is
  back (outbox); consumers resume from their durable queues. No synchronous call is made instead.

## 4. Open points for U4

- Whether the other three event owners adopt this envelope and exchange (one decision for all five events).
- Outbox table or confirmed-publish retry: each producer's plan chooses, as long as §3 holds.
