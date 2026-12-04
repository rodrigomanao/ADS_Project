# Quickstart — Subscriptions and Notifications (009)

How to prove the feature works. Record what was actually run, and the results, in `validation.md`; do not mark a
scenario as passed without running it.

## Prerequisites

JDK 21, Node 22, Docker. Two passenger accounts and a seeded staff account (005). A throwaway stack with its own project
name, opened through the gateway on port 80.

## Automated checks

- `notification`: `./mvnw verify` in `Backend/services/notification`. Must cover: migration; access rules; subscribing
  (repeated 2 and 10 times, in sequence and at once; interleaved with cancelling); `core` down; the matching table with the
  first and last instant, midnight, holidays and clock changes; one notification per passenger; repetition (2 and 10, in
  sequence and at once, two consumers); cancelling and changing a preference while an event is processed; failure half
  way; malformed messages; database and broker down and back; marking while one arrives.
- `web`: `npm run lint`, `npm run typecheck`, `npm test`, `npm run build` in `Frontend/apps/web`.

## Scenarios

1. **Subscribe** (US1): subscribe to a line, a stop and a trip with the forms; repeat one; cancel one; change a
   preference → as FR-001 to FR-007. The other passenger sees nothing of it.
2. **Notify** (SC-001): as staff, record with the form one disruption of each type and scope → exactly the passengers of
   FR-010, once each, in under 10 seconds.
3. **Preferences** (FR-008): turn delays off, record a delay and a cancellation → only the second.
4. **Repeat** (SC-002): publish one event 2 and 10 times, at once → one notification.
5. **Inbox** (US3): mark one and all shown; a notification that arrives in between stays unread; notice with markup shown
   as text.
6. **Access** (SC-004): every operation as visitor, staff and the other passenger.
7. **`core` down** (SC-005): everything of FR-021 works; subscribing says it is unavailable.
8. **`notification` down** (SC-003, SC-006): record a disruption, consult and buy → all work; its pages say it is
   unavailable; start it → the notification arrives.
9. **Broker or database down** (SC-003): stop each, for more than 30 seconds, and start it → no notification lost.
10. **Session ended** in each form → asked to sign in again; nothing changed.
11. **Closed early** (C-06): the notification keeps the planned period and leads to the timetables.
12. **Time** (SC-008): measured by 012 under the load of TD-05.
13. **Timetable change** (US4): as staff, save a timetable for tomorrow with the form of 003 → exactly the passengers of
    FR-025, once each; the form works with `notification` and the broker stopped, and the notification arrives after. The
    trip subscription is listed until that day and not from it on (clock of the test, not of the machine).

Contracts: [notification-api.yaml](contracts/notification-api.yaml),
[disruption-consumer.md](contracts/disruption-consumer.md), [schedule-consumer.md](contracts/schedule-consumer.md). Tables: [data-model.md](data-model.md).
