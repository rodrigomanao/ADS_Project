# Feature Specification: Network and Timetables

**Feature Branch**: `feat/003-network-and-timetables`

**Created**: 2026-11-30

**Status**: Draft — ready for technical planning

**Input**: The team decided to use three real Metro Mondego lines and use the operator's official website as the source for their timetables.

## User Scenarios & Testing

### User Story 1 - Consult the network (Priority: P1)

A passenger opens the network view, sees the three available lines, selects one, and consults its stops in travel order.

**Why this priority**: Passengers need to identify the line and stops before they can use its timetable.

**Independent Test**: Compare the displayed line list and selected line's stops with the approved Metro Mondego network data.

**Acceptance Scenarios**:

1. **Given** the approved network data is available, **When** a passenger opens the network view, **Then** the three configured lines are displayed: República–Serpins, Coimbra-B–Serpins, and Coimbra-B–República.
2. **Given** a passenger selects one of those lines, **When** its stops are displayed, **Then** the stops appear in the applicable travel order and match the approved network data.

### User Story 2 - Consult a timetable (Priority: P1)

A passenger selects a line, a direction, and a service-day category to find its scheduled departures and the expected times at its stops.

**Why this priority**: Timetable consultation is the main passenger outcome of this feature, and the published schedules must not be replaced with invented times.

**Independent Test**: For each configured line, compare the displayed schedule for each supported direction and service-day category against the applicable official Metro Mondego schedule.

**Acceptance Scenarios**:

1. **Given** a passenger selects one of the three lines, a direction, and a weekday, Saturday, Sunday, or holiday, **When** they request its timetable, **Then** the applicable published trips and expected times at stops are displayed.
2. **Given** no trips are published for the selected line, direction, and service-day category, **When** the passenger requests that timetable, **Then** the system clearly indicates that no service is published instead of showing invented times.
3. **Given** the official source publishes trips in both directions, **When** a passenger changes direction, **Then** the corresponding schedule is shown for the selected direction.

### User Story 3 - Maintain network and timetable information (Priority: P2)

An authorized staff member maintains the network and timetable information used by passenger consultations, using the official published schedules as the source for timetable data.

**Why this priority**: RF-18 requires operational staff to maintain network and timetable information; this keeps passenger information aligned with the published service.

**Independent Test**: Have an authorized staff member update a timetable entry, then verify that the passenger consultation reflects the maintained information according to the agreed effective-date rules.

**Acceptance Scenarios**:

1. **Given** an authorized staff member maintains network or timetable information, **When** a passenger later consults the affected information, **Then** the consultation reflects the maintained information and applicable effective-date rules.
2. **Given** a staff member is not authorized to maintain operational information, **When** they attempt that operation, **Then** the change is not applied.

### Edge Cases

- The selected line, direction, or service-day category has no published trips; show a clear no-service result.
- The official documents cover different parts of the service; timetable entries must be associated with the applicable source and must not be duplicated or combined incorrectly.
- A selected timetable entry has no expected time for a stop; do not fabricate a time.
- A timetable change must follow the already agreed change rules in Q-06, including its effective service day.

## Requirements

### Functional Requirements

- **RF-01**: Passengers MUST be able to consult the network, lines, and stops. The initial network MUST contain the three real lines República–Serpins, Coimbra-B–Serpins, and Coimbra-B–República.
- **RF-03**: Passengers MUST be able to consult published timetables and scheduled trips, including expected times at each stop.
- **RF-04**: Timetables MUST support weekdays, Saturdays, Sundays/holidays, and both directions for each of the three lines. The applicable timetable MUST be shown for the selected service-day category and direction.
- **RF-18 (network and timetable scope)**: Authorized staff MUST be able to maintain network and timetable information. The initial timetables are based on the applicable official Metro Mondego publication. Timetable versions added later by staff need no source document (decision of 2026-12-02, @hramos08; to be confirmed by the team). Staff may also create, rename, move and remove stops of a direction; the times of a removed stop are deleted. This feature does not define maintenance of ticket-related information.

### Key Entities

- **Line**: One of the three specified Metro Mondego services, with its stops and published service information.
- **Stop**: A passenger boarding or alighting point belonging to a line and appearing in the applicable travel order.
- **Direction**: A travel direction for a line, identified by its applicable endpoints and associated with the corresponding stop order and timetable.
- **Service-day category**: Weekday, Saturday, or Sunday/holiday, selecting the applicable published timetable.
- **Scheduled trip**: A published journey on a line and direction, with expected times at its stops.
- **Timetable source**: The official Metro Mondego page or timetable document from which the published service information is derived.

## Success Criteria

### Measurable Outcomes

- **SC-001**: Passengers can find all three specified lines and see their stops in the applicable order; every displayed line and stop matches the approved network data.
- **SC-002**: Every timetable entry included in the initial dataset matches its applicable official source for line, direction, service-day category, trip, and stop time; no timetable times are invented.
- **SC-003**: In a usability check, at least 90% of participants can identify the next published departure for a selected line, direction, and service-day category without assistance.
- **SC-004**: A staff-maintained network or timetable change is reflected in the passenger consultation according to Q-06's effective-date rules.

## Assumptions

- Q-08 was updated on 2026-11-30: the three real lines and official schedules replace the earlier fictitious network-and-timetable data decision. The decision and its impact are recorded in `Documentation/Structure.md` §4.2.
- The confirmed service-day categories are weekdays, Saturdays, and Sundays/holidays; both directions are in scope.
- The official source references are:
  - [Metro Mondego — travel schedules](https://www.metromondego.pt/pt/viajar#schedules)
  - [Suburban section timetable](https://files.metromondego.pt/metro-mondego/1794840984_hkfcW5SYrxSdYMnBtTId)
  - [Urban section timetable and frequencies](https://files.metromondego.pt/metro-mondego/1794841061_0fAmyT1SG9YSoT8AY8At)
- The passenger consultation remains public, consistent with the existing ordered-stops feature.
- The team approved on 2026-11-30 that each line has a distinct ordered stop sequence per direction. This supersedes feature 001's earlier A-01 decision; its specification and stops contract are updated to match.

## Scope

This feature covers passenger consultation and staff maintenance of the network and timetables for the three specified lines. Ticketing, occupancy, real-time vehicle location, disruptions, and additional lines are outside this feature's scope.
