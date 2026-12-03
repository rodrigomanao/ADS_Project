# Research — Subscriptions and Notifications (009)

Decisions local to this plan, proposed by the agent on 2026-12-03 for the student's and the team's review. Facts about
the code were read on `main` (`948efbf`).

## P-01 — Where it lives

- **Decision**: `notification`, package `metro.notification`, schema `notification`, migration
  `V1__subscriptions_and_notifications.sql`. Security, errors and broker set-up copied from `ticketing` (services share
  no library). Without a public key the service starts and refuses every token.
- **Found**: `infra/dev/compose.yaml` already gives it the database, RabbitMQ and the public key, and `core` does not
  depend on it. Only `web` lacks `NOTIFICATION_API_URL` (O-05).

## P-02 — Operations without identifiers of other people's data

- **Decision**: the account is always the `sub` of the token. Subscriptions are addressed by kind and target
  (`PUT`/`DELETE /api/v1/subscriptions/{kind}/{targetId}`), preferences by type, and reading takes a list of
  identifiers filtered by account. No answer reveals whether another passenger has something (as 006 P-11).
- **Consequence**: repetition needs no request key; `PUT` and `DELETE` are idempotent by nature. A late repetition of a
  `DELETE` can cancel a subscription made again meanwhile; no component repeats them by itself.
- **Alternative**: identifiers and the 403 of `access-token.md` §2.5. Not needed when no owner can differ.

## P-03 — Checking and copying the target

- **Decision**: to subscribe, (1) an active subscription is returned as it is, without asking `core`; (2) otherwise the
  public operations of `core` (v2 lines, stops, timetables) give the target and its copy; (3) insert. Nothing is held in
  the database while `core` is asked. Timeout 2 s per call, calls in parallel, 4 s in all; answers kept 10 minutes in
  memory. `core` failing gives 503; a target not found, 404. A failed answer is never kept.
- **Copy** (C-04, C-10): label, lines, directions, stops and their names, scheduled times; see
  [data-model.md](data-model.md).
- **Rationale**: matching is then local and works with `core` down (FR-021). Precedent: `CoreTripCatalogue` of 008.
- **Rejected**: new fields in `DisruptionCreated` (changes 004), asking `core` per event (couples them).
- **Measured** (T034, 2026-12-03, local stack): the first subscription after a start took 0.58 to 0.92 s in 5 starts, the
  next about 0.1 s. It fits in 4 s, so nothing is filled in the background.
- **Limitation**: the timetable copied is the one in force when subscribing (kept up to 10 minutes).

## P-04 — One active subscription

- **Decision**: partial unique index on (`account_id`, `kind`, `target_id`) where not cancelled; insert with
  `ON CONFLICT DO NOTHING`, and read again when nothing was inserted, repeating if it was cancelled in between (at most
  3 times, then 503). Cancelling is a conditional update. Rows are never deleted.

## P-05 — Processing a disruption once

- **Decision**: one transaction. (1) Claim: insert `disruptionId` in `processed_change` with `ON CONFLICT DO NOTHING`; a
  simultaneous copy waits here, and finds it done or takes over if the first was undone. (2) One query reads the active
  subscriptions of passengers who want the type, so a passenger is seen at one moment only. (3) Match in a class without
  Spring or SQL (`Matching`). (4) One notification per account, unique on (`account_id`, `change_id`). The message is
  acknowledged after the commit.
- **Rationale**: FR-008, FR-011, FR-012; the unique constraint is a second protection.
- **Cancelling meanwhile**: read committed decides; once confirmed, a processing that starts later cannot see it.
- **Alternative**: key `eventId`. The contract names `disruptionId`.

## P-06 — Matching

- **Decision**: FR-010 in `Matching`; candidates are first narrowed in SQL by the lines and stops of the copy (arrays).
- **Trips**: the rule of 004 (`DisruptionEffects.selects`, `callsNotServed`) over the copied times, on the service days
  from the day before `periodStart` to the day of `periodEnd` in Lisbon whose category is the trip's. Whether the trip
  can match at all (line, stops) is checked before any day. The period has no maximum in 004: the search stops at the
  first match, and after 400 days from the first, which contain every category and date of the calendar.
- **Limitation**: the validity dates of a timetable are not checked. Until US4 ends trip subscriptions (C-09), a trip of
  a replaced timetable could match days on which it no longer runs. Only one timetable exists today.
- **Limitation**: `core` publishes times in whole minutes, but keeps seconds. A period that starts or ends inside a minute,
  possible through the API of 004 but not in its form, may select a trip there differently from `core`.
- **Calendar**: `ServiceDayCalendar` repeats the rule of `core` (P-03 of 004), already repeated in `ticketing` and the
  web. Same test dates.
- **Found**: many trips serve part of their line. Of 1025 trips, about two thirds of lines 1 and 2 are short (14 or 15
  of 31 or 32 stops). So a stop keeps the trips that call at it, and is not told of the others (C-13).

## P-07 — Content of a notification

- **Decision**: stored as processed, in JSON: type, scope, identifiers, period, delay, notice, and the names known from
  the copies of the matched subscriptions, plus which subscriptions matched. For a trip: the direction's
  name, its service day and its departure, which is `periodStart` (004 A-09: the trip's first scheduled time).
   A name not known stays as identifier.
- **Rationale**: the inbox is history (TD-06) and works with `core` down.

## P-08 — Failures of the consumer

- **Operations without a database** (found by T034): an operation waits 4 s for a connection and answers 503; with the
  default of 30 s the gateway answered 504 first.

- **Decision**: failures of the database are tried again without limit, waiting 1 s
  to 30 s, with the message not acknowledged. A malformed message, or any other failure, goes at once to
  `notification.disruption-created.dlq`, with an error in the log that names the event; operators can move it back.
- **Which are database failures**: `TransientDataAccessException`, `RecoverableDataAccessException`,
  `DataAccessResourceFailureException` (no connection included) and `CannotCreateTransactionException` or
  `TransactionSystemException` caused by SQL, anywhere in the causes. Constraint violations and wrong SQL are not.
- **While waiting**: prefetch 1. RabbitMQ closes the channel of a message not acknowledged within its limit (30 minutes
  by default) and delivers it again; with the claim of P-05 that is harmless.
- **Found**: a connection to the database lost without being closed made the consumer wait for ever (seen in a test run,
  then reproduced). Reads are given up after 20 s, which counts as a failure of the database.
- **Operators**: they see dead letters in the log and in the queue; no metric here (013).
- **Rationale**: FR-014. With the 5 retries of 008 (about 25 seconds), a longer database stop would lose
  notifications. **Deviation** from `events.md` §3, which is a proposal (O-08).
- **Broker down or late**: the service starts and answers without it, and consumes when it comes back.
- **First deployment**: the queue exists from the first start on (O-03); disruptions announced before reach nobody.

## P-09 — Inbox

- **Decision**: newest first by an increasing identifier; 50 per answer, with `before` for the next. Marking takes the
  identifiers of the page shown (the operation accepts 1 to 100; a page has 50), so a notification that arrived meanwhile stays unread (FR-018). Only the first reading
  time is kept.

## P-10 — Web

- **Decision**: pages `/account/notifications` and `/account/subscriptions` (subscriptions and preferences), inside the
  guarded area, linked from `/account` with the unread number. `lib/notifications-api.ts`, server only: 5 s for
  operations; 1.5 s for the unread number, which is streamed apart so that it never holds the page.
- **The header does not ask for the unread number**: that call would be on every page, and a slow `notification` would
  slow consultations (FR-022).
- **Choosing**: line, stop of a line, or trip (line, direction, kind of day), with the cached network of the web; a form
  without `core` says it is unavailable, and the list still works.
- **Session**: a form whose session ended goes to `EXPIRED_SESSION_PATH`, relative, as in 004. No request keys, so
  nothing is generated in the browser. Times in Europe/Lisbon; notice as text.

## P-11 — Timetable changes (US4)

- **Decision**: nothing is built or created for it now: no queue, preference or column. A queue without a consumer would
  only grow. When the contract exists: own queue, migration `V2`, same claim.
