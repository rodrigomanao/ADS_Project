# Feature Specification: Occupancy

**Feature Branch**: `feat/008-occupancy`

**Created**: 2026-12-01

**Status**: Draft — ready for review, then technical planning

**Input**: RF-13 and RF-14 of the project statement; team decision TD-04 (occupancy counted from validations, fictitious capacity 80, passenger levels); Q-02 (a validation refers to a scheduled trip of the service day); decisions of @rodrigomanao on 2026-12-01 recorded under Assumptions.

## User Scenarios & Testing

### User Story 1 - Count a trip's occupancy from its validations (Priority: P1)

Every successful ticket validation on a scheduled trip of a service day adds one boarding to that trip's occupancy. The count is kept per trip and service day, against the trip's capacity, and every change is announced to other components.

**Why this priority**: RF-13 asks for occupancy that is "updated by the defined events". Without the count, nothing else in this feature has data.

**Independent Test**: Publish successful validation events for a trip of a service day, including the same event more than once, and check that the trip's occupancy equals the number of distinct successful validations and that one occupancy change is announced for each counted validation.

**Acceptance Scenarios**:

1. **Given** a scheduled trip of a service day with no validations, **When** a successful validation for it is received, **Then** its occupancy is 1 of a capacity of 80 and an occupancy change is announced with the new count, the capacity and the level. [FR-001, FR-002, FR-006; RF-13; TD-04]
2. **Given** a validation that was already counted, **When** the same validation is received again (a retry or a replayed message), **Then** the occupancy does not change and no new change is announced. [FR-003; RNF-05]
3. **Given** the same scheduled trip on two different service days, **When** validations are received for each day, **Then** each day has its own occupancy. [FR-001; Q-02]
4. **Given** a trip already at its capacity of 80, **When** another successful validation is received, **Then** it is counted (81 of 80) and the validation itself is not affected. [FR-005]

---

### User Story 2 - Staff consult occupancy (Priority: P1)

A staff member chooses a line, a direction and a service day and sees, for each scheduled trip, its departure time, how many passengers boarded, the capacity, the percentage and the level, and sees the numbers change as validations arrive.

**Why this priority**: RF-14 requires that operations staff can consult occupancy and capacity; it is the main consumer of the count.

**Independent Test**: Sign in as staff, open the occupancy view for a line, direction and day with known validations, and compare each trip's numbers with the validations recorded; record a new validation and check that the view shows it.

**Acceptance Scenarios**:

1. **Given** a signed-in staff member, **When** they open occupancy for a line, a direction and a service day, **Then** every scheduled trip of that timetable is listed in departure order with its boardings, capacity, percentage and level, including trips with no boardings (0 of 80). [FR-007, FR-008]
2. **Given** the occupancy view is open, **When** a new validation is counted for a listed trip, **Then** the view shows the new number within 5 seconds without a manual reload. [FR-009; SC-001]
3. **Given** a passenger or a visitor who is not signed in, **When** they request the staff occupancy information, **Then** it is refused. [FR-010; RNF-11; Q-05]

---

### User Story 3 - Passengers see how full a bus is (Priority: P2)

Where a passenger sees a coming trip — the next departures of a stop on the network map and the trips proposed by the journey planner — they also see its occupancy level: Low, Medium or High, never the exact numbers.

**Why this priority**: RF-14 asks that passengers receive occupancy "where appropriate"; TD-04 decides they see a level. It builds on the count and the staff view.

**Independent Test**: With known validations on a trip, open the stop card of one of its stops and plan a journey that uses it, and check that both show the level that TD-04 gives for its percentage, and no number.

**Acceptance Scenarios**:

1. **Given** a trip with 39 boardings of 80 (49%), **When** it appears in a stop's next departures or in a planned journey, **Then** it shows "Low". [FR-004, FR-011; TD-04]
2. **Given** a trip with 40 boardings (50%) or 68 boardings (85%), **When** it appears, **Then** it shows "Medium"; with 69 boardings (86%) or more it shows "High". [FR-004]
3. **Given** occupancy information is temporarily unavailable, **When** a passenger opens the stop card or the planner, **Then** the departures and journeys are shown as before, without a level, and nothing else fails. [FR-012; RNF-03]

### Edge Cases

- A validation is received twice, or messages arrive again after a restart: each validation is counted once (FR-003).
- A validation names a trip or a service day that has no scheduled trip: it is not counted and is logged for staff investigation; it never blocks other validations (FR-013).
- Validations arrive out of order: the count does not depend on order, and the announced count only grows.
- More than 80 boardings: counted, shown as over 100% to staff and as "High" to passengers; validation is never refused because of occupancy (FR-005).
- The trip has already reached its last stop: later validations are still counted for that trip and service day; there is no alighting data, so occupancy is the number of boardings during the whole trip (see Assumptions, limitation).
- The component that counts occupancy is down: validations are not lost (they are counted when it is back, FR-003), and passenger consultations of lines, stops and timetables keep working (FR-012).
- A trip that runs after midnight belongs to the service day on which it started (as in the timetables of feature 003).

## Requirements

### Functional Requirements

- **FR-001**: The system must keep, for each scheduled trip of a service day, the number of boardings (successful validations counted) and the capacity. [RF-13; TD-04; Q-02]
- **FR-002**: Each successful validation of a ticket on a scheduled trip of a service day must increase that trip's boardings by one. Failed or refused validation attempts are not counted. [RF-13; TD-04]
- **FR-003**: Counting must be idempotent: a validation already counted, identified by its unique validation identifier, must not change the occupancy again, whatever the number of times it is received. [RNF-05; principles §4]
- **FR-004**: The occupancy level must be Low under 50% of capacity, Medium from 50% to 85% inclusive, and High over 85%. With the capacity of 80: Low up to 39 boardings, Medium 40 to 68, High 69 or more. [TD-04]
- **FR-005**: Occupancy must never block or change the result of a validation; boardings above capacity are counted and reported as such. [Decision 2026-12-01]
- **FR-006**: Every counted validation must publish an occupancy change event carrying the trip, the service day, the boardings, the capacity, the level and when it was counted, with a unique event identifier and a version, delivered at least once. [RF-13; RNF-02; U4; conventions "APIs and events"]
- **FR-007**: Staff must be able to consult, for a line, a direction and a service day, every scheduled trip of the applicable timetable with its departure time, boardings, capacity, percentage and level, in departure order. [RF-14]
- **FR-008**: Trips with no counted validation must be shown with 0 boardings, not omitted. [RF-14]
- **FR-009**: The staff view must reflect a newly counted validation within 5 seconds while it is open. [RF-14]
- **FR-010**: Staff occupancy information must be available only to signed-in staff; passengers see levels only. [RNF-11; Q-05; TD-04]
- **FR-011**: Passengers must see the level (never the numbers) of a trip in the next departures of a stop on the network map and in the journeys proposed by the journey planner. [RF-14; TD-04; decision 2026-12-01]
- **FR-012**: If occupancy cannot be obtained, passenger and staff pages must still show trips, departures and journeys, marked as without occupancy, and the consultation of lines, stops and timetables must not be affected. [RNF-03; principles §5]
- **FR-013**: A validation that names an unknown trip or a service day without that trip must not be counted, must be logged with its identifiers, and must not stop the counting of other validations. [principles §4]

### Key Entities

- **Trip occupancy**: one scheduled trip on one service day (trip identifier from the timetables of feature 003, service date in Portugal's local time); boardings; capacity (80); derived percentage and level; time of the last change.
- **Counted validation**: the unique identifier of a successful validation already counted, with the trip and service day it was counted for; it is what makes counting idempotent.
- **Validation event** (consumed; produced by feature 007, `TicketValidated`): must carry at least a unique event identifier, the validation identifier, the trip identifier, the service day, the result (successful), and when it happened. The contract belongs to feature 007; the fields above are what 008 needs from it (U4). Proposal: [contracts/ticket-validated.md](contracts/ticket-validated.md).
- **Occupancy change event** (produced, `OccupancyChanged`): event identifier, version, trip identifier, service day, boardings, capacity, level, time counted; no ticket or passenger data. Contract: [contracts/occupancy-changed.md](contracts/occupancy-changed.md); envelope and transport proposed for all U4 events in [contracts/events.md](contracts/events.md).

## Success Criteria

### Measurable Outcomes

- **SC-001**: After a successful validation, the staff view shows the new number within 5 seconds in 95% of cases under the normal load of TD-05.
- **SC-002**: Receiving the same validation 1, 2 or 10 times gives the same occupancy and exactly one occupancy change event.
- **SC-003**: For every boundary of FR-004 (39/40 and 68/69 of 80), the level shown to staff and to passengers is the one TD-04 defines.
- **SC-004**: With the occupancy component stopped, the network map, the stop card's departures and the journey planner still work, without levels; when it is back, validations received meanwhile are counted.
- **SC-005**: No passenger-facing page or response exposes a trip's number of boardings.

## Assumptions

- **Decisions of 2026-12-01 (@rodrigomanao, owner of 008):** occupancy never blocks validations; the capacity is 80 for every trip and staff cannot change it in this feature; passengers see the level in the stop card and in the journey planner; `OccupancyChanged` is published for every counted validation.
- **Service day:** a validation's trip is identified by the scheduled trip and the service date (Q-02 "scheduled trip of the service day"), because the timetables of feature 003 repeat the same trips every day of a type.
- **Five seconds (FR-009, SC-001):** proposed by the agent as a reasonable freshness for an operations view; not set by the statement or a team decision, to be confirmed in review.
- **Boardings only:** the system has no alighting data, so occupancy counts boardings during the whole trip and never decreases; this limitation is shown to staff and recorded (TD-04).
- **Dependency on 007:** occupancy is counted from feature 007's validation event. Until 007 publishes it, the count is exercised with test events that follow the fields listed under Key Entities; the agreed `TicketValidated` contract (U4) is a prerequisite of the plan.
- **Out of scope:** changing capacity, alerts or notifications about crowding, predicted occupancy, and per-stop load.
