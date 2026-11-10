# Preliminary Technical Plan — Ordered Stops Consultation

**Feature:** RF-02 · `001-consulta-paragens-ordenadas`  
**Sources:** [spec.md](spec.md), [Structure.md](../../Documentation/Structure.md), and `.ai/steering/`  
**Status:** proposal for team review in PL6; no implementation

## Technical Context

The passenger selects a line and consults its stop sequence. The web application presents data from the central service, which owns network information. A-01 applies: in this version, each line has one sequence, with no directions or variants. The team still needs to confirm the line-selection interaction (D-01).

| Aspect | Proposal | Source |
|---|---|---|
| Interface | `Frontend/apps/web`, Next.js and TypeScript | `.ai/steering/tech-stack.md` |
| Data and consultation | `Backend/services/core`, Spring Boot | `Documentation/Structure.md`, section 5; `.ai/steering/tech-stack.md` |
| Storage | Tables owned by `core` in the shared PostgreSQL database | `.ai/steering/tech-stack.md`; a technical choice, not a project-statement requirement |
| Communication | Synchronous REST/JSON request from the web application to `core` | `.ai/steering/tech-stack.md` |
| Verification | Ordering, contract, and consultation-journey tests | RF-02 and RNF-08 in `Documentation/Structure.md` |

Ticketing and notification services do not participate in this consultation. Their unavailability must not block RF-02 (RNF-07).

## Data and Responsibilities

- **Line:** stable identifier and passenger-readable designation.
- **Stop:** stable identifier and displayed name.
- **StopOnLine:** association between a line and a stop with a **position** that determines order. The position belongs to the line's sequence, not to the stop globally or to an alphabetical sorting of names.

The `core` service stores and returns this order. The interface displays the list without reordering it. Final fields, persistence constraints, and the data source will be specified before implementation.

## Preliminary Interaction

```mermaid
sequenceDiagram
    actor Passenger
    participant Web as Frontend/apps/web
    participant Core as Backend/services/core
    Passenger->>Web: Selects a line
    Web->>Core: Requests the line's stops
    Core-->>Web: List in configured order
    Web-->>Passenger: Displays the list
```

**Contract:** `core` provides a consultation operation by line identifier and responds with an ordered stop list. The route, exact JSON format, and error codes remain to be defined in the contract before implementation. Obtaining the available line list primarily belongs to RF-01; RF-02 only needs the passenger to be able to select an available line.

**Failures:** a nonexistent line and an unavailable `core` service must produce states distinguishable from a valid sequence. This read operation does not change data and needs no distributed compensation or event. Mandatory authentication is not assumed; the general application decision on public access to network information is still needed.

## Decisions and Open Questions

| ID | Decision or question | Rationale / effect |
|---|---|---|
| A-01 | One sequence per line in this version | Stated by the user; revisit if the data includes variants. |
| D-01 | Propose that the passenger selects a line | Makes RF-02 observable; the team must still confirm the interaction. |
| D-02 | `core` returns an already ordered list | It owns the network data; the interface need not reconstruct the order. |
| D-03 | Synchronous consultation | The response is requested at consultation time; event-based communication is not justified. |
| Q-01 | Source and format of network data | Blocks the concrete persistence design; controlled data can support initial validation. |
| Q-02 | API route, payload, and errors | Blocks `web`–`core` integration; define them before implementation. |

## Verification

In PL7, verify the [spec.md](spec.md) scenarios: A–B–C retains its order, the selected line determines the list, and a one-stop line displays that stop once. A `core` failure must not appear as a valid empty list. PL6 is limited to this preliminary design and the [tasks](tasks.md); it does not implement or execute the feature.
