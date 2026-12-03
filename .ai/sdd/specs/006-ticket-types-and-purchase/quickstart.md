# Quickstart — Ticket Types and Purchase (006)

How to prove the feature works. Record what was actually run, and the results, in `validation.md`; do not mark a
scenario as passed without running it.

## Prerequisites

JDK 21, Node 22, Docker. A passenger account (register in the web) and a seeded staff account (005).

## Automated checks

- `ticketing`: `./mvnw verify` in `Backend/services/ticketing`. Must cover: migration; access rules; validation per
  field; repetition (2 and 10 times, in sequence and at once); reused key; changed price; type not on sale;
  outdated version; expiry boundary; event written once and published after the broker returns.
- `web`: `npm run lint`, `npm run typecheck`, `npm test`, `npm run build` in `Frontend/apps/web`.

## Scenarios

`make up`, then the web address it prints. On the VMs, the gateway address.

1. **Buy** (US1): as a passenger, buy a single ticket at `/tickets` → confirmed; it appears in `/account/tickets`
   with the price paid.
2. **Repeat** (SC-001): send the same `POST /api/v1/tickets` 2 and 10 times, in sequence and in parallel → one
   ticket, one `TicketPurchased`; the same key with another type → `409 PURCHASE_REQUEST_REUSED`. In the browser,
   lose the answer of a purchase (stop `web` after sending), reload → still one ticket.
3. **Access** (SC-002): buy and list as visitor, passenger and staff; list with two passengers → only the rules of
   FR-006 apply and each passenger sees only their own.
4. **Staff edit** (US3, SC-004): change the price → earlier ticket unchanged; a page opened before the change gets
   `PRICE_CHANGED`; take the type off sale → it cannot be bought; save from two open pages → the second is refused.
5. **Expiry** (US2): automated only (clock under test): single ticket just before and at 30 days; pass after a year.
6. **Broker down** (SC-003): stop `rabbitmq`, buy → confirmed; start it → the event is published.
7. **`core` down** (SC-005): sign in, stop `core`, buy and list → both work.
8. **`ticketing` down** (FR-017): stop `ticketing` → `/tickets` says it is unavailable; lines and timetables work.
9. **Time** (SC-006): measured by 012 under the load of TD-05.

Contracts: [tickets-api.yaml](contracts/tickets-api.yaml), [ticket-purchased.md](contracts/ticket-purchased.md).
Tables: [data-model.md](data-model.md).
