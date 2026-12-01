# Feature Specification: Consult the Ordered Stops of a Line

**Feature Branch**: `feat/001-ordered-stops`  
**Created**: 2026-10-27  
**Status**: Draft for team review  
**Input**: RF-02; conversation of 27 October 2026 about consultation and line selection; team decision on 29 November 2026 about D-01; team decision on 30 November 2026 superseding A-01 with direction-specific stop sequences.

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
2. **Given** a list of available lines, **when** the passenger chooses a line using its **View stops** action and selects an available direction, **then** they see that direction's sequence. [FR-002; decisions D-01 and revised A-01]
3. **Given** one line has different stop orders in its two directions, **when** the passenger changes the selected direction, **then** the system displays the sequence configured for that direction.

### Edge Cases

- A line with one stop displays that stop once, in its configured position.
- Each published direction has its own ordered stop sequence. Other route variants beyond the published directions are outside this feature.

## Requirements

### Functional Requirements

- **FR-001**: When a line and direction are consulted, the system must show that direction's stops in their configured sequence. [RF-02; project statement, p. 7]
- **FR-002**: The passenger must be able to select a line from a list of available lines, using a **View stops** action, and select one of that line's available directions. [D-01; RF-01 and RF-02 do not prescribe a selection mechanism]

### Main Entities

- **Line**: a network line identifiable by the passenger, with one ordered stop sequence per published direction.
- **Direction**: a published travel direction for a line, associated with its own ordered sequence of stops.
- **Stop**: a network point occupying a position in a direction's sequence.

## Success Criteria

- **SC-001**: In 100% of the approved acceptance scenarios for this feature, the displayed order matches the configured order for the selected line and direction. [FR-001]
- **SC-002**: In 100% of the approved acceptance scenarios involving more than one line, the displayed sequence belongs to the selected line. [FR-002]

## Assumptions and Decisions

- **A-01 — One sequence per direction**: on 2026-11-30, the team superseded its 2026-11-29 decision and approved a distinct ordered stop sequence for each published direction of a line. This is a team decision, not a rule from the project statement. Other route variants are not included.
- **D-01 — Line selection**: the team ratified a list of available lines with a **View stops** action on 2026-11-29, following the user's selection on 2026-11-28. Selecting the action displays that line's ordered stops. This interface decision is not prescribed by the project statement.
- **Dependency**: line, stop, and order data must be available. Data ownership and the technical interface belong in the feature plan.
