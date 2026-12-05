# Feature Specification: History

**Feature Branch**: `011-history`

**Created**: 2026-12-04

**Status**: Draft; C-01 and C-02 answered by the student on 2026-12-05

**Input**: User description: "Feature 011 history (RF-21, RNF-07, scope per TD-06 in Documentation/Structure.md): keep,
without deletion during the project, validations, ticket state changes, disruptions and their changes, timetable
versions, subscriptions and notifications. Staff can consult them (staff history page); passengers see their own
tickets, validations and notifications ("my history"). Feature directory already exists: .ai/sdd/specs/011-history
(branch 011-history)."

## Scope and Source

- **Goal**: let staff consult, in one place, what happened in the service, and let each passenger consult what
  happened to their own tickets and notifications, so that relevant changes can be checked later (RNF-07).
- **Source**: RF-21 (candidate requirement) and RNF-07, with the scope fixed by TD-06; RF-11, RF-12 (validation
  records), Q-01 (ticket states), Q-05 (profiles), Q-06 (previous timetable versions are kept), RNF-03 and RNF-11; all in
  [`Structure.md`](../../../../Documentation/Structure.md) (§4.1 for the decisions).
- **What already exists**: each owning feature already keeps its own records without deletion — tickets and their
  state changes (006 FR-018), validation attempts (007), disruptions with author and time (004 FR-021), timetable
  versions (003, Q-06), subscriptions and notifications (009 FR-023). This feature does **not** move or copy that
  ownership; it adds the consultations that are missing and checks that nothing is deleted.
- **Gaps closed here**: staff consultation of subscriptions and notifications (009 O-09); staff consultation of
  timetable versions over time; a single staff history page; the passenger "my history" page.
- **Out of scope**: changing any record (history is read-only); exporting or reporting; history of preference changes
  and of ticket-type changes (not listed in TD-06; see A-05); occupancy history (008); account and sign-in history;
  retention after the project ends; new business events not already recorded by 003, 004, 006, 007 or 009.

## Clarifications

### Session 2026-12-05

- **C-01**: Q: In "my history", does a passenger see only accepted validations or also refused attempts? → A: both;
  refused attempts are shown with their reason (student, 2026-12-05). (FR-011)
- **C-02**: Q: How do staff consult subscriptions and notifications? → A: by change and by target, with counts only;
  no lookup of a passenger's account and no list of who was notified (student, 2026-12-05). (FR-007, FR-008)

## User Scenarios & Testing *(mandatory)*

### User Story 1 — Staff consult the history of tickets and validations (Priority: P1)

As a staff member, I want to see the validations and ticket state changes of a past period, so that I can check how
tickets were used and answer a dispute.

**Why this priority**: validations and ticket states are the first items of TD-06 and the acceptance check of RF-11
("an accepted validation appears in the history").

**Independent Test**: with tickets bought and validated on two different days, accepted and refused, consult a period
covering both days and a period covering one, and compare what is listed with what was recorded.

**Acceptance Scenarios**:

1. **Given** validation attempts on several days, **When** staff consult a period, **Then** every attempt in it is listed,
   newest first, with time, ticket, ticket type, line, trip, stop, result and, when refused, the reason. [FR-001, FR-003]
2. **Given** a period with many records, **When** staff filter by result, line or ticket, **Then** only matching records
   are listed and their totals of accepted and refused are shown. [FR-003, FR-004]
3. **Given** a ticket, **When** staff open it from the history, **Then** its purchase, every state change in order and
   every validation attempt are shown. [FR-005]
4. **Given** a repeated validation request, **When** staff consult the history, **Then** it appears once. [FR-002]
5. **Given** a passenger or a visitor, **When** they try to consult the staff history, **Then** it is refused and
   nothing is revealed. [FR-014]

---

### User Story 2 — Passenger consults "my history" (Priority: P1)

As a passenger, I want to see what happened to my tickets, my validations and my notifications, so that I can check a
use or a change I was told about.

**Why this priority**: it is the passenger part of TD-06 and the only part passengers see.

**Independent Test**: with two passengers who bought, validated and received notifications, sign in as each and
confirm that each sees all of their own records and none of the other's.

**Acceptance Scenarios**:

1. **Given** a passenger with tickets, **When** they open "my history", **Then** each ticket is listed with type, price
   paid, purchase time, current state and the times of its state changes. [FR-010]
2. **Given** a passenger with accepted and refused validation attempts, **When** they open their validations, **Then**
   each is listed with time, line, trip, stop, ticket and result, refused ones with their reason, newest first. [FR-011]
3. **Given** a passenger with notifications, read or not, **When** they open their history, **Then** all are listed,
   including old ones, with what changed and when it was received and read. [FR-012]
4. **Given** another passenger's ticket, validation or notification, **When** a passenger asks for it, **Then** nothing is
   shown and it is not revealed that it exists. [FR-014]
5. **Given** a passenger with no records, **When** they open "my history", **Then** it says there is nothing yet.
   [FR-010]

---

### User Story 3 — Staff consult the history of disruptions and timetables (Priority: P2)

As a staff member, I want to see every disruption and every timetable version of a period, open or past, so that I
can check what passengers were shown at a given time.

**Why this priority**: the operations part of TD-06; the records exist (004, 003), but staff need them in one place.

**Independent Test**: record a disruption, close it, change a timetable for a later service day, then consult the
history and confirm that both the disruption with its closure and both timetable versions are listed.

**Acceptance Scenarios**:

1. **Given** disruptions created and closed, **When** staff consult a period, **Then** each is listed with type, scope,
   period, notice, who created it and when, and, if closed, who closed it and when. [FR-006]
2. **Given** a timetable changed by staff, **When** staff consult the versions of that line, direction and kind of day,
   **Then** the previous and the new version are both listed with the service day from which each applied and, where
   recorded, their source. [FR-009]
3. **Given** a version that no longer applies, **When** staff open it, **Then** its trips and times are shown as they
   were. [FR-009]

---

### User Story 4 — Staff consult the history of subscriptions and notifications (Priority: P2)

As a staff member, I want to see how many passengers were notified of a change and how many follow a line, stop or
trip, so that I can check that notifications went out, without seeing who the passengers are.

**Why this priority**: listed in TD-06 and left open by 009 (O-09); not needed for the passenger journeys.

**Independent Test**: with passengers subscribed to affected and unaffected targets, record a disruption, then consult
how many were notified of it and the subscription counts of the affected line, and compare with 009's matching rule.

**Acceptance Scenarios**:

1. **Given** a processed disruption or timetable change, **When** staff consult it, **Then** the number of passengers
   notified and when it was processed are shown, and how many have read it. [FR-008]
2. **Given** subscriptions to a line created and cancelled, **When** staff consult that line, **Then** the numbers of
   active and cancelled subscriptions and of creations and cancellations per day are shown, with no passenger
   identified. [FR-007]
3. **Given** the notification component is down, **When** staff open the history, **Then** this part says it is
   unavailable and the other parts still work. [FR-015]

### Edge Cases

- A period with no records: an empty list, not an error. [FR-003]
- A period whose end is before its start, or longer than the allowed maximum: refused with a clear message. [FR-003]
- A record is created while staff consult: it is listed in the next consultation; no record is shown half. [FR-002]
- A single ticket that expired unused: shown as `EXPIRED` from its expiry time, even though no change was written then
  (006 FR-011, FR-018). [FR-005, FR-010]
- A refused attempt names a ticket that does not exist: listed with the reason and no ticket details. [FR-001]
- A trip after midnight: listed under the service day on which it started (as in 004 and 007). [FR-003]
- A disruption closed before its period: listed as closed, with its planned period. [FR-006]
- The ticket or notification component is down: the passenger and staff pages say which part is unavailable; the
  network consultation and the other parts still work. [FR-015]
- The session expires while consulting: the user is asked to sign in again. [FR-014]
- A notice or label contains markup: it is shown as text. [FR-006, FR-012]
- A deleted record is looked for: there is none; no operation in the system deletes a history record. [FR-016]

## Requirements *(mandatory)*

### Functional Requirements

**Staff: tickets and validations**

- **FR-001**: Staff MUST be able to consult the validation attempts of a period, accepted and refused, each with time,
  ticket, ticket type, line, trip, service day, stop, result and, when refused, the reason. [RF-11, RF-12, TD-06]
- **FR-002**: Each recorded attempt or change MUST appear exactly once in the history, however often its request was
  repeated. [RNF-05]
- **FR-003**: Staff consultations MUST take a period (first and last service day, inclusive) and list records newest
  first, a page at a time. A period longer than 31 days MUST be refused (A-03). [TD-06]
- **FR-004**: Staff MUST be able to filter validations by result, line, trip and ticket, and see the totals of accepted
  and refused attempts for the filter. [RF-12]
- **FR-005**: Staff MUST be able to open one ticket and see its type, price paid, purchase time, every state change in
  order (including `EXPIRED` from its expiry time) and every validation attempt. [Q-01, TD-06]

**Staff: operations**

- **FR-006**: Staff MUST be able to consult the disruptions whose period or recording time falls in a period, open,
  ended or closed, each with type, scope, period, delay, notice, affected stops, creator and creation time, and closer
  and closing time if closed. [RF-05, RF-19, TD-06]
- **FR-007**: Staff MUST be able to consult, for a line, a stop or a trip, the subscriptions to it, active and
  cancelled, as counts by creation and cancellation day, without identifying the passengers (C-02). [RF-16, TD-06]
- **FR-008**: Staff MUST be able to consult, for each processed disruption or timetable change, when it was processed,
  how many passengers were notified and how many have read it, without identifying the passengers (C-02).
  [RF-17, TD-06]
- **FR-009**: Staff MUST be able to consult, for each line, direction and kind of service day, every timetable
  version with the service day from which it applied, the day it stopped applying if any, and its source where
  recorded; and open any version to see its trips and times. [Q-06, TD-06]

**Passenger: "my history"**

- **FR-010**: A signed-in passenger MUST be able to consult all of their tickets, used, expired or active, each with
  type, price paid, purchase time, current state and the times of its state changes. [RF-09, Q-01, TD-06]
- **FR-011**: A signed-in passenger MUST be able to consult their validation attempts, accepted and refused, newest
  first, each with time, line, trip, stop, ticket and result, and the reason when refused (C-01). A refused attempt
  MUST be shown as not being a use of the ticket. [RF-10, RF-11, TD-06]
- **FR-012**: A signed-in passenger MUST be able to consult all of their notifications, without age limit, with what
  changed, where, when it was received and when it was read. Consulting the history MUST NOT mark anything as read.
  [RF-17, TD-06]

**Access, availability and retention**

- **FR-013**: History MUST be read-only: no consultation in this feature creates, changes or deletes a record.
  [RNF-07]
- **FR-014**: The staff history MUST be for staff only; "my history" MUST be for passengers only and MUST show only
  the signed-in passenger's own records. A request for another passenger's record MUST be answered as if it did not
  exist. [Q-05, RNF-11]
- **FR-015**: When one component that holds part of the history is unavailable, the other parts and the passenger
  consultation of the network MUST keep working, and the page MUST say which part is unavailable. [RNF-03]
- **FR-016**: Validations, ticket state changes, disruptions and their closures, timetable versions, subscriptions and
  notifications MUST NOT be deleted by any operation of the system during the project; this MUST be checked by tests.
  [TD-06, RNF-07]

### Key Entities

All are owned by the feature named in brackets; this feature only reads them.

- **Validation attempt** (007): one decided attempt to use a ticket, accepted or refused, with its time and place.
- **Ticket** and **ticket state change** (006): a purchased ticket and each change of its state, with time.
- **Disruption** (004): a recorded change to normal service, with its creation and its closure.
- **Timetable version** (003): the timetable of one line, direction and kind of day, from one service day on.
- **Subscription** (009): what a passenger follows, active or cancelled.
- **Notification** (009): what a passenger was told about one change, with when it was received and read.
- **Processed change** (009): a disruption or timetable change that notification has handled.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: In 100% of retrieval tests, every record of each kind listed in TD-06 that was created in the test is
  found in the history, once, with the values it was recorded with.
- **SC-002**: In 100% of access tests, a passenger sees none of another passenger's records, and passengers and
  visitors see none of the staff history.
- **SC-003**: Under the normal load of TD-05, 95% of history consultations of one service day answer in under 2
  seconds.
- **SC-004**: With one component holding history stopped, 100% of the other parts of the history and of the network
  consultation still answer.
- **SC-005**: A staff member can find a given ticket's validations from the history page in under 1 minute, in a
  demonstration.
- **SC-006**: After running every automated test and a demonstration session, no record of a TD-06 kind has been
  deleted (counts never decrease).

## Assumptions

- **A-01**: Records stay with the feature that owns them (TD-02: one schema per service); this feature reads them and
  does not keep a second copy.
- **A-02**: Disruptions are never edited, only created and closed (004 FR-010); "disruptions and their changes" means
  creation and closure.
- **A-03**: Staff consult at most 31 service days at a time; a proposal for page size and response time, not a team
  decision.
- **A-04**: The existing staff pages of 004 (disruption list) and 007 (activity of one day, ticket lookup) stay; the
  history page reuses or links them where they already answer FR-001, FR-005 or FR-006.
- **A-05**: Preference changes and ticket-type changes are not in TD-06; their history is out of scope. Preferences keep
  only their current value (009).
- **A-06**: `EXPIRED` is not written as a state change (006); it is shown from the ticket's expiry time.
- **A-07**: Timetable versions that applied are shown even when they were seeded from the official publications (Q-08).
- **A-08**: A change of stop order (003 D-5) rewrites the stop times of every version of the direction, so an old
  version opened after such a change shows the stop order of today (research H-09, R-02). Not changed by 011.
- **Dependencies**: 003, 004, 006, 007 and 009 built (Team-Plan: start after 004 and 007); 005 for the session and
  profiles; 010 for the web route guard.
