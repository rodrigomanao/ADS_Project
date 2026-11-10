# Feature Specification: Consult the Ordered Stops of a Line

**Feature Branch**: `001-consulta-paragens-ordenadas` (feature identifier; no Git branch has been created)  
**Created**: 2026-10-27  
**Status**: Draft for team review  
**Input**: RF-02; conversation of 27 October 2026 about consultation, line selection, and the provisional absence of route variants.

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
2. **Given** two lines with different stop sequences, **when** the passenger selects one, **then** they see the selected line's sequence. [FR-002; decision D-01]

### Edge Cases

- A line with one stop displays that stop once, in its configured position.
- Route directions and variants are outside this version under assumption A-01. If the actual data includes them, revisit the assumption before accepting the feature for those data.

## Requirements

### Functional Requirements

- **FR-001**: When a line is consulted, the system must show that line's stops in their configured sequence. [RF-02; project statement, p. 7]
- **FR-002**: The passenger must be able to select the line whose stop sequence they want to consult. [D-01, proposed team interaction decision; RF-01 and RF-02 do not prescribe a selection mechanism]

### Main Entities

- **Line**: a network line identifiable by the passenger, with a sequence of stops.
- **Stop**: a network point occupying a position in a line's sequence.

## Success Criteria

- **SC-001**: In 100% of the approved acceptance scenarios for this feature, the displayed order matches the configured order for the consulted line. [FR-001]
- **SC-002**: In 100% of the approved acceptance scenarios involving more than one line, the displayed sequence belongs to the selected line. [FR-002]

## Assumptions and Proposed Decisions

- **A-01 — One sequence per line**: for this first version, each line is assumed to have one configured stop sequence, with no directions or variants. A team member stated this assumption on 27 October 2026; it is not a rule from the project statement. Revisit it if the data or later requirements include multiple sequences for a line.
- **D-01 — Line selection**: selecting a line is a proposed team interaction to make consultation verifiable. The statement requires consultation but does not define the interface. The team must confirm this decision during specification review.
- **Dependency**: line, stop, and order data must be available. Data ownership and the technical interface belong in the feature plan.
