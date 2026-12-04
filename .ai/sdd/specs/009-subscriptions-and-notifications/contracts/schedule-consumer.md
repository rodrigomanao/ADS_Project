# Contract — Consumption of `ScheduleChanged` by `notification`

**Version**: 1 | **Producer**: `core`, [schedule-changed.md](../../003-network-and-timetables/contracts/schedule-changed.md)
(proposal) | **Requirements**: FR-014, FR-024 to FR-026; RNF-02, RNF-04 to RNF-06

- **Queue**: durable `notification.schedule-changed`, declared by this service and bound on `metro.events` to
  `schedule.changed.v1`. Dead letters: `notification.schedule-changed.dlq`.
- **Idempotency key**: `timetableVersionId`. The order of events does not matter for the end of subscriptions (P-11).
- **Accepted**: the envelope, `eventType` `ScheduleChanged`, `version` 1, every field of the contract, one of the three
  kinds of day and a valid date. A date already past is accepted (FR-013). Unknown fields are ignored.
- **Not accepted**: dead letters at once, without any notification. An unknown line or direction matches nobody.
- **Temporary failure** of the database: tried again without limit (P-08).
