# Implementation Plan: Ticket Types and Purchase

**Branch**: `006-ticket-types-and-purchase` | **Date**: 2026-12-02 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `.ai/sdd/specs/006-ticket-types-and-purchase/spec.md`

**Status**: Draft, awaiting team review

## Summary

`ticketing` keeps two ticket types and the passengers' tickets in its own schema. A purchase is one transaction
that is safe to repeat and writes `TicketPurchased` to the outbox. The web adds the purchase page, "my tickets" and
the staff ticket-type page. Decisions and alternatives: [research.md](research.md).

## Technical Context

**Language/Version**: Java 21, Spring Boot 4.2.0 (`ticketing`); TypeScript, Next.js 16, React 19 (`web`)

**Primary Dependencies**: those PR #92 (008) adds to `ticketing` (JDBC, Flyway, RabbitMQ, resource server,
validation). No new dependency.

**Storage**: shared PostgreSQL 17, schema `ticketing` (TD-02), migration `V2__tickets.sql`; tables in
[data-model.md](data-model.md)

**Messaging**: the outbox and envelope of 008 ([events.md](../008-occupancy/contracts/events.md), a U4 proposal)

**Testing**: JUnit 5, WebMvc tests, Testcontainers (PostgreSQL 17, RabbitMQ); Vitest and Testing Library for the web

**Target Platform**: the Docker Compose stack of `infra/dev/compose.yaml`, development and production VMs

**Project Type**: web service (`ticketing`) and web application (`web`)

**Performance Goals**: SC-006: 95% of ticket consultations under 2 seconds (TD-05)

**Constraints**: one ticket per request key under concurrency (FR-005); no call to `core` (FR-017); 5-second
web timeout, no automatic retry (P-09); no password or token in logs

**Scale/Scope**: 2 types, 5 operations, 3 pages, demonstration load (TD-05)

## Constitution Check

*GATE: checked before research and again after design (2026-12-02). Result: pass, with open questions below.*

| Principle | Check | Result |
|---|---|---|
| I. Traceable requirements | FR cite their source; C and A items separated from team decisions; P-01 to P-11 recorded | Pass |
| II. Vertical deliveries | Storage, API, event and pages; demonstrable on the development deployment | Pass (to be shown by `validation.md`) |
| III. Boundaries and contracts | [contracts/](contracts/); `ticketing` owns the tables | Pass |
| IV. Failures, consistency, repetition | P-03, P-07, P-08; broker and `core` down | Pass |
| V. Independent verification of AI | Tests in [quickstart.md](quickstart.md); team review | Pass |
| VI. CI and delivery | Existing CI of `ticketing` and `web`; no workflow change | Pass |
| VII. Operations | Correlation id and structured errors of 008; no new secret | Pass |
| VIII. Evidence | Prompt log; `tasks.md`, `validation.md` later | Pass |

## Decisions (local to this plan)

| Id | Decision |
|---|---|
| P-01 | In `ticketing`, package `metro.ticketing.tickets`, migration `V2` |
| P-02 | Reuse and extend `security` and `events` of PR #92 |
| P-03 | `purchaseRequestId` in the body; unique per account |
| P-04 | Prices in integer euro cents |
| P-05 | The ticket keeps name, price and conditions at purchase |
| P-06 | `EXPIRED` computed when read |
| P-07 | `version` number against conflicting edits |
| P-08 | `TicketPurchased` through the outbox, without account identifier |
| P-09 | Pages `/tickets`, `/account/tickets`, `/staff/ticket-types`; request key from the server, kept in `sessionStorage` while the result is unknown |
| P-10 | Input limits (FR-014, A-07) |
| P-11 | No operation takes a ticket identifier |

## Open Questions

| Id | Question | Proposal | Who answers | Blocks |
|---|---|---|---|---|
| O-01 | Initial prices of the two types? (fictitious data) | **Answered 2026-12-02 by the feature owner (@Gmoreira346)**: single ticket 1.50 €, 24-hour pass 4.50 €. The texts in `data-model.md` are the agent's, from Q-01; staff can change them | — | — |
| O-02 | U4: does `TicketPurchased` use 008's envelope and exchange, with these fields? | Yes | team (U4) | freezing the event contract |
| O-03 | Which state does a pass have after its 24 hours, and does 007 accept P-06? Q-01 allows `USED` or `EXPIRED` | **Assumed `EXPIRED`** (A-06), until answered; 007 writes `USED` for a single ticket and `expires_at` for a pass | @hramos08 (owner of 007; was @Paulo71092) | 007 |
| O-04 | When is PR #92 merged? | **Answered**: merged on 2026-12-02 (`e1ac9eb`) | — | — |
| O-05 | Will 012 measure SC-006 (ticket consultations) under TD-05, and does 011 accept that `EXPIRED` is read from `expires_at`, without its own history row (P-06, FR-018)? | Yes to both | @hramos08 | SC-006; 011 |

O-02, O-03 and O-05 can be changed later without changing the purchase operation.

## Project Structure

### Documentation (this feature)

```text
.ai/sdd/specs/006-ticket-types-and-purchase/
├── spec.md
├── plan.md              # this file
├── research.md          # P-01 to P-11
├── data-model.md
├── quickstart.md
├── contracts/
│   ├── tickets-api.yaml
│   └── ticket-purchased.md
├── checklists/requirements.md
└── tasks.md             # next: /speckit-tasks
```

### Source Code (repository root)

```text
Backend/services/ticketing/src/
├── main/java/metro/ticketing/
│   ├── tickets/         # types, purchase, own tickets: controllers, service, repositories
│   ├── events/          # (008) + routing key ticket.purchased.v1
│   └── security/        # (008) + public path, error codes, fieldErrors
├── main/resources/db/migration/V2__tickets.sql
└── test/java/metro/ticketing/tickets/

Frontend/apps/web/
├── app/tickets/               # types and purchase (public page)
├── app/account/tickets/       # my tickets
├── app/staff/ticket-types/    # staff page, linked from app/staff/page.tsx
├── app/ui/SiteHeader.tsx      # link to /tickets
├── lib/tickets-api.ts         # server calls to ticketing with the session token
└── tests/                     # Vitest
```

**Structure Decision**: existing `ticketing` and `web`; no new component. `TICKETING_API_URL` comes from PR #92.

## Complexity Tracking

No violations to justify.
