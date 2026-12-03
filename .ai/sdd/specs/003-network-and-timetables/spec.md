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

An authorized staff member maintains the network and timetable information used by passenger consultations. The initial timetables come from the official publications; later versions are defined by staff without a source document (D-1).

**Why this priority**: RF-18 requires operational staff to maintain network and timetable information; this keeps passenger information aligned with the published service.

**Independent Test**: Have an authorized staff member update a timetable entry (no source document needed), then verify that the passenger consultation reflects the maintained information according to the agreed effective-date rules.

**Acceptance Scenarios**:

1. **Given** an authorized staff member maintains network or timetable information, **When** a passenger later consults the affected information, **Then** the consultation reflects the maintained information and applicable effective-date rules.
2. **Given** a staff member is not authorized to maintain operational information, **When** they attempt that operation, **Then** the change is not applied.
3. **Given** a staff member opens the timetable editor and chooses a line, direction and service-day category, **When** the timetable in effect loads, **Then** it is shown as a grid with one column per trip and one row per stop in the direction's order, and the effective date defaults to tomorrow (FR-002, FR-003).
4. **Given** the timetable grid, **When** the staff member copies a trip with a shift of N minutes, shifts a whole trip by N minutes, or deletes a trip, **Then** the grid shows the result and nothing is saved until they confirm (FR-003).
5. **Given** a cell holds an invalid time or a time earlier than the stop before it in the same trip, **When** the grid is checked, **Then** the error is shown in that cell and the timetable cannot be saved; a trip that runs past midnight is accepted and its later cells are marked as the next day (`dayOffset`) (FR-004).
6. **Given** valid edits, **When** the staff member asks to save, **Then** a before/after preview lists the trips added, removed and changed against the version in effect, and the new version is saved only after confirmation, from a later service day, without a source document (FR-001, FR-005).
7. **Given** a staff member saves a new stop order or a new stop for a direction, **When** anyone opens the network map or the line pages afterwards, **Then** they show the saved order, and a new stop has its own marker and name between its neighbours on the line's shape; a stop used by several lines has one shared marker (FR-006, FR-007).
8. **Given** two stops that are consecutive on the edited direction and also consecutive on other line directions, **When** the staff member changes their order or removes one of them, **Then** before saving the page lists every line and direction that will change and asks for confirmation, and on confirmation every one of those directions (in reverse order on a reverse direction) changes in one transaction (FR-008, FR-009).
9. **Given** a stop that only the edited direction uses, **When** it is added, moved or removed, **Then** no other line or direction changes (FR-008).
10. **Given** a stop-order change after which the times of some trips of an affected direction no longer increase, **When** the staff member asks to save, **Then** the change is refused, the page lists the trips that need new times, and the change is saved only together with times the staff member types for those trips; no time is generated (FR-010).

### Edge Cases

- The selected line, direction, or service-day category has no published trips; show a clear no-service result.
- The official documents cover different parts of the service; the seeded timetable entries (V7) must be associated with the applicable source and must not be duplicated or combined incorrectly. Staff versions may have no source (FR-001).
- A selected timetable entry has no expected time for a stop; do not fabricate a time.
- A timetable change must follow the already agreed change rules in Q-06, including its effective service day.
- A shared stretch is two or more stops that are consecutive, in the same or in reverse order, on the edited direction and on another direction. A stop that is not part of any shared stretch, including a newly created stop, changes only the edited direction.
- A stop that appears more than once in one direction is outside the propagation rule (open question O-03 below).

## Clarifications

### Session 2026-12-03

Decisions of the feature owner (@hramos08), to be confirmed by the team:

- **D-1** Timetables without an official document: staff create and change timetables without attaching or naming an official source. Only the initial seed (V7) keeps official provenance. Q-06 still applies: a change applies from the next service day, earlier versions are kept, and a change on the same day is refused. → FR-001.
- **D-2** Intuitive timetable editing in `/staff/timetables`: choose line, direction and day type; an editable grid with one column per trip and one row per stop in the direction's order; add a trip by copying another with an N-minute shift; delete a trip; shift a whole trip; effective date defaults to tomorrow; errors shown in the cell concerned (invalid time, times that do not increase along the trip, midnight crossing done with `dayOffset`); a before/after preview before saving. Use the existing components and `globals.css`; no new dependencies. → FR-002 to FR-005.
- **D-3** A stop-sequence change must show on the drawing: after saving in `/staff/network`, the network map (`NetworkMapSection`, `NetworkBackdrop`, `network-geometry.ts`, `network-store`) and the line pages show the new order, with no stale cache (`timetable-cache.ts`, `/api/network`). → FR-006.
- **D-4** A new stop must appear on the drawing: marker, name, and correct position between its neighbours on the line's shape. If several lines use it, one shared marker (`MERGE` rule). → FR-007.
- **D-5** A change of order propagates to the other lines: when the order changes on a stretch shared with other lines (the same consecutive stops), the same change applies to the directions of those lines that contain the stretch, including the reverse direction with the order reversed, in one transaction. Before saving, the page says which lines and directions will change and asks for confirmation. Stops that exist on one line only do not affect the others. In the timetables of the affected directions, times must keep increasing; if they do not, the change is refused and the page shows which trips need new times. Do not invent times. → FR-008 to FR-010.

Answers of the feature owner on 2026-12-03 to cases D-5 did not decide (asked by the agent; to be confirmed by the team):

- **Times broken by a reorder.** Because times follow their stop in every timetable version, almost any reorder breaks the times of the trips in effect, and a new version (Q-06) cannot fix today's. Answer: after the refusal, staff type new times for the listed trips; the reorder and those times are saved together in one transaction. This changes existing timetable versions in place, an exception to Q-06 limited to stop-sequence changes (stop removal already changed versions in place since 2026-12-02).
- **Removal in a shared stretch.** Answer: removing a stop that belongs to a shared stretch also removes it from the other directions that contain the stretch, and deletes its times there.

Later decisions of the feature owner on 2026-12-03 (@hramos08), taken while trying the pages; to be confirmed by the team:

- **D-6** Stops are only added and removed in `/staff/network`; the page no longer moves or renames them. The `core` API still accepts reorders and renames, so D-5 keeps applying to it.
- **D-7** A new stop gets its times from the running minutes staff give: from the stop before and to the stop after (one of them at either end). `core` writes the new stop's time in every trip that runs both neighbours and moves the later stops of the trip to match. Staff give the minutes, so no time is invented (D-5).
- **D-8** A new stop can also go into other directions, of any line, that run straight between the same two stops (in either order). The page offers only those, one per line, unticked; a ticked one gets the stop with the same minutes, swapped in the reverse direction, in the same transaction. This narrows "new stops never affect other lines" (D-5) to an explicit choice.
- **D-9** In the timetable grid, shifting or copying a trip also moves, by the same minutes, the trips it reaches, so the trips keep their order. Trips must leave the first stop in departure order: a trip may not leave before the trip ahead of it (error shown in its cell).
- **D-10** Changing the time of one stop in the grid moves the later stops of the same trip by the same delay or advance.
- **D-11** A trial mode (changes kept only in the browser) was used to try D-6 to D-10 and then removed the same day: every change is saved in `core` after a review. Timetable versions still apply from the chosen date after today (Q-06); stop changes and their computed times apply at once (O-01).

### Open questions

- **O-01** The exceptions to Q-06 and TD-06 above (versions changed in place by stop-sequence changes) need team confirmation.
- **O-02** `ScheduleChanged` (T023) still waits for U4; a stop-sequence change that rewrites times may also need to publish it once U4 defines the event.
- **O-03** A direction that lists the same stop twice is not covered by D-5. Such directions are left out of propagation until the team decides.

## Requirements

### Functional Requirements

- **RF-01**: Passengers MUST be able to consult the network, lines, and stops. The initial network MUST contain the three real lines República–Serpins, Coimbra-B–Serpins, and Coimbra-B–República.
- **RF-03**: Passengers MUST be able to consult published timetables and scheduled trips, including expected times at each stop.
- **RF-04**: Timetables MUST support weekdays, Saturdays, Sundays/holidays, and both directions for each of the three lines. The applicable timetable MUST be shown for the selected service-day category and direction.
- **RF-18 (network and timetable scope)**: Authorized staff MUST be able to maintain network and timetable information. The initial timetables are based on the applicable official Metro Mondego publication. Timetable versions added later by staff need no source document (decision of 2026-12-02, @hramos08; to be confirmed by the team). Staff may also create, rename, move and remove stops of a direction; the times of a removed stop are deleted. This feature does not define maintenance of ticket-related information.

- **FR-001 (D-1)**: Staff MUST be able to create and change timetable versions without attaching or naming an official source. Only the versions seeded from the official publications (V7) keep official provenance. Q-06 still applies: a change starts on a later service day, earlier versions are kept, and a same-day change is refused (`EFFECTIVE_DATE_NOT_FUTURE`).
- **FR-002 (D-2)**: The staff timetable editor MUST let staff choose the line, direction and service-day category, and MUST show the selected timetable as an editable grid with one column per trip and one row per stop in the direction's order. The effective date MUST default to the next service day (tomorrow).
- **FR-003 (D-2)**: In the grid, staff MUST be able to add a trip by copying any trip with a shift of N minutes, delete a trip, and shift every time of one trip by N minutes.
- **FR-004 (D-2)**: The grid MUST show each error in the cell concerned: a value that is not a time, and a time earlier than the previous stop of the same trip. A trip that passes midnight MUST be stored with `dayOffset` (the cell shows it as the next day), not refused.
- **FR-005 (D-2)**: Before saving a timetable, the page MUST show a before/after preview against the version in effect (trips added, removed and changed) and save only after confirmation.
- **FR-006 (D-3)**: After a stop-sequence change is saved, the network map (`NetworkMapSection`, `NetworkBackdrop`) and the passenger line pages MUST show the saved order on their next load; no cache may serve the previous order.
- **FR-007 (D-4)**: A new stop MUST appear on the map with a marker and its name, placed on its line's shape between its neighbours in the saved order. A stop used by several lines MUST have one shared marker (the `MERGE` rule of `network-geometry.ts`).
- **FR-008 (D-5, answers of 2026-12-03)**: When staff reorder stops, or remove a stop, inside a shared stretch, the same change MUST be applied to every other direction (of any line, the edited line's reverse direction included) that contains the stretch, in reverse order on a direction that runs the stretch the other way. Additions, new stops and stops outside a shared stretch MUST NOT change other directions. All changed directions MUST be saved in one transaction.
- **FR-009 (D-5)**: Before saving a stop-sequence change, the page MUST show which lines and directions will change, with their order before and after, and ask for confirmation.
- **FR-010 (D-5, answer of 2026-12-03)**: In every direction changed by FR-008, including the edited one, each trip's times MUST keep increasing along the new stop order (they never go backwards, compared to the minute as staff see them; equal consecutive times are allowed, as in the published data). If they do not, the change MUST be refused and the page MUST list the trips that need new times. Staff may then type new times for those trips; the stop-sequence change and the typed times are saved together in one transaction. The system MUST NOT generate times.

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
