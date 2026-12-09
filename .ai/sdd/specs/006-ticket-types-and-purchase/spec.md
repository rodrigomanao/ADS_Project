# Feature Specification: Ticket Types and Purchase

**Feature Branch**: `006-ticket-types-and-purchase`
**Created**: 2026-12-02
**Status**: Draft, awaiting team review
**Input**: User description: "Feature 006 ticket-types-and-purchase. Ticket types with price, validity, conditions and permitted trips (RF-08); passengers buy tickets and consult the tickets in their account (RF-09); staff manage ticket-type information (ticket part of RF-18). Purchase is confirmed immediately, without payment simulation, records the price paid and carries an idempotency key so a retry never creates a second ticket (TD-03, RNF-05, RNF-06). Two types and states per Q-01; history per TD-06; profiles per Q-05. Publishes TicketPurchased (U4). Ticket validation is 007 and out of scope. Include the web pages: purchase, 'my tickets', staff ticket-type page. Do not invent business rules."

## Scope and Source

- **Goal**: let anyone consult the ticket types, passengers buy tickets and consult their own, and staff
  keep the ticket-type information up to date.
- **Source**: RF-08, RF-09, RF-18 (ticket information), RNF-02 to RNF-06 and RNF-11, and the team decisions
  Q-01, Q-05, TD-01, TD-03 and TD-06, all in [`Structure.md`](../../../../Documentation/Structure.md) (§4.1
  for the decisions).
- **Out of scope**: validating a ticket and changing its state because of use (007); payment, refunds,
  cancellation and transfer of tickets; creating or removing ticket types; changing the validity rules of
  Q-01; the staff history page (011).

## User Scenarios & Testing *(mandatory)*

### User Story 1 — Passenger buys a ticket (Priority: P1)

As a passenger, I want to see the ticket types and buy one, so that I can travel.

**Why this priority**: validation (007) and occupancy (008) need purchased tickets.

**Independent Test**: sign in as a passenger, buy a single ticket, repeat the same request and confirm that
the account has exactly one ticket.

**Acceptance Scenarios**:

1. **Given** any visitor, **When** they open the ticket types, **Then** they see, for each type on sale, its
   name, price, validity, conditions and permitted trips. [FR-001, FR-002]
2. **Given** a signed-in passenger and a type on sale, **When** they confirm the purchase, **Then** it is
   confirmed immediately, with an active ticket in their account and the price paid. [FR-003, FR-004]
3. **Given** a purchase whose answer was lost, **When** the same purchase request is repeated, **Then** the
   ticket of the first one is returned and no second ticket exists. [FR-005]
4. **Given** a visitor who is not signed in, or a staff member, **When** they try to buy, **Then** the
   purchase is refused and nothing is created. [FR-006]
5. **Given** a type that is no longer on sale, **When** a passenger tries to buy it, **Then** the purchase is
   refused with a clear message. [FR-007]
6. **Given** the price changed after the passenger saw it, **When** they confirm, **Then** the purchase is
   refused, the new price is shown and nothing is created until they confirm again. [FR-008]

---

### User Story 2 — Passenger consults their tickets (Priority: P1)

As a passenger, I want to see my tickets and their state, so that I know which ones I can use.

**Why this priority**: it is the second half of RF-09.

**Independent Test**: buy tickets with two passenger accounts and confirm that each sees only its own.

**Acceptance Scenarios**:

1. **Given** a passenger with tickets, **When** they open "my tickets", **Then** they see all their tickets,
   newest first, with type, state, price paid, conditions at purchase, purchase time and expiry time where one
   exists. [FR-009, FR-010]
2. **Given** a single ticket unused 30 days after purchase, **When** its owner consults it, **Then** it is
   `EXPIRED`. [FR-011]
3. **Given** a 24-hour pass never validated, **When** its owner consults it, whatever its age, **Then** it is
   `ACTIVE` with no expiry time. [FR-011]
4. **Given** a 24-hour pass whose 24 hours have passed since its first validation, **When** its owner consults
   it, **Then** it is `EXPIRED`. [FR-011]
5. **Given** a ticket of another passenger, **When** a passenger requests it, **Then** it is not shown. [FR-009]
6. **Given** a passenger with no tickets, **When** they open "my tickets", **Then** the page says so and
   leads to the purchase page. [FR-010]
7. **Given** an expired ticket, **When** its owner consults their tickets at any later time, **Then** it is
   still listed with its state. [FR-018]

---

### User Story 3 — Staff maintain ticket types (Priority: P2)

As a staff member, I want to change ticket-type information, so that passengers see the correct offer.

**Why this priority**: the two initial types already allow purchase.

**Independent Test**: change a price as staff; confirm that the next purchase uses it and that an earlier
ticket keeps the price and conditions it was bought with.

**Acceptance Scenarios**:

1. **Given** a signed-in staff member, **When** they open the ticket-type page, **Then** they see both types,
   on sale or not. [FR-012]
2. **Given** valid values, **When** staff change the name, price, conditions text or sale status, **Then**
   the change applies to later consultations and purchases. [FR-012, FR-013]
3. **Given** invalid values, **When** staff save, **Then** each wrong field is indicated and nothing changes.
   [FR-014]
4. **Given** tickets already bought, **When** staff change their type, **Then** those tickets keep the name,
   price and conditions of their purchase. [FR-013]
5. **Given** two staff members editing the same version, **When** the second one saves, **Then** the save is
   refused and the current values are shown. [FR-015]
6. **Given** a passenger or a visitor, **When** they try to change a type, **Then** it is refused. [FR-006]

### Edge Cases

- The same purchase request arrives several times at once: one ticket. [FR-005]
- The answer is lost and the passenger reloads the page: the pending request is repeated with the same key, so
  no second ticket is created. [FR-005]
- A request key is reused for a different ticket type or price: refused, and the first ticket is unchanged. [FR-005]
- Two passengers use the same request key: each purchase is independent. [FR-005]
- The type leaves sale, or its price changes, between a purchase and its repetition: the first ticket is
  still returned. [FR-005]
- The event channel is unavailable: the purchase succeeds and the event is announced later. [FR-016]
- The network, notification or account components are unavailable: a signed-in passenger can still buy and
  consult tickets. [FR-017]
- The ticket component is unavailable: the pages say so and the network consultation still works. [FR-017]
- The session expires before the purchase: the passenger is asked to sign in and nothing is created. [FR-006]
- Consultation exactly at the expiry time: the single ticket is expired. [FR-011]

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The system MUST offer exactly two ticket types: a **single ticket** (one journey, expires 30 days
  after purchase if unused, no transfers) and a **24-hour pass** (unlimited journeys for 24 hours from its
  first successful validation). [RF-08; Q-01]
- **FR-002**: Anyone MUST be able to consult the types on sale, each with name, price, validity, conditions
  and permitted trips. [RF-08; A-01]
- **FR-003**: A signed-in passenger MUST be able to buy one ticket of a type on sale; the purchase is confirmed
  immediately, without payment. [RF-09; TD-03; A-05]
- **FR-004**: A confirmed purchase MUST create one `ACTIVE` ticket in the buyer's account and record the type,
  its name, price paid, conditions at purchase and purchase time set by the system. [RF-09; Q-01; TD-03; C-02]
- **FR-005**: Every purchase MUST carry a request key. Repeating a key by the same passenger with the same
  content MUST return the ticket of the first request, with its current state; with different content it MUST be refused. Neither creates another
  ticket. [TD-03; RNF-05]
- **FR-006**: Buying and consulting own tickets MUST be for passengers only, and maintaining types for staff
  only; "not signed in" and "not allowed" are distinct refusals, checked by the component that performs the
  operation. [Q-05; RNF-11; 005 FR-006, FR-007]
- **FR-007**: A type not on sale MUST NOT be bought. Tickets bought earlier are unaffected. [RF-18; C-01, C-02]
- **FR-008**: A purchase MUST carry the price shown to the passenger and MUST be refused when it is no longer
  the current one. [A-02]
- **FR-009**: A passenger MUST see all their own tickets and no ticket of another account. [RF-09; RNF-11; TD-06]
- **FR-010**: Each ticket MUST show type, state, price paid, conditions at purchase, purchase time and expiry
  time where one exists, newest first. [RF-09]
- **FR-011**: A ticket MUST be `ACTIVE` until used up or expired, then `USED` or `EXPIRED`. An unused single
  ticket expires 30 days after purchase; a pass never validated does not expire; a pass is `EXPIRED` once 24 hours
  have passed since its first successful validation. [Q-01; C-03; A-06]
- **FR-012**: Staff MUST be able to see both types and change their name, price, conditions text and sale
  status. The validity rules MUST NOT be editable. [RF-18; C-01]
- **FR-013**: A change MUST apply only to later consultations and purchases; bought tickets keep their name,
  price and conditions. [C-02]
- **FR-014**: The name MUST have 1 to 100 characters and the conditions text 1 to 1000, both after trimming; the
  price MUST be greater than zero and at most 1000 €, with at most two decimal places. Invalid values are refused
  per field. [RF-18; A-03; A-07]
- **FR-015**: A change based on an outdated version of a type MUST be refused. [RNF-06; A-04]
- **FR-016**: Each confirmed purchase MUST be announced as `TicketPurchased`, at least once, with a unique event
  identifier and without name, email or credentials. Unavailability of the event channel MUST NOT fail or lose
  a purchase. [RNF-02, RNF-04, RNF-06; U4]
- **FR-017**: Failure of the account, network or notification components MUST NOT prevent a signed-in passenger
  from buying or consulting tickets; failure of the ticket component MUST NOT affect the consultation of lines,
  stops and timetables. [RNF-03; TD-01]
- **FR-018**: Tickets and their state changes MUST be kept without deletion. The change to `EXPIRED` is kept as the
  ticket's expiry time, from which its moment is known. [TD-06]

### Key Entities

- **Ticket type**: single ticket or 24-hour pass; name, price, fixed validity, permitted trips, conditions text,
  sale status.
- **Ticket**: belongs to one passenger account; type, name and conditions at purchase, state, price paid, purchase
  time, expiry time where one exists, and the request key of its purchase (the ticket is the result of that request;
  a refused request keeps nothing).
- **Ticket purchased event**: announces one purchase to other components.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: In 100% of repetition tests (2 and 10 repetitions, in sequence and at once), one request key gives
  one ticket, always the same one.
- **SC-002**: In 100% of access tests, visitors, passengers and staff can do only what FR-006 allows, and no
  passenger sees another's ticket.
- **SC-003**: 100% of confirmed purchases are announced, including those made while the event channel was down.
- **SC-004**: After a price change, 100% of earlier tickets keep their price and conditions.
- **SC-005**: With the account component stopped, a passenger already signed in can buy a ticket and see it.
- **SC-006**: 95% of ticket consultations take under 2 seconds under the normal load of TD-05 (measured by
  feature 012).

## Clarifications

### Session 2026-12-02

Answered by the student (@Gmoreira346), choosing the recommended option in each case. They are decisions of the
feature owner, to be confirmed in the team review.

- **C-01** Q: What can staff change? → A: name, price, conditions text and sale status of the two types; the
  Q-01 validity rules stay fixed. (FR-012)
- **C-02** Q: Do changes affect tickets already bought? → A: No; they keep what was bought. (FR-004, FR-013)
- **C-03** Q: Does a 24-hour pass never validated expire? → A: No. (FR-011)

## Assumptions

Proposed by the agent, not team decisions; to be confirmed in review.

- **A-01**: The types can be consulted without an account. 005 FR-006 does not list them among public
  information, but buying still needs a passenger account.
- **A-02**: A passenger never pays a price they did not see.
- **A-03**: Prices are in euros, greater than zero. The initial prices are fictitious demonstration data
  (`Structure.md` §4.1), in the plan (O-01).
- **A-04**: A conflicting staff edit is refused instead of overwriting the other one.
- **A-05**: One ticket per purchase; buying several means several purchases.
- **A-06**: A pass ends as `EXPIRED`, not `USED`. Q-01 allows both; to be confirmed by the owner of 007, @hramos08 (O-03; was @Paulo71092, who left on 2026-12-08).
- **A-07**: The maximum lengths and the maximum price of FR-014 are technical bounds, not team decisions.
- **Dependencies**: 005 for the signed-in session; U4 for the event contract (008 proposed a common envelope,
  not yet a team decision); 007 uses these tickets and records their use, and needs this contract.
