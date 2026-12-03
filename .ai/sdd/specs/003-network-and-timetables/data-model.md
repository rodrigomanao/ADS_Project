# Data Model — Network and Timetables

**Feature:** [003-network-and-timetables](spec.md)
**Owner:** `core`

## Entities

### Line

Represents one of the three team-selected Metro Mondego corridors.

- `lineId`: stable identifier
- `designation`: passenger-readable name
- Relationships: one line has published directions and stops through each direction's ordered sequence

### Direction

Represents one published travel direction of a line.

- `directionId`: stable identifier unique within its line
- `lineId`: owning line
- `originLabel`, `destinationLabel`: passenger-readable endpoints from the official network data
- Relationships: one direction has one ordered stop sequence and multiple timetable versions

### Stop

Represents a passenger stop.

- `stopId`: stable identifier
- `name`: passenger-readable name

### StopOnDirection

Associates a stop with one line direction.

- `lineId`, `directionId`, `stopId`
- `position`: integer ordering value

**Invariants:** direction belongs to line; `(lineId, directionId, position)` is unique; the ordered sequence is returned as stored and is never alphabetically sorted. A staff change of a shared stretch is applied to every direction that contains it (D-5, FR-008).

### TimetableVersion

Represents a schedule for a direction and service-day category. The versions seeded from the official publications (V7) carry their source; staff versions may have none (D-1, V9 makes the source columns nullable).

- `timetableVersionId`
- `lineId`, `directionId`
- `serviceDayType`: `WEEKDAY`, `SATURDAY`, or `SUNDAY_OR_HOLIDAY`
- `sourceUrl`, `sourceDocumentName`, `sourceDocumentCreatedAt`, `retrievedAt`
- `effectiveFrom`, `effectiveTo` where applicable

The source document's file creation date is provenance, not the schedule's effective date. Staff must confirm the initial effective service date. Q-06 governs later changes, which apply to future service days and retain previous versions.

### ScheduledTrip

Represents one scheduled journey within a timetable version.

- `tripId`
- `timetableVersionId`
- `sequence`: stable order among trips in that timetable

### ScheduledStopTime

Represents the published time at a stop for a trip.

- `tripId`, `stopId`, `position`
- `localTime`: published clock time in the Europe/Lisbon network context
- `dayOffset`: calendar-day offset from the service day, used for trips continuing after midnight

**Invariants:** the stop belongs to the selected line direction; stop-time order follows `StopOnDirection.position`; along a trip, `dayOffset` days plus `localTime` never go backwards (FR-010); no time is generated when the source has no value.

## Relationships

```text
Line 1 ── * Direction
Direction 1 ── * StopOnDirection * ── 1 Stop
Direction 1 ── * TimetableVersion 1 ── * ScheduledTrip 1 ── * ScheduledStopTime
```

## Data ownership and lifecycle

- `core` is the sole writer for these entities under the project's table-ownership convention.
- Initial records are prepared from the official publications; future staff changes follow Q-06.
- Keep source and effective-date provenance with each timetable version so displayed information can be traced to its publication.
- A timetable change must produce `ScheduleChanged` using the contract agreed under U4; the event payload is outside this model until that team contract is approved.
