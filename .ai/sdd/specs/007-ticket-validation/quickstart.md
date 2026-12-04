# Quickstart — Ticket Validation (007)

How to prove the feature works. Record what was actually run, and the results, in `validation.md`; do not mark a
scenario as passed without running it.

## Prerequisites

JDK 21, Node 22, Docker. A passenger account with a single ticket and a 24-hour pass bought at `/tickets` (006),
and a seeded staff account (005). A trip of today: any line, direction and trip of today's timetable (003).

## Automated checks

- `ticketing`: `./mvnw verify` in `Backend/services/ticketing`. Must cover: migration `V3`; access rules (visitor,
  staff, other passenger's ticket); each refusal reason and their order (FR-002); expiry boundaries at the exact
  instant (single 30 days, pass 24 h); `ALREADY_VALIDATED_ON_TRIP`; a trip after midnight (V-06); repetition (2 and 10
  times, in sequence and at once) and reused identifier → `409`; 10 different attempts at once on one single ticket →
  one accepted (SC-003); `core` unavailable or circuit open → `TRIP_CHECK_UNAVAILABLE`, ticket unchanged; event written
  once per accepted validation and published after the broker returns; 008's existing tests still pass.
- `web`: `npm ci --ignore-scripts`, `npm run lint`, `npm test`, `npm run build` in `Frontend/apps/web`.

## Scenarios

`make up`, then the web address it prints. On the VMs, the gateway address.

1. **Accept a single ticket** (US1.1): as the passenger, at `/account/validate`, choose the single ticket, a line, direction,
   trip and stop of today → accepted; `/account/tickets` shows it `USED`.
2. **Refusals** (US1.2, US1.7, SC-001): validate the same single ticket again → "already used"; validate the pass
   twice on the same trip → second "already validated on this trip"; on another trip → accepted.
3. **Pass expiry** (US1.4–6): after the first validation, `/account/tickets` shows the pass with an expiry 24 h
   later. The 24 h boundary itself: automated only (clock under test).
4. **Repeat** (US1.8, SC-002): send the same `POST /api/v1/validations` 2 and 10 times, in sequence and in parallel →
   one decision, `201` then `200`; one row; one `TicketValidated` in the outbox.
5. **Access** (US1.10, US3.5, SC-006): validate as visitor (401) and staff (403); validate another passenger's
   ticket → `TICKET_NOT_FOUND`; open `/staff/validations` as passenger → refused.
6. **Occupancy** (US2, SC-004): after scenarios 1–4, `/staff/occupancy` for that trip shows one boarding per
   accepted validation.
7. **Broker down** (US2.3): stop `rabbitmq`, validate → accepted; start it → the event is published and 008 counts it.
8. **`core` down** (US1.11): stop `core` (with the passenger already signed in, and after the cache expires or with
   `metro.core.cache` short) → refused "cannot be checked now", ticket still `ACTIVE`; start `core`, new attempt →
   accepted.
9. **Staff activity** (US3, SC-007): as staff, open `/staff/validations` for today → every attempt once, with
   totals; filter by line, trip and result; look up the single ticket → its attempts.
10. **`ticketing` down** (FR-013): stop `ticketing` → `/account/validate` and `/staff/validations` say it is unavailable; lines
    and timetables work.
11. **Time** (SC-005): measured by 012 under the load of TD-05.

Contracts: [validation-api.yaml](contracts/validation-api.yaml), [ticket-validated.md](contracts/ticket-validated.md).
Tables: [data-model.md](data-model.md).
