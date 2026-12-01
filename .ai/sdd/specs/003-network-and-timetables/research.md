# Research — Network and Timetables

**Date:** 2026-11-30
**Feature:** [spec.md](spec.md)

## Official source verification

The [Metro Mondego travel page](https://www.metromondego.pt/pt/viajar#schedules) currently lists two schedule documents:

- [Suburban section timetable](https://files.metromondego.pt/metro-mondego/1794840984_hkfcW5SYrxSdYMnBtTId)
- [Urban section timetable and frequencies](https://files.metromondego.pt/metro-mondego/1794841061_0fAmyT1SG9YSoT8AY8At)

The suburban document has six pages and contains separate weekday, Saturday, and Sunday/holiday tables in both travel directions. Its route heading covers Coimbra-B/República to Corvo/Lousã/Serpins and the return direction. The urban document has one page, covers Coimbra-B/República/Vale das Flores, and distinguishes weekdays, Saturdays, and Sundays/holidays. Together, the documents are consistent with the three team-selected corridors; the exact mapping of each published trip to the three application lines must be preserved during data preparation.

PDF metadata reports creation dates of 2026-11-16 for the suburban document and 2026-11-09 for the urban document. These are file creation dates, not stated service-validity dates. No explicit effective date was identified in the extracted document text. The operator page and documents were checked on 2026-11-30.

## Decisions

### Use official published data as the canonical source

**Decision:** Populate the initial network and timetable dataset from the two current official publications. Do not invent trip or stop-time values. Keep the official source URL, document metadata, retrieval date, and confirmed effective date with the imported timetable version.

**Rationale:** Q-08 and the feature specification require real service information. The published documents already distinguish the relevant service-day categories and directions.

**Alternatives considered:** Retain fictitious demonstration timetables (rejected by amended Q-08); fetch a PDF from the operator on every passenger request (rejected because it couples page availability to an external site and does not provide the staff-maintained, versioned data required by RF-18 and Q-06).

**Effective-date handling:** The documents' creation metadata is not sufficient to establish when their schedules take effect. Before the initial data is published, staff must confirm the effective service date. Later changes follow Q-06 and retain prior timetable versions.

### Represent each published direction independently

**Decision:** A line has a distinct ordered stop sequence and timetable for each published direction. The team approved this on 2026-11-30, superseding A-01 in feature 001. The direction-aware v2 stop contract is recorded in [feature 001's contract](../001-query-sorted-stops/contracts/ordered-stops.md).

**Rationale:** The official timetable documents show outward and return service, and a single sequence cannot express the stop order in both directions.

**Alternatives considered:** Keep one canonical sequence and show reverse-direction times without a direction-specific stop order (rejected because the passenger would not receive a consistent ordered journey).

### Use the published service-day categories

**Decision:** Model `WEEKDAY`, `SATURDAY`, and `SUNDAY_OR_HOLIDAY`, matching the official documents. Do not infer a holiday calendar or add special-day categories not present in the sources.

**Rationale:** These categories are explicitly confirmed by the user and visible in the official timetable publications.

### Keep scheduled times in the service-day context

**Decision:** Store displayed local clock time plus a day offset from the selected service day for trips that pass midnight. Display times in the Europe/Lisbon network context.

**Rationale:** The suburban tables list after-midnight services in the same service-day table after late-evening departures. A day offset preserves ordering without displaying a fabricated clock time.

**Verification:** Confirm the interpretation against the complete official table when preparing the seed data.

### Preserve the existing service and ownership boundaries

**Decision:** `core` owns lines, directions, stops, and timetable data in its existing schema. The web application reads the public passenger API; staff write operations require the staff profile defined by Q-05. No new service or database is introduced.

**Rationale:** This matches `.ai/steering/tech-stack.md`, the shared-database decision TD-02, and the project's simplicity and ownership rules.

### Schedule-change event dependency

Q-06 requires a `ScheduleChanged` publication when staff change timetables. The event contract is still tracked as U4 in `Documentation/Team-Plan.md`. This plan does not invent its payload; the update-publication integration must conform to the team's agreed event contract before that part is considered complete.
