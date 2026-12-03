# Feature Specification: Disruptions

**Feature Branch**: `004-disruptions`
**Created**: 2026-12-02
**Status**: Draft; clarified by the student on 2026-12-02, awaiting team review
**Input**: User description: "Feature 004 disruptions. RF-05 = RF-19 (TD-07), RF-06, RF-07, RF-20 (the part of 004: reflect changes in consultations and publish the event; notifying passengers is 009). Rules per type in Q-04, profiles in Q-05, history in TD-06, same-day changes in Q-06. RNF-02 to RNF-06 and RNF-11. Given the date, a minimum first: create and close, show to the passenger, and the event. Do not invent rules."

## Scope and Source

- **Goal**: let staff record and close disruptions, let passengers see their effect on the service, and announce
  each new disruption to other components.
- **Source**: RF-05 and RF-19 (one requirement, TD-07), RF-06, RF-07, RF-20, RNF-02 to RNF-06 and RNF-11, and
  the team decisions Q-04, Q-05, Q-06, TD-01, TD-02 and TD-06, all in
  [`Structure.md`](../../../../Documentation/Structure.md) (§4.1 for the decisions).
- **Minimum for the feature freeze of 2026-12-04** (proposed by the student, not a team decision): US1 (create
  and close), US2 (show to the passenger) and US3 (announce).
- **Out of scope**: notifying passengers, subscriptions and matching (009); the staff history page (011);
  timetable changes and `ScheduleChanged` (003, Q-06); computing a new route (Q-04); deleting disruptions (TD-06);
  real-time vehicle location; effects on tickets, validations and occupancy (no decision covers them).
- **Cut from the minimum**: editing (C-02), one travel direction only, recurring periods, announcing a
  closure, disruptions of the whole network in one record.

## User Scenarios & Testing *(mandatory)*

### User Story 1 — Staff create and close disruptions (Priority: P1)

As a staff member, I want to record a disruption and close it when it ends, so that the service information
matches reality.

**Why this priority**: nothing can be shown or announced without it.

**Independent Test**: sign in as staff, create one disruption of each type, close one, and confirm that all are
still listed with the correct state.

**Acceptance Scenarios**:

1. **Given** a signed-in staff member, **When** they create a delay, cancellation, diversion or stop disruption
   with a valid scope and period, **Then** it is recorded and listed. [FR-001 to FR-005]
2. **Given** invalid values, **When** staff save, **Then** each wrong field is indicated and nothing is recorded.
   [FR-004, FR-006]
3. **Given** an open disruption, **When** staff close it, **Then** it stops affecting consultations and stays
   recorded with who closed it and when. [FR-008, FR-009]
4. **Given** a creation whose answer was lost, **When** the same request is repeated, **Then** the first
   disruption is returned and no second one exists. [FR-007]
5. **Given** a disruption recorded with a wrong value, **When** staff correct it, **Then** they close it and record
   another; both stay listed. [FR-010, FR-021]
6. **Given** a visitor or a passenger, **When** they try to create, close or list disruptions as staff, **Then**
   it is refused and nothing changes. [FR-011]

---

### User Story 2 — Passenger sees the effect on the service (Priority: P1)

As a passenger, I want timetables, stops and journeys to show known disruptions, so that I do not rely on a
service that will not run as planned.

**Why this priority**: it is RF-07, and the second priority of the team plan after consultation.

**Independent Test**: with one disruption of each type, consult the affected and an unaffected line, stop and
trip, and compare with the Q-04 rules.

**Acceptance Scenarios**:

1. **Given** a delay of 10 minutes, **When** a passenger consults an affected trip, **Then** each affected time
   shows the scheduled time and the expected time 10 minutes later. [FR-012]
2. **Given** a cancellation, **When** a passenger consults the timetable, **Then** the affected trip is still
   there, marked "Cancelled". [FR-013]
3. **Given** a diversion, **When** a passenger consults an affected trip, **Then** the affected stops are marked
   "Not served", with the operator's notice and no new route. [FR-014]
4. **Given** a disruption on a stop, **When** a passenger consults any line at that stop during its period,
   **Then** the stop is marked "Not served". [FR-015]
5. **Given** a closed disruption, or a trip outside the effect of any disruption, **When** a passenger consults
   it, **Then** the trip is shown as scheduled. [FR-003, FR-008]
6. **Given** a saved disruption, **When** a passenger next consults, **Then** it is reflected. [FR-017]
7. **Given** a trip that left its first stop before the period of a line delay or cancellation, **When** a passenger
   consults it, **Then** it is shown as scheduled, even if it is still running. [FR-003]
8. **Given** a trip with delays of 5 and 10 minutes and a cancellation, **When** a passenger consults it, **Then** it
   is marked "Cancelled", with all three notices and no expected times; without the cancellation, it shows 10
   minutes. [FR-016]
9. **Given** a journey proposed for today with a cancelled leg, **When** a passenger plans it, **Then** it is still
   proposed, with that leg marked "Cancelled". [FR-020]
10. **Given** disruption information cannot be obtained, **When** a passenger consults a timetable, **Then** the
   scheduled service is shown, with a warning that service changes are unknown. [FR-019]

---

### User Story 3 — A new disruption is announced (Priority: P1)

As the notification component, I want to receive each new disruption once recorded, so that 009 can notify the
affected passengers.

**Why this priority**: 009 depends on it (RF-17, RF-20).

**Independent Test**: create disruptions with the event channel up and down, and confirm that every recorded
disruption is announced and no refused one is.

**Acceptance Scenarios**:

1. **Given** a recorded disruption, **When** it is announced, **Then** `DisruptionCreated` identifies its type,
   scope, period and notice without needing the recorder's data. [FR-018]
2. **Given** the event channel is down, **When** staff create a disruption, **Then** it is recorded and shown,
   and announced when the channel returns. [FR-018]
3. **Given** a refused or repeated creation, **When** it ends, **Then** no further disruption is announced. [FR-007,
   FR-018]

### Edge Cases

- The same creation request arrives several times at once: one disruption, one announcement identity. [FR-007]
- A creation request is repeated after the disruption was closed: the first one is returned, closed; it does not
  reopen and is not announced again. [FR-007]
- A request key is reused with different content: refused; the first disruption is unchanged. [FR-007]
- Two staff members close the same disruption at once: one closure is kept; the other gets its result. [FR-009]
- A closure happens while a passenger consults: the answer shows the whole disruption or none of it. [FR-017]
- A closure happens before the announcement goes out: the creation is still announced (open with 009, O-02). [FR-018]
- A disruption is closed before its period starts: it never has effect. [FR-008]
- A trip runs after midnight: it belongs to the service day on which it started. [FR-003, A-02]
- The clock changes in the period: a local time that does not exist is refused; one that happens twice is
  taken as the first. [FR-004, A-01]
- A trip that does not run on the chosen service day, or a stop that is not on the line: refused. [FR-006]
- The period of a line delay ends while a selected trip is running: that trip is still shown as delayed. [FR-008]
- A delayed departure is past its scheduled time but not its expected time: still listed. [FR-017, A-10]
- A stop disruption and a delay affect the same trip: both are shown. [FR-016]
- A passenger consults another service-day category than today's: no disruption is applied. [FR-017, A-06]
- The ticket, notification or event component is down: passengers still see disruptions, and signed-in staff
  can still record them. [FR-019]
- The session expires before saving: staff are asked to sign in and nothing is recorded. [FR-011]

## Requirements *(mandatory)*

### Functional Requirements

**Recording**

- **FR-001**: Staff MUST be able to record a disruption of type **delay**, **cancellation**, **diversion** or
  **stop** (a stop not served). [RF-05, RF-19; Q-04]
- **FR-002**: Each disruption MUST have one scope: one **line**, one **trip on one service day**, or one **stop**.
  Delays and cancellations apply to a line or a trip; a diversion to a line or a trip, with at least one affected
  stop of it; a stop disruption to a stop. [RF-06; Q-04; A-03]
- **FR-003**: Each disruption MUST have a period with a start (included) and an end (excluded), both mandatory. A
  line delay or cancellation affects, whole, the trips whose scheduled departure from their first stop is in the
  period. A line diversion and a stop disruption affect the scheduled stop times in the period. The period of a
  trip-scoped disruption is that trip on its service day: staff choose no other, it starts at the trip's first
  scheduled time and ends just after its last one, and the whole trip is affected. [RF-06; Q-04; C-01; A-09]
- **FR-004**: The end of the period MUST be after its start, and after the moment of recording. Times
  are read and shown in Europe/Lisbon. [RNF-06; A-01]
- **FR-005**: A delay MUST have a whole number of minutes, from 1 to 180; a diversion MUST have the operator's
  notice; other types may have one. A notice has 1 to 500 characters after trimming. [Q-04; A-07]
- **FR-006**: Lines, stops and trips MUST exist and be consistent with each other, and the trip MUST run on the
  service day. Invalid values are refused per field and nothing is recorded. [RF-06; RNF-06]
- **FR-007**: Every creation MUST carry a request key. Repeating a key by the same staff member with the same
  content MUST return the first disruption in its current state; with different content it MUST be refused.
  Neither creates nor announces another. [RNF-05]
- **FR-008**: Staff MUST be able to close a disruption before its end. A closed disruption has no effect on later
  consultations. The end of the period only ends which scheduled times it selects (FR-003): a trip selected before
  the end stays affected until it finishes. A closed or ended disruption never reopens. [RF-05; C-01; A-04]
- **FR-009**: Closing MUST be safe to repeat: the first closure is kept, with its author and time, and later ones
  return it. [RNF-05, RNF-06]
- **FR-010**: A recorded disruption MUST NOT be edited; closing is the only change. A correction is a closure and
  a new disruption. [RF-05, RF-19; C-02; O-06]
- **FR-011**: Creating, closing and listing as staff MUST be for staff only; consulting effects is public. "Not
  signed in" and "not allowed" are distinct refusals, checked by the component that performs the operation.
  [Q-05; RNF-11; 005 FR-006, FR-007]

**Showing**

- **FR-012**: An affected time of a delayed trip MUST show the scheduled time and, next to it, the expected time
  (scheduled plus delay), in every consultation that shows that time. [RF-07; Q-04]
- **FR-013**: A cancelled trip MUST stay in the timetable, marked "Cancelled". [RF-07; Q-04]
- **FR-014**: A diversion MUST mark its affected stops "Not served" for the trip, or for the line in the period,
  with the notice; no new route is computed. [RF-07; Q-04]
- **FR-015**: A stop disruption MUST mark the stop "Not served" in its period, on every line. [RF-07; Q-04]
- **FR-016**: When several disruptions affect one trip, all notices MUST be shown; a cancelled trip shows no
  expected times; "Not served" marks add up; of several delays, the largest applies; a stop not served shows no expected time.
  [RF-07; C-04; A-14]
- **FR-017**: A change MUST be reflected in the next consultation of today's service, including the line
  timetable, the stops of the line (except diversions of one trip, A-15) and the next departures at a stop.
  [RF-07, RF-20; A-06; A-10; A-12; A-13]
- **FR-020**: In the journey planner, proposed journeys MUST stay those of the scheduled times, with each affected
  leg and stop marked as in FR-012 to FR-016; cancelled trips are not removed. [RF-07; C-03]

**Announcing and failing**

- **FR-018**: Each recorded disruption MUST be announced as `DisruptionCreated`, at least once, always with the
  same unique event identifier, carrying type, scope, period, delay, affected stops and notice, and no account
  data. Unavailability of the event channel MUST NOT fail or lose a disruption. [RF-20; RNF-02, RNF-04, RNF-06; U4]
- **FR-019**: Failure to obtain disruptions MUST NOT prevent consulting lines, stops, timetables or journeys, and
  MUST be visible, not shown as normal service. Failure of the ticket, notification or event components
  MUST NOT prevent recording or consulting disruptions. [RNF-03]
- **FR-021**: Disruptions and their changes MUST be kept without deletion, with author and time, and staff MUST
  be able to consult them, open or not. [TD-06; RNF-07]

### Key Entities

- **Disruption**: type, scope, period, delay or affected stops where they apply, notice, author, recording time,
  request key and, if closed, who closed it and when. Its state (upcoming, active, ended or closed) follows from
  its period and closure.
- **Effect**: what one disruption changes in one trip, time or stop; derived, not recorded.
- **Disruption created event**: announces one disruption to other components.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: In 100% of tests of the four types and their scopes, affected trips and stops follow Q-04, and
  unaffected ones are shown as scheduled, including at the first and last instant of the period.
- **SC-002**: In 100% of repetition tests (2 and 10 repetitions, in sequence and at once, and interleaved with a
  closure), one request key gives one disruption and one event identifier.
- **SC-003**: In 100% of concurrent closure tests, exactly one closure is kept.
- **SC-004**: 100% of recorded disruptions are announced, including those recorded while the event channel was
  down; no refused one is.
- **SC-005**: In 100% of access tests, visitors, passengers and staff can do only what FR-011 allows.
- **SC-006**: With disruption information failing, 100% of timetable consultations still answer, with the warning.
- **SC-007**: A saved or closed disruption is reflected in the first consultation made afterwards.
- **SC-008**: 95% of consultations take under 2 seconds under the normal load of TD-05 (measured by feature 012).

## Clarifications

### Session 2026-12-02

Answered by the student (@Gmoreira346), choosing the recommended option in each case. They are not team decisions;
to be confirmed in the team review.

- **C-01** Q: How does a period select the service it affects? → A: start and end mandatory, Lisbon time, end
  excluded; line delays and cancellations by departure from the first stop; "Not served" by the time at each stop.
  (FR-003)
- **C-02** Q: Can a disruption be edited? → A: No; it is closed and another is recorded. (FR-010)
- **C-03** Q: Does a disruption change the journeys proposed? → A: No; affected legs are marked. (FR-020)
- **C-04** Q: What if several affect one trip? → A: all notices; a cancellation hides expected times; the largest
  delay applies. (FR-016)

## Open Questions

- **O-01 (U4)**: the envelope of `DisruptionCreated` is not agreed. This feature presumes the proposal of
  [008](../008-occupancy/contracts/events.md); approval by the event owners is needed.
- **O-02 (U4, 009)**: is closing announced? Only `DisruptionCreated` exists in `tech-stack.md`, so a consumer
  cannot learn of an early closure. Presumed: not announced.
- **O-03 (ownership)**: `Team-Plan.md` gives 004 to @MikeCelos; the handover to @Gmoreira346 is stated by the
  student and not recorded by the team.
- **O-04 (@rodrigomanao)**: the announcing component needs access to the event channel in the environments.
- **O-05 (RF-06)**: is an "operating period" a scope by itself? Presumed: every disruption has a period,
  and none applies to the whole network in one record.
- **O-06 (RF-05, team)**: `Team-Plan.md` names "create/edit/close" pages and the RF-05 criterion a "changed"
  disruption; C-02 covers change only by closure. The team must accept this deviation.

## Assumptions

Proposed by the agent or the student, not team decisions; to be confirmed in review.

- **A-01**: Times are Europe/Lisbon, as the timetables of 003. Local times with two meanings, or none, are as in
  the edge cases.
- **A-02**: The service day of a trip after midnight is the one on which it started (as in 008).
- **A-03**: A line disruption covers both directions. A line that shares stops with another does not affect it.
- **A-04**: Closing is final and immediate; a mistake is corrected by closing and recording again. A period in
  the past cannot be recorded; one that started before the recording can.
- **A-05**: "Not served" marks of several disruptions add up (Q-04 is silent; not part of C-04).
- **A-06**: The timetable and planner are consulted by service-day category, without a date. Disruptions are
  applied only when the category is today's; trips after midnight of the previous service day are included in
  the next departures. Disruptions of future service days are listed
  only to staff; one that starts later today is already shown on the trips of today that it selects.
- **A-07**: The limits of FR-005 are technical bounds, not team decisions.
- **A-08**: Disruptions do not change ticket validity, validation or occupancy.
- **A-09**: The period of a trip-scoped disruption follows from the trip; C-01 did not address it.
- **A-10**: A delayed departure stays in the next departures until its expected time, ordered by that time. Q-04 does
  not say it; without it, a late bus would leave the list before it passes.
- **A-11**: A period that selects no trip or stop time is recorded all the same and has no effect; staff get no
  warning. It is a limitation.
- **A-12**: The next departures show up to three that are not cancelled, and the cancelled ones among them.
- **A-13**: After midnight, the line timetable and the planner show the marks of today's service day, not those of
  yesterday's trips still running; only the next departures show those. It is a limitation.
- **A-14**: A stop not served on a delayed trip shows "Not served" and the scheduled time, without expected time.
- **A-15**: A diversion of one trip is shown on the trip, not on the stops of the line, which have no times.
- **Dependencies**: 003 for lines, stops and trips (its staff maintenance is not built); 005 for the staff session;
  U4 for the event; @hramos08 reviews the data changes; 009 and 011 use this feature.
