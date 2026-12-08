# Feature Specification: Ticket Validation

**Feature Branch**: `007-ticket-validation`

**Created**: 2026-12-04

**Status**: Draft, awaiting team review

**Input**: User description: "007 ticket-validation: RF-10, RF-11, RF-12, RNF-05 (owner per Team-Plan; depends on 006, Q-01, Q-02; consumed by 008 and 011)". Team-Plan names @Paulo71092 as owner; on 2026-12-04 @hramos08 said they will build this feature instead (see O-01).

## Scope and Source

- **Goal**: decide, when a ticket is used on a trip, whether it is valid; record each successful use exactly
  once, change the ticket's state accordingly and announce it; let staff consult usage and validation activity.
- **Source**: RF-10, RF-11, RF-12, RNF-05 (and RNF-02, RNF-03, RNF-06, RNF-09, RNF-11 where they apply), and the
  team decisions Q-01, Q-02, Q-05, TD-04, TD-05 and TD-06, all in
  [`Structure.md`](../../../../Documentation/Structure.md) (§4.1 for the decisions).
- **Depends on**: 006 (tickets, their states and history), 003 (scheduled trips and stops), 005 (sign-in and
  profiles), U4 (event envelope, proposed by 008).
- **Consumed by**: 008 (occupancy counts successful validations), 011 (history of validations).
- **Out of scope**: buying tickets and ticket-type information (006); occupancy (008); the staff history page and
  the passenger "my history" page (011); a physical on-board device, QR codes or NFC (Q-02: a web validator page
  stands in for it); refunds or cancelling a validation; transfers (Q-01: none).

## User Scenarios & Testing *(mandatory)*

### User Story 1 — A ticket is validated when boarding (Priority: P1)

On boarding a trip, the signed-in passenger chooses one of their tickets, the trip and the stop on the validator
page, which stands in for the on-board device (Q-02, C-01). The
system answers at once whether the ticket is accepted and, if not, why. A retried attempt never counts twice.

**Why this priority**: it is the core of RF-10 and RF-11; occupancy (008) and history (011) depend on it.

**Independent Test**: buy a single ticket and a 24-hour pass (006), validate each on a trip and stop of today, and
check the decisions of the acceptance scenarios below, including repeating the same attempt.

**Acceptance Scenarios**:

1. **Given** an `ACTIVE` single ticket, **When** it is validated on a scheduled trip at one of its stops,
   **Then** the validation is accepted, recorded once with the server time, and the ticket becomes `USED`.
   [FR-001, FR-003, FR-006]
2. **Given** a `USED` single ticket, **When** it is validated again on any trip, **Then** it is refused because it
   was already used, and nothing is recorded as a successful use. [FR-002, FR-004]
3. **Given** a single ticket unused 30 days after purchase, **When** it is validated, **Then** it is refused
   because it expired. [FR-002]
4. **Given** a 24-hour pass never validated, **When** it is validated, **Then** it is accepted and its 24 hours
   start at that validation's server time. [FR-001, FR-006]
5. **Given** a 24-hour pass first validated less than 24 hours ago, **When** it is validated on another trip,
   **Then** it is accepted and its expiry does not change. [FR-001, FR-006]
6. **Given** a 24-hour pass first validated 24 hours ago or more, **When** it is validated, **Then** it is refused
   because it expired. [FR-002]
7. **Given** a ticket already validated on a trip of a service day, **When** it is validated again on the same
   trip and service day (with a new attempt), **Then** it is refused as already validated on this trip.
   [FR-002; Q-02]
8. **Given** an attempt whose answer was lost, **When** the same attempt (same attempt identifier) is repeated,
   **Then** the first decision is returned and nothing new is recorded or announced. [FR-005; RNF-05]
9. **Given** an attempt for a ticket that does not exist or is not the passenger's, for a trip that is not
   scheduled on the current service day, or for a stop the trip does not serve, **When** it is made, **Then** it
   is refused with its own reason and nothing changes. [FR-002, FR-008; C-02]
10. **Given** a visitor who is not signed in, or a staff member, **When** they try to validate a ticket, **Then**
    the attempt is refused and nothing is recorded. [FR-009; C-01]
11. **Given** the timetables cannot be consulted (`core` unavailable), **When** a ticket is validated, **Then** the
    attempt is refused as "cannot be checked now, try again", the ticket is unchanged and a new attempt can
    succeed once `core` is back. [FR-008; C-02]

---

### User Story 2 — Successful validations are announced to the rest of the system (Priority: P1)

Every accepted validation is announced once to other components, so that occupancy (008) counts the boarding and
history (011) can show it.

**Why this priority**: 008 is already built and waits for this announcement (008 T032).

**Independent Test**: validate tickets with the event channel up and then down; check that each accepted
validation is announced at least once with a unique identifier, that refused ones are not announced, and that
008's occupancy of the trip grows by one per accepted validation.

**Acceptance Scenarios**:

1. **Given** an accepted validation, **When** it is recorded, **Then** it is announced as `TicketValidated` with the
   validation, ticket, trip, service day, line, direction, stop and time. [FR-010]
2. **Given** a refused attempt, **When** it is decided, **Then** nothing is announced. [FR-010]
3. **Given** the event channel is unavailable, **When** a ticket is validated, **Then** the validation is accepted
   and recorded as usual and announced once the channel is back. [FR-010, FR-013]
4. **Given** a repeated attempt (same attempt identifier), **When** it is answered, **Then** it is not announced
   again. [FR-005, FR-010]

---

### User Story 3 — Staff consult ticket usage and validation activity (Priority: P2)

A staff member sees the validation activity for a service day — accepted and refused attempts, filterable by line,
trip and result — and can look up how one ticket has been used.

**Why this priority**: it fulfils RF-12; validation (US1) must exist first.

**Independent Test**: make accepted and refused validations, sign in as staff and check that each appears once
with its result and reason; sign in as a passenger or visitor and check that the page is refused.

**Acceptance Scenarios**:

1. **Given** a signed-in staff member, **When** they open validation activity for a service day, **Then** they see
   each attempt, newest first, with time, ticket, ticket type, line, trip, stop, result and, for refusals, the
   reason; and the totals of accepted and refused attempts. [FR-011]
2. **Given** the activity of a day, **When** staff filter by line, trip or result, **Then** only the matching
   attempts and totals are shown. [FR-011]
3. **Given** a ticket identifier, **When** staff look it up, **Then** they see its type, state, purchase time,
   expiry where one exists and all its validation attempts. [FR-012]
4. **Given** a repeated attempt, **When** staff consult the activity, **Then** it appears once. [FR-005, FR-011]
5. **Given** a passenger or a visitor, **When** they try to consult validation activity, **Then** it is refused.
   [FR-009]

### Edge Cases

- Two different attempts for the same `ACTIVE` single ticket arrive at the same time, on the same or different
  trips: exactly one is accepted; the other is refused as used or as already validated on this trip. [FR-007]
- Two first validations of the same 24-hour pass at the same time on different trips: both may be accepted, and
  the pass's 24 hours start at the earlier one. [FR-006, FR-007]
- The same attempt identifier arrives several times at once: one decision, recorded once. [FR-005]
- An attempt identifier is reused with a different ticket, trip or stop: refused; the first decision is unchanged.
  [FR-005]
- An attempt exactly at the expiry instant (30 days after purchase, or 24 hours after first validation): refused
  as expired. [FR-002]
- The device's clock is wrong: it does not matter; only the server time is used. [FR-003; Q-02]
- A trip that runs past midnight keeps the service day it started on. [FR-003; 008 contract]
- The event channel is down: validation works; the announcement goes out later, possibly more than once, always
  with the same validation identifier. [FR-010, FR-013]
- The component holding the timetables (`core`) is unavailable: attempts are refused as "cannot be checked now",
  nothing changes, and the passenger can try again; no ticket is used without the check. [FR-008; C-02]
- A trip that started before midnight is still being validated after midnight: it is accepted on its own service
  day until its last scheduled stop time. [FR-008; A-07]
- The session expires before the attempt: the passenger is asked to sign in and nothing is recorded. [FR-009]
- The occupancy component is down: validation is unaffected. [FR-013]
- The validation component is down: the validator and staff pages say so; network and timetable consultation keep
  working. [FR-013]

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The system MUST accept a validation when the ticket exists, its state at the server time is `ACTIVE`,
  and it was not already validated on the same trip of the same service day. A single ticket allows one accepted
  validation; a 24-hour pass allows any number within its 24 hours. [RF-10; Q-01, Q-02]
- **FR-002**: Every refused attempt MUST carry exactly one reason, distinct for each case, checked in this order:
  invalid request; ticket not found (including a ticket of another account, A-08); trip cannot be checked now;
  trip not scheduled on the current service day; stop not served by the trip; ticket already used; ticket expired;
  already validated on this trip (`ALREADY_VALIDATED_ON_TRIP`). [RF-10; C-02]
- **FR-003**: A validation attempt MUST carry the ticket, the scheduled trip of the service day, the stop and a
  client-generated attempt identifier; the decision time is the server's. [Q-02]
- **FR-004**: Each accepted validation MUST be recorded once with its ticket, trip, service day, line, direction,
  stop, server time and attempt identifier. A refused attempt MUST be recorded with its reason and MUST NOT count
  as a use. [RF-11; RF-12; TD-06; A-02]
- **FR-005**: Repeating an attempt identifier with the same content MUST return the first decision (accepted or
  refused) without recording, changing or announcing anything again; with different content it MUST be refused
  and change nothing. [RNF-05; Q-02]
- **FR-006**: An accepted validation MUST update the ticket in the same step: a single ticket becomes `USED`; a
  24-hour pass's first accepted validation sets its expiry to 24 hours later; later ones change nothing. Each stored
  state change is kept in the ticket's history. [Q-01; 006 FR-011, FR-018; TD-06]
- **FR-007**: Concurrent attempts on the same ticket MUST give the same decisions as if they had arrived one after
  the other; a single ticket is never accepted twice. [RNF-05, RNF-06]
- **FR-008**: Before deciding, the system MUST check against the timetables of `core` that the trip is scheduled
  on the current service day (Portugal local time, A-07) and serves the stop, taking the trip's line and direction
  from them. When `core` cannot be consulted, the attempt MUST be refused, recorded with that reason and leave the
  ticket unchanged. [RF-10; Q-02; C-02]
- **FR-009**: Making validation attempts MUST be allowed only to a signed-in passenger, for their own tickets;
  consulting validation activity MUST be allowed only to staff. "Not signed in" and "not allowed" are distinct refusals, checked by the
  component that performs the operation. [Q-05; RNF-11; 005 FR-006, FR-007]
- **FR-010**: Each accepted validation MUST be announced as `TicketValidated` at least once, after it is recorded,
  with a unique validation identifier, the attempt identifier, ticket and ticket type, trip, service day, line,
  direction, stop and server time, and without name, email or credentials. Refused attempts and repeats MUST NOT be
  announced. [RF-11, RF-13; RNF-02, RNF-04, RNF-05; U4; A-03]
- **FR-011**: Staff MUST be able to consult the attempts of one service day, newest first, filtered by line, trip
  and result, with the totals of accepted and refused attempts. [RF-12]
- **FR-012**: Staff MUST be able to look up one ticket by its identifier and see its type, state, purchase time,
  expiry where one exists and all its validation attempts. [RF-12; A-04]
- **FR-013**: Unavailability of the event channel, the occupancy component, the notification component or the
  account component MUST NOT prevent validation by a passenger already signed in (`core` timetables: FR-008); unavailability of the validation component MUST NOT affect
  consultation of lines, stops and timetables. [RNF-03; TD-01]
- **FR-014**: Validations and refused attempts MUST be kept without deletion. [TD-06; RNF-07]

### Key Entities

- **Validation attempt**: one request to use a ticket; attempt identifier (unique per request), ticket, trip,
  service day, line, direction, stop, server time, result (accepted/refused) and refusal reason. An accepted attempt
  is a **validation** and has its own validation identifier.
- **Ticket** (from 006): its state and expiry change on its first accepted validation; its state history gains the
  change to `USED` of a single ticket.
- **Ticket validated event**: announces one accepted validation to other components.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: In 100% of the Q-01 decision tests (every type × state × time-boundary case, and the same trip twice),
  the decision and its reason are the ones the rules give.
- **SC-002**: In 100% of repetition tests (2 and 10 repetitions, in sequence and at once), one attempt identifier
  gives one decision, recorded once and announced at most once per publication.
- **SC-003**: In 100% of concurrency tests (10 different attempts at once on one single ticket), exactly one is
  accepted.
- **SC-004**: 100% of accepted validations are announced, including those made while the event channel was down,
  and 008's occupancy of the trip equals the number of accepted validations on it.
- **SC-005**: 95% of validations are answered in under 1 second under the normal load of TD-05 (measured by
  feature 012).
- **SC-006**: In 100% of access tests, only the profiles allowed by FR-009 can validate or consult activity.
- **SC-007**: A staff member finds a given attempt of today in the activity page in under 1 minute.

## Clarifications

### Session 2026-12-04

Answered by the student (@hramos08), choosing the recommended option in each case. They are decisions of the
feature owner, to be confirmed in the team review.

- **C-01** Q: Who may make a validation attempt on the validator page? → A: a signed-in passenger, for their own
  tickets; visitors and staff are refused. (FR-009)
- **C-02** Q: Must the trip and stop be checked with `core` before accepting? → A: yes; an unknown trip, a trip
  not on the current service day or a stop the trip does not serve is refused with its own reason; if `core`
  cannot be consulted the attempt is refused and the ticket is unchanged. (FR-002, FR-008)

## Open Points

- **O-01 (ownership)**: Team-Plan.md listed @Paulo71092 as owner of 007; @hramos08 built it. **Resolved 2026-12-08:**
  @Paulo71092 left the course, and Team-Plan.md now names @hramos08 as owner of 007 and producer of `TicketValidated`.

## Assumptions

Proposed by the agent, not team decisions; to be confirmed in review.

- **A-01**: `ALREADY_VALIDATED_ON_TRIP` (Q-02) applies to both types; for a single ticket the "already used" reason
  comes first (FR-002 order).
- **A-02**: Refused attempts are recorded too, so that staff can consult validation activity (RF-12 says
  "validation activity", not only successful uses); they never count as use, occupancy or history of use.
- **A-03**: `TicketValidated` follows the 008 proposal (`008-occupancy/contracts/ticket-validated.md`) and the
  common envelope (`events.md`) without changes, since 008 already consumes it; 007 adopts it as its owner.
- **A-04**: Staff see ticket identifiers, not passenger names or emails: tickets carry only an account reference
  (006), and RF-12 does not ask for personal data. Linking a ticket to a named passenger is left to 011 (its Q3).
- **A-05**: The validation result of a 24-hour pass that ends its 24 hours is `EXPIRED`, as in 006 A-06.
- **A-06**: Ticket validation lives with tickets in the ticketing component (Structure.md §5, item 3).
- **A-07**: The "current service day" is today's date in Portugal; a trip that started before midnight keeps its
  service day (008 contract) and can be validated until its last scheduled stop time.
- **A-08**: A ticket of another account is refused as "not found", so that the reply does not reveal that it
  exists (as 006 FR-009 hides other passengers' tickets).
