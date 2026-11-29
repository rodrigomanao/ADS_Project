# Feature Specification: Consult the Ordered Stops of a Line

**Feature Branch**: `feat/001-ordered-stops`  
**Created**: 2026-10-27  
**Status**: Draft for team review  
**Input**: RF-02; conversation of 27 October 2026 about consultation, line selection, and the provisional absence of route variants; team ratification of A-01 and D-01 on 29 November 2026.

## Scope and Source

- **Goal**: allow a passenger to see a line's stops in route order.
- **Source in the project statement**: *Technical Description — MetroIsJustABus*, p. 7: a line defines an ordered sequence of stops; passengers can consult lines and stops.
- **Initial traceability**: [RF-02](../../../../Documentation/Structure.md) requires an ordered sequence matching the configured order. [RF-01](../../../../Documentation/Structure.md) supports consultation of lines and stops.
- **Out of scope**: editing lines or stops, consulting timetables, and managing disruptions.

## User Scenarios & Testing

### User Story 1 — Consult a line's stops (P1)

As a passenger, I want to select a line and see its stops in route order so that I can understand where it goes.

**Priority rationale**: this is the smallest journey that demonstrates RF-02 independently of timetables and disruptions.

**Independent test**: configure a line with a known stop sequence, consult it, and compare the displayed order with the configured order.

**Acceptance scenarios**:

1. **Given** a line configured with stops A, B, and C in that order, **when** the passenger consults that line, **then** they see A, B, and C in the same order. [FR-001; RF-02]
2. **Given** a list of available lines, **when** the passenger chooses a line using its **View stops** action, **then** they see that line's sequence. [FR-002; decision D-01]

### Edge Cases

- A line with one stop displays that stop once, in its configured position.
- Route directions and variants are outside this version under the team-approved scope decision A-01. If the demonstration data requires them, revisit the decision before accepting the feature.

## Requirements

### Functional Requirements

- **FR-001**: When a line is consulted, the system must show that line's stops in their configured sequence. [RF-02; project statement, p. 7]
- **FR-002**: The passenger must be able to select the line whose stop sequence they want to consult from a list of available lines, using a **View stops** action. [D-01; RF-01 and RF-02 do not prescribe a selection mechanism]

### Main Entities

- **Line**: a network line identifiable by the passenger, with a sequence of stops.
- **Stop**: a network point occupying a position in a line's sequence.

## Success Criteria

- **SC-001**: In 100% of the approved acceptance scenarios for this feature, the displayed order matches the configured order for the consulted line. [FR-001]
- **SC-002**: In 100% of the approved acceptance scenarios involving more than one line, the displayed sequence belongs to the selected line. [FR-002]

## Assumptions and Decisions

- **A-01 — One sequence per line**: the team accepted one configured stop sequence per line, without directions or variants, for this version on 2026-11-29. This is a scoped team decision, not a rule from the project statement. Revisit it if the demonstration data or later requirements need multiple sequences for a line.
- **D-01 — Line selection**: the team ratified a list of available lines with a **View stops** action on 2026-11-29, following the user's selection on 2026-11-28. Selecting the action displays that line's ordered stops. This interface decision is not prescribed by the project statement.
- **Dependency**: line, stop, and order data must be available. Data ownership and the technical interface belong in the feature plan.
