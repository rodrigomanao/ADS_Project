# RF-02 — Consult ordered stops of a line

### **NOTE:** This is the requirements.md used before migrating to SpecKit
**Status:** Draft — initial feature specification (PL6, Part 2), pending team review.

## Feature description

A passenger selects a bus line and sees its stops in the order in which the line serves them, so they can understand the route.

## Source and traceability

- Project statement: *Technical Description — MetroIsJustABus*, p. 7: a line defines an ordered sequence of stops.
- Initial requirement: [`RF-02` in `Documentation/Structure.md`](../../../../../Documentation/Structure.md) — each line must present the ordered sequence of its stops. Its initial verification criterion is that the displayed order matches the configured order.

## Boundaries

- **Actor:** Passenger.
- **Input:** Selection of a line.
- **Output:** That line's stops in their configured order.
- **In scope:** Read-only consultation of the stop sequence for a line.
- **Outside this feature:** Editing lines or stops, consulting timetables, and managing disruptions. These may belong to other requirements.
- **Dependency:** Line and ordered-stop information must be available. Its owner and technical interface are to be defined in the feature design.

## Assumptions and decisions

### A-01 — One stop sequence per line

**Type:** Provisional project assumption, proposed by a team member on 27 October 2026; not stated in the project statement and pending team review.

For this first version, each line is assumed to have exactly one configured stop sequence. Different directions and route variants are outside this feature's scope. Under this assumption, `REQ-01` and `AC-01` refer to that single sequence. Revisit this assumption if the team's network data or later requirements include multiple sequences for a line.

## Functional requirements

### REQ-01 — Ordered stops
**Source:** Project statement, Technical Description, p. 7; RF-02.

When a passenger consults a line, the system shall present that line's stops
in their configured sequence.

### REQ-02 — Selecting a line
**Basis:** Proposed team decision supporting RF-01 and RF-02, pending
confirmation; the project statement does not prescribe this interaction.

The passenger shall be able to select a line to consult its stops.

## Acceptance scenarios

### AC-01 — Configured order
**Verifies:** REQ-01.

Given a line configured with stops A, B and C in that order,
when the passenger consults the line,
then the stops are displayed as A, B and C.

### AC-02 — Selected line
**Verifies:** REQ-02 (proposed team decision).

Given two lines with different configured stop sequences,
when the passenger selects one of them,
then the displayed stops belong to the selected line.

