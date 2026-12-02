# Quickstart — Disruptions (004)

How to prove the feature works. Record what was actually run, and the results, in `validation.md`; do not mark a
scenario as passed without running it.

## Prerequisites

JDK 21, Node 22, Docker. A seeded staff account and a passenger account (005).

## Automated checks

- `core`: `./mvnw verify` in `Backend/services/core`. Must cover: migration on PostgreSQL and H2; access rules;
  validation per field, type and scope; effects of every row of the table in [data-model.md](data-model.md), at the
  first and last instant, after midnight and on clock changes; calendar; event written once; start without broker.
- **Concurrency** (PostgreSQL only): the same key 2 and 10 times, in sequence and at once; a repetition that waits for
  the first request while its period ends, and while the disruption is closed; first request refused while a repetition
  waits; 10 closures at once; closure exactly at the end; effects read during creation and closure.
- `web`: `npm run lint`, `npm run typecheck`, `npm test`, `npm run build` in `Frontend/apps/web`.

## Scenarios

Run on a local stack with the gateway on port 80 (`GATEWAY_PORT=80`): on port 8000 the gateway drops the port from the
host and Next.js refuses forms (known limitation found in 006, `nginx.conf` not changed). Use forms through the
gateway, not only on port 3000.

1. **Create and close** (US1): as staff, at `/staff/disruptions`, record one of each type and close one → all listed
   with the right state; the closed one has author and time.
2. **Repeat** (SC-002): send the same `POST` 2 and 10 times, in sequence and in parallel, then close and send again →
   one disruption, one event; the same key with other content → `409 DISRUPTION_REQUEST_REUSED`.
3. **Access** (SC-005): create, list and close as visitor, passenger and staff → 401, 403, allowed; effects public.
4. **Passenger** (US2, SC-001): one line delay, one trip cancellation, one diversion, one stop → timetable, stops, next
   departures and planner show Q-04; another line and another day category are unchanged.
5. **Immediate** (SC-007): create, reload → shown; close, reload → gone, although timetables are cached.
6. **Several** (C-04): two delays and a cancellation on one trip, then close the cancellation.
7. **Broker down** (SC-004): stop `rabbitmq`, create → recorded and shown; start it → the event is published. Also
   restart `core` with the broker stopped → it starts.
8. **Disruptions failing** (SC-006): make the effects fail (automated in web tests; in the stack, rename the table in
   the throw-away database) → timetables, departures and planner answer, with the warning.
9. **Other components down** (FR-019): stop `ticketing` and `notification` → record and consult work.
10. **Session expired**: save with an expired cookie → sign-in page, relative address, nothing recorded.
11. **Logs**: no password, token or key in the logs.
12. **Time** (SC-008): measured by 012 under the load of TD-05.

Contracts: [disruptions-api.yaml](contracts/disruptions-api.yaml),
[disruption-created.md](contracts/disruption-created.md). Tables: [data-model.md](data-model.md).
