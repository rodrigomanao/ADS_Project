# Research — Ticket Types and Purchase (006)

Decisions local to this plan, proposed by the agent on 2026-12-02 for the team review.

## P-01 — Where it lives

- **Decision**: package `metro.ticketing.tickets` of `ticketing`, schema `ticketing`, migration `V2__tickets.sql`.
- **Rationale**: `tech-stack.md` gives tickets to `ticketing`; 008 (PR #92) uses `V1`.
- **Alternatives**: a new service (no gain at this scale); `core` (wrong owner).

## P-02 — Reuse from 008

- **Decision**: reuse the packages `security` and `events` of PR #92 (token verification, structured errors,
  envelope, outbox) and extend them: public ticket-type paths, new error codes, `fieldErrors` in the error body.
- **Rationale**: one verification and one outbox per service.
- **Alternatives**: own copies (two outboxes in one service).
- **Risk**: 006 code cannot start on `main` before PR #92 is merged; until then it would start from its branch.

## P-03 — Idempotent purchase

- **Decision**: the client sends `purchaseRequestId` (UUID) in the body, as Q-02 does for validations. Unique
  constraint on (`account_id`, `purchase_request_id`) of the ticket. Order, in one transaction: (1) look for the
  ticket of that key: same type and price → return it, otherwise refuse; (2) read the type with a shared lock, look
  for the ticket again (the first request and a staff change may have been confirmed while waiting for the lock), and
  then check sale status and price; (3) insert the ticket with `ON CONFLICT DO NOTHING`; (4) if nothing was inserted,
  a concurrent request won: go back to (1); (5) otherwise write the state change and the event.
- **Rationale**: the database guarantees one ticket under concurrency, and a repetition succeeds even if the
  price or sale status changed meanwhile (spec edge case). One purchase creates one ticket (A-05), so no separate
  purchase table is needed. A refused purchase stores nothing, so its key can be used again.
- **Alternatives**: `Idempotency-Key` header with stored responses (more code, different from Q-02).

## P-04 — Money

- **Decision**: integer euro cents (`priceCents`); the web converts and refuses more than two decimals.
- **Rationale**: exact, and two decimals at most by construction (FR-014).
- **Alternatives**: decimal numbers in JSON (rounding in JavaScript).

## P-05 — Copy of the conditions at purchase

- **Decision**: the ticket stores the type's name, price and conditions text at purchase.
- **Rationale**: C-02, without versioned types. The Q-01 validity rules are fixed, so only `expires_at` is stored.
- **Alternatives**: a version table of types.

## P-06 — State and expiry

- **Decision**: the stored status is `ACTIVE` or `USED`; `EXPIRED` is computed when read: `ACTIVE` and
  `now >= expires_at`. A single ticket gets `expires_at` = purchase + 30 days (720 hours); a pass gets none until 007
  sets first validation + 24 hours. Each stored change is kept in `ticket_state_change` (TD-06); the moment of expiry
  is `expires_at`.
- **Rationale**: no scheduled job, and the state is never late.
- **Alternatives**: a job that writes `EXPIRED` (late between runs). See O-03.

## P-07 — Conflicting staff edits

- **Decision**: a `version` number per type; the update names the version it read (A-04).
- **Alternatives**: last write wins (loses an edit).

## P-08 — `TicketPurchased`

- **Decision**: written to the outbox in the purchase transaction; contract in
  [contracts/ticket-purchased.md](contracts/ticket-purchased.md). No account identifier: no known consumer needs it.
- **Rationale**: the purchase does not depend on the broker (FR-016).

## P-09 — Web

- **Decision**: `/tickets` (public: types and purchase), `/account/tickets` (my tickets), `/staff/ticket-types`.
  The last two are already guarded by `proxy.ts`. Server code calls `ticketing` with a 5-second timeout and no
  automatic retry. The **server** generates `purchaseRequestId` when it renders the page. Before sending, the form
  stores the key, type and price in `sessionStorage` and removes them when the result is known (confirmed or
  refused). A page that finds a stored request repeats it with exactly the same content instead of offering a new
  purchase.
- **Rationale**: the VMs serve plain HTTP, where browsers do not offer `crypto.randomUUID()`.
- **Reload after a lost answer**: covered by the stored request (RNF-05, FR-005). Keys belong to an account, so a
  request left by another passenger in the same tab is discarded when the account differs.
- **Known limit**: closing the tab, or opening another one, loses the stored request; the error message therefore
  also leads to "my tickets".

## P-10 — Limits

- **Decision**: name 1 to 100 and conditions 1 to 1000 characters after trimming; price 1 to 100 000 cents.
- **Rationale**: technical bounds for input; the name limit is the one 005 uses.

## P-11 — Ownership

- **Decision**: there is no operation that takes a ticket identifier; passengers list the tickets of their own
  `sub`.
- **Rationale**: FR-009 holds by construction. 007 runs in the same service and does not need one.
