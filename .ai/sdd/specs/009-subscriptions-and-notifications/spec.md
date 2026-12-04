# Feature Specification: Subscriptions and Notifications

**Feature Branch**: `009-subscriptions-and-notifications`
**Created**: 2026-12-03
**Status**: Draft; decisions C-01 to C-13 by the student on 2026-12-03, awaiting team review
**Input**: User description: "Feature 009 subscriptions-and-notifications. RF-16, RF-17, RF-20 (notification part). In-app notifications only (Q-03). Subscribe to lines, stops or trips, manage subscriptions and preferences, consume DisruptionCreated, inbox with read/unread, web pages. Do not invent rules. What is missing of 003 can be done here."

## Scope and Source

- **Goal**: let passengers choose what service they follow and tell them, in the application, when a change affects it.
- **Source**: RF-16, RF-17, RF-20 (notification part), RNF-02 to RNF-06, RNF-11 and RNF-18, and the team decisions
  Q-03, Q-04, Q-06, TD-01, TD-02, TD-05 and TD-06, all in [`Structure.md`](../../../../Documentation/Structure.md)
  (§4.1 for the decisions).
- **Minimum for the feature freeze of 2026-12-04** (proposed by the student, not a team decision): US1, US2 and US3.
- **Conditional**: US4, timetable changes, depends on the staff part of 003 and on the contract of `ScheduleChanged`,
  both done by a colleague (student, 2026-12-03). It is not started before that contract exists, and US1 to US3 do not
  wait for it. If it does not arrive in time, US4 is reported as not delivered (first to drop in `Team-Plan.md`).
- **Out of scope**: email, push and delivery confirmation beyond "read" (Q-03); announcing closures (C-06); the history
  pages (011); notifications to staff; notifications about tickets, validations or occupancy; computing alternatives.

## User Scenarios & Testing *(mandatory)*

### User Story 1 — Passenger manages subscriptions and preferences (Priority: P1)

As a passenger, I want to choose the lines, stops and trips I follow and the kinds of change I want to hear about, so
that I only receive what matters to me.

**Why this priority**: it is RF-16, and nobody can be notified without it.

**Independent Test**: subscribe to a line, a stop and a trip, change a preference, cancel one subscription, and confirm
what is listed, with another passenger's data unaffected.

**Acceptance Scenarios**:

1. **Given** a signed-in passenger, **When** they subscribe to a line, a stop or a trip that exists, **Then** it is
   listed among their subscriptions, with a name they recognise. [FR-001, FR-002, FR-006]
2. **Given** an active subscription, **When** the same one is requested again, **Then** there is still one. [FR-004]
3. **Given** an active subscription, **When** its owner cancels it, **Then** it is no longer listed, later changes do not
   notify because of it, and it is kept. [FR-005, FR-023]
4. **Given** a passenger who never changed preferences, **When** they open them, **Then** every kind of change is on.
   [FR-007]
5. **Given** a preference, **When** the passenger changes it, **Then** it is shown changed and applies to later
   processing. [FR-007, FR-008]
6. **Given** a visitor or a staff member, **When** they try any of this, **Then** it is refused and nothing changes.
   [FR-020]
7. **Given** a target that does not exist, **When** a passenger subscribes to it, **Then** it is refused and nothing is
   recorded. [FR-003]
8. **Given** the network information cannot be obtained, **When** a passenger subscribes, **Then** they are told to try
   later and nothing is recorded; their subscriptions, preferences and inbox still work. [FR-003, FR-021]

---

### User Story 2 — Affected passengers are notified of a disruption (Priority: P1)

As a passenger, I want to be notified when a disruption affects what I follow, so that I can adapt.

**Why this priority**: it is RF-17 and the notification part of RF-20.

**Independent Test**: with passengers subscribed to affected and unaffected lines, stops and trips, record one
disruption of each type and scope and compare who was notified with FR-010.

**Acceptance Scenarios**:

1. **Given** a recorded disruption, **When** it is processed, **Then** every passenger with a matching subscription and
   that kind of change on gets one notification, and nobody else. [FR-009, FR-010, FR-011]
2. **Given** a passenger with several matching subscriptions, **When** the disruption is processed, **Then** they get one
   notification. [FR-011]
3. **Given** a disruption already processed, **When** it is announced again, even at the same time, **Then** nobody gets
   another notification. [FR-012]
4. **Given** a passenger with delays off, **When** a delay affects their line, **Then** they are not notified; a
   cancellation still notifies them. [FR-008]
5. **Given** a passenger who subscribes after a disruption was processed, **When** it is still active, **Then** they are
   not notified of it. [FR-013]
6. **Given** notifications are unavailable, **When** staff record a disruption, **Then** it is recorded and shown, and
   affected passengers are notified when notifications return. [FR-014, FR-022]

---

### User Story 3 — Passenger reads the inbox (Priority: P1)

As a passenger, I want to see my notifications and which I have read, so that I do not miss a change.

**Why this priority**: it is the only delivery channel (Q-03).

**Independent Test**: with read and unread notifications of two passengers, consult and mark them and confirm that each
passenger sees and changes only their own.

**Acceptance Scenarios**:

1. **Given** a passenger with notifications, **When** they open the inbox, **Then** all are listed, newest first, with
   what changed, where, when, the operator's notice and whether it is read. [FR-015, FR-016]
2. **Given** an unread notification, **When** it is marked as read, **Then** it stays read; repeating it changes
   nothing. [FR-017]
3. **Given** several unread, **When** the passenger marks all as read, **Then** all those shown to them become read.
   [FR-018]
4. **Given** unread notifications, **When** the passenger uses the application, **Then** their number is visible.
   [FR-019]
5. **Given** another passenger's notification, **When** a passenger asks for it or marks it, **Then** nothing is
   shown or changed, and it is not revealed that it exists. [FR-020]
6. **Given** a disruption closed early, **When** the notification is read, **Then** it shows the planned period and
   leads to the timetables, where the current state is. [FR-016]
7. **Given** the network component is down, **When** a signed-in passenger opens the inbox, **Then** it works. [FR-021]

---

### User Story 4 — Affected passengers are notified of a timetable change (Priority: P3)

As a passenger, I want to be notified when a timetable I follow changes, so that I learn of it before it applies.

**Why this priority**: first to be dropped in the team plan; depends on the staff part of 003.

**Independent Test**: as staff, change a future timetable and compare who was notified with FR-025.

**Acceptance Scenarios**:

1. **Given** a timetable change announced by 003, **When** it is processed, **Then** subscribers of the affected line,
   stops and trips get one notification with the line, direction, kind of day and date from which it applies, according
   to their preferences. [FR-024, FR-025]
2. **Given** the same announcement again, **When** it arrives, **Then** there is no other notification. [FR-012]
3. **Given** notifications are down, **When** staff change a timetable, **Then** the change is kept. [FR-022]

### Edge Cases

- A subscription is cancelled, or a preference changed, while a disruption is processed: the passenger gets one complete
  notification or none, according to which finished first. After the cancellation is confirmed, no disruption whose
  processing starts later notifies because of it. [FR-008, FR-011]
- The same subscription is requested several times at once: one exists. [FR-004]
- A cancelled target is subscribed again: it is active again; what was processed in between does not notify. [FR-013]
- Cancelling a subscription that is already cancelled: same result. [FR-005]
- A new notification arrives while all are being marked as read: one that the passenger had not been shown stays unread.
  [FR-018]
- The announcement has unknown extra content: it is ignored. Required content missing or wrong: nobody is notified, it is
  set aside visibly and does not block the next ones. [FR-014]
- The processing fails halfway: it is all undone and tried again; nobody gets a second notification. [FR-012, FR-014]
- A disruption is processed after its period ended, or after being closed: subscribers are still notified. [FR-013]
- A disruption is for an account that has no subscriptions: nothing. [FR-010]
- A notice contains markup: it is shown as text. [FR-016]
- The session ends before saving a form: the passenger is asked to sign in again and nothing changes. [FR-020]
- The notification component is down: consultation, purchase and staff pages work; its pages say it is unavailable.
  [FR-021, FR-022]
- The clock changes, or a trip runs after midnight: FR-010 follows the rules of 004 (C-01, A-01, A-02).

## Requirements *(mandatory)*

### Functional Requirements

**Subscriptions and preferences**

- **FR-001**: A signed-in passenger MUST be able to subscribe to a **line**, a **stop** or a **trip**. [RF-16]
- **FR-002**: A trip subscription MUST be to a scheduled trip of the timetable, on every day it runs. [RF-16; C-02]
- **FR-003**: The target MUST exist when subscribing. If that cannot be checked, the subscription is refused as temporary
  and nothing is recorded. [RF-16; RNF-04; C-04]
- **FR-004**: A passenger MUST have at most one active subscription per target; repeating it returns the same one.
  [RNF-05]
- **FR-005**: A passenger MUST be able to cancel their subscriptions; repeating it is safe. Notifications already
  received stay. [RF-16; RNF-05; TD-06]
- **FR-006**: A passenger MUST be able to consult their active subscriptions, with the line, stop or trip identified by
  name, direction and departure time where they apply. [RF-16; RNF-18]
- **FR-007**: A passenger MUST be able to consult and change, for each kind of disruption of 004 (delay, cancellation,
  diversion, stop not served), whether they want notifications; all start on. [RF-16; C-01]
- **FR-008**: The subscriptions and preferences that count MUST be those in force when the change is processed. [RF-17;
  A-02]

**Notifying disruptions**

- **FR-009**: Each disruption announced by 004 MUST be processed; those affected are notified in the application only.
  [RF-17, RF-20; Q-03]
- **FR-010**: A disruption MUST match: [RF-17; Q-04; C-03; C-04; C-13]
  - a **line** subscription, when it is of the line, of a trip of the line, or of a stop of the line;
  - a **stop** subscription, when the stop is not served by it; or when it is a delay or cancellation of a line that
    serves the stop, or of a trip that calls at the stop. A diversion at other stops does not match;
  - a **trip** subscription, when it is of that trip; when it is of its line and selects the trip on some service day by
    the rules of 004 (departure from the first stop in the period for delays and cancellations; scheduled time at an
    affected stop in the period for diversions); or when it is of a stop at which the trip is scheduled in the period.

  In every other case nobody is notified.
- **FR-011**: A passenger MUST get at most one notification per disruption, however many subscriptions match. [RF-17;
  RNF-05; A-03]
- **FR-012**: Repeated or simultaneous announcements of one change MUST NOT give another notification, nor change one
  already given. [RNF-05]
- **FR-013**: A change MUST be processed once, whatever its period or closure by then; passengers who subscribe later are
  not notified of it. [C-05; C-06; C-07]
- **FR-014**: A temporary failure MUST NOT lose a notification: the processing is undone whole and repeated. Announcements
  that can never be processed MUST be set aside, visible to operators, without blocking the others. Visible means in the log
  and in the set-aside queue; metrics and alarms belong to 013. [RNF-04, RNF-06]

**Inbox**

- **FR-015**: A passenger MUST see all their notifications, newest first, and no one else's. [RF-17; Q-03; TD-06]
- **FR-016**: A notification MUST show the kind of change, the line, the trip (direction, service day
  and departure time, never only an identifier) or the stops, the planned period in Europe/Lisbon,
  the delay if any, the operator's notice as plain text and when it was received, and lead to the timetables. It MUST say
  that the period is the planned one. [RF-17; RNF-18; C-06]
- **FR-017**: A notification starts unread; its owner MUST be able to mark it as read. Read is final and repeating it is
  safe. [Q-03; C-08]
- **FR-018**: A passenger MUST be able to mark as read, at once, all notifications of the page they were shown. [Q-03; C-08]
- **FR-019**: The number of unread notifications MUST be visible to the passenger in their area. [Q-03; RNF-18]

**Access and failure**

- **FR-020**: All of this MUST be for passengers only, each on their own data. "Not signed in" and "not allowed" are
  distinct refusals, checked by the component that performs the operation. [Q-05; RNF-11; 005 FR-006 to FR-009]
- **FR-021**: With the network and account component down, a passenger already signed in MUST be able to see the inbox,
  mark as read, consult and cancel subscriptions and use preferences; announcements already received are still processed.
  [RNF-03; TD-01]
- **FR-022**: Failure of notifications MUST NOT undo, delay or prevent a staff change, a consultation or a purchase.
  [RF-20; RNF-03, RNF-06]
- **FR-023**: Subscriptions, their cancellations, and notifications with the moment they were read MUST be kept without
  deletion. [TD-06]

**Timetable changes** (US4)

- **FR-024**: Each timetable change announced by 003 MUST be processed as in FR-008, FR-009 and FR-011 to FR-023, with the
  line, direction, kind of day and first service day instead of the period. [RF-17, RF-20; Q-06]
- **FR-025**: It MUST match active subscriptions to the affected line, to the stops of that line and direction, and to the
  trips of the timetable that is replaced. Passengers MUST be able to turn this kind of notification off; it starts on.
  [Q-06; C-09; A-04]
- **FR-026**: A subscription to a trip of the replaced timetable MUST end, kept, on the first service day of the new one;
  until then it still matches disruptions. The notification says so and asks the passenger to choose another trip. It is
  never moved to a trip of the new timetable. [Q-06; TD-06; C-09]
- **FR-027**: Matching MUST use the network as copied when subscribing. [C-04; C-10]

### Key Entities

- **Subscription**: one passenger and one line, stop or trip; when it started and, if cancelled, when; what is known of
  the target (name, lines and directions, stops, scheduled times, kind of day).
- **Preferences**: per passenger, which kinds of change they want.
- **Notification**: one passenger and one change; its content when processed, when received and when read.
- **Processed change**: identifies a change already processed.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: In 100% of tests of the types, scopes and kinds of subscription, including the first and last instant of
  the period, the notified passengers are exactly those of FR-010.
- **SC-002**: In 100% of repetition tests (2 and 10 announcements, in sequence, at once, and interleaved with
  cancellations and preference changes), each passenger has at most one notification per change.
- **SC-003**: 100% of disruptions announced while notifications, or their storage, were down are notified after they
  return.
- **SC-004**: In 100% of access tests, visitors, passengers and staff can do only what FR-020 allows.
- **SC-005**: With the network and account component stopped, a signed-in passenger completes everything in FR-021.
- **SC-006**: With notifications stopped, 100% of staff recordings, consultations and purchases tested succeed.
- **SC-007**: With everything running, a recorded disruption is in the inbox of its subscribers in under 10 seconds in
  every test (A-05).
- **SC-008**: 95% of inbox consultations take under 2 seconds under the normal load of TD-05 (measured by feature 012).

## Clarifications

### Session 2026-12-03

Answered by the student (@Gmoreira346), accepting all the recommendations. They are not team decisions; to be confirmed
in the team review.

- **C-01** Q: Which preferences exist? → A: on/off per disruption type, all on at first. (FR-007)
- **C-02** Q: What is a trip subscription? → A: the scheduled trip, every day it runs. (FR-002)
- **C-03** Q: How does a scope match each subscription? → A: FR-010.
- **C-04** Q: Where do the stops and times for matching come from (004 O-07)? → A: checked and copied when subscribing;
  no new field in the event. (FR-003, FR-010)
- **C-05** Q: Are later subscribers told of active disruptions? → A: No. (FR-013)
- **C-06** Q: What about closures (004 O-02)? → A: not notified; the planned period is shown. (FR-013, FR-016)
- **C-07** Q: And a disruption processed after its period? → A: still notified. (FR-013)
- **C-08** Q: Can read become unread? → A: No; mark one or all. (FR-017, FR-018)
- **C-09** Q: Which trips does a timetable change affect, and what becomes of their subscriptions? → A: those of the
  replaced timetable; they end when the new one applies, without an automatic replacement. (FR-025, FR-026)
- **C-10** Q: Which network is used after a change? → A: the copy made when subscribing. (FR-027)
- **C-11** Q: Is code written before the team reviews? → A: Yes, as in 004; merged only after them. Risk: rework.
- **C-12** Q: Who builds what is missing of 003? → A: first this work, then, the same day, a colleague. (Scope, O-04)
- **C-13** Q: Is a stop told of a delay or cancellation of one trip that does not call there? → A: No (changes C-03, which
  said line and direction). (FR-010)
- **C-14** Q: How are the replaced trips known? → A: from the event, without asking `core`. The student accepted a list
  of them in the event; the plan replaces it by the first service days (P-11), confirmed by the student on 2026-12-03. (FR-025,
  FR-026)
- **C-15** Q: Does a change of stops notify? → A: No, for now; a limitation. (O-04)
- **C-16** Q: Which preference? → A: one, "timetable changes", on at first. (FR-025)
- **C-17** Q: Who corrects the loss of trips found in the review of pull request 101 (a timetable saved during a stop
  change loses its trips)? → A: this work, in its own commit, with T023, if @hramos08 agrees. (O-04)

## Open Questions

- **O-01 (U4)**: the event envelope of [008](../008-occupancy/contracts/events.md) is not agreed. It is presumed here, as
  004 did. `ScheduleChanged` has a proposal of contract
  ([003](../003-network-and-timetables/contracts/schedule-changed.md)), not accepted by its owner yet.
- **O-02 (ownership)**: `Team-Plan.md` and issues #31, #32 and #35 give 009 to @MikeCelos; the handover to @Gmoreira346
  is stated by the student and not recorded by the team. No branch, pull request or commit of @MikeCelos was found on
  GitHub on 2026-12-03.
- **O-03 (004 O-08)**: disruptions announced before this feature first runs in an environment reach nobody. Accepted as
  a limitation.
- **O-04 (owner of 003)**: the contract of `ScheduleChanged` must let US4 find the line, direction, kind of day, first
  service day and replaced timetable, and give a unique identifier. Proposed by this feature; @hramos08 lets 009 build
  it (003 T023), as stated by the student on 2026-12-03. Presumed at first that stop orders do not change. Pull request
  101 lets staff change them at once: C-10 then gives old results until the passenger subscribes again, and nobody is
  told (C-15). Whether Q-06 asks for an event there is for the team, with 003 O-01 and O-02.
- **O-05 (@rodrigomanao)**: the web application needs the address of the notification component in the environments.
- **O-06 (team)**: code before the reviews is a deviation from `Team-Plan.md` (C-11); the team has not accepted it.
- **O-09 (owner of 011)**: TD-06 says staff can consult subscriptions and notifications. They are kept here (FR-023), but no
  operation shows them to staff; presumed to be part of 011.

## Assumptions

Proposed by the agent, not team decisions; to be confirmed in review.

- **A-01**: Times and service days follow 004 (A-01, A-02, C-01), including its calendar of public holidays.
- **A-02**: "In force" means recorded when the processing decides who is affected, not when staff made the change.
- **A-03**: RNF-05's "duplicate notifications" includes one passenger notified twice of one disruption through two
  subscriptions.
- **A-04**: Timetable changes need a preference of their own, since C-01 lists only disruption types.
- **A-05**: The 10 seconds of SC-007 are a testing bound, not a team target.
- **A-06**: A stop subscription does not check the time at which lines pass; a delay or cancellation of a line concerns
  its stops whatever the period.
- **A-07**: A passenger may follow any number of targets. It is a limitation: there is no bound on what is stored.
- **A-08**: A line disruption covers both directions and not other lines that share its stops (004 A-03).
- **Dependencies**: 001 and 003 for lines, stops and trips; 004 for the announcement; 005 for the session; U4; 011 uses the
  history kept here.
