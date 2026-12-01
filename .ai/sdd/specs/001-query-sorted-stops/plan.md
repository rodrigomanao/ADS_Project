# Preliminary Technical Plan — Ordered Stops Consultation

**Feature:** RF-02 · `001-query-sorted-stops`  
**Sources:** [spec.md](spec.md), [Structure.md](../../../../Documentation/Structure.md), and `.ai/steering/`  
**Status:** Original single-sequence scope implemented; direction-specific extension approved and pending design and implementation in feature 003

## Technical Context

The passenger chooses a line from the available-line list using its **View stops** action, selects a published direction, then sees that direction's stops in configured order. The team ratified D-01 on 2026-11-29 and superseded A-01 on 2026-11-30, approving one sequence per published direction. These are team decisions, not requirements from the project statement. The original implementation below covers only one sequence per line; feature 003 must define the compatible extension.

| Aspect | Proposal | Source |
|---|---|---|
| Interface | `Frontend/apps/web`, Next.js and TypeScript | `.ai/steering/tech-stack.md` |
| Data and consultation | `Backend/services/core`, Spring Boot | `Documentation/Structure.md`, section 5; `.ai/steering/tech-stack.md` |
| Storage | Tables owned by `core` in the shared PostgreSQL database | `.ai/steering/tech-stack.md`; a technical choice, not a project-statement requirement |
| Communication | Synchronous REST/JSON request from the web application to `core` | `.ai/steering/tech-stack.md` |
| Access | Public, no bearer token required | Feature 005, FR-006 and `contracts/access-token.md` |
| Verification | Ordering, contract, and consultation-journey tests | RF-02 and RNF-08 in `Documentation/Structure.md` |

Ticketing and notification services do not participate in this consultation. Their unavailability must not block RF-02 (RNF-07).

## Data and Responsibilities

- **Line:** stable identifier and passenger-readable designation.
- **Stop:** stable identifier and displayed name.
- **Direction:** a published travel direction for a line, with passenger-readable origin and destination labels.
- **StopOnLine:** association between a line, direction, and stop with a **position** that determines order. The position belongs to the line-direction sequence, not to the stop globally or to an alphabetical sorting of names.

The `core` service stores and returns this order. The interface displays the list without reordering it. The current schema and implementation do not yet include a direction identifier; feature 003 must design a forward-only migration and compatible direction-aware API before the revised scope is considered implemented.

### PL7 T003 — Data source and position constraints

- **Operational source/owner:** the project statement says operations staff maintain network information (RF-18 in `Documentation/Structure.md`); this plan assigns network data ownership to `core`. At the time this initial plan was written, Q-08 selected fictitious demonstration data. That source decision was superseded on 2026-11-30 by the official Metro Mondego data decision recorded in `Documentation/Structure.md` §4.2.
- **Sequence entry:** each association between a line and a stop carries its own integer ordinal `position`; order is ascending by that value. Position is attached to the line-stop association, not to the stop globally.
- **Deterministic-order constraint:** repeated positions within the same line would leave the configured order ambiguous. For this RF-02 implementation, use uniqueness of `(line_id, position)` as the minimal invariant derived from RF-02's ordered-sequence requirement. This is a provisional implementation decision, not a constraint stated by the official statement. No rule requires positions to start at 0 or 1, or to be contiguous.
- **Identity:** T004 persists stable line and stop identifiers with the association. The query projection carries `stopId`, `stopName`, and `position`; the line ID is the query input. Do not add uniqueness on `(line_id, stop_id)`: the statement does not say a line can never visit the same stop more than once.

**T004 implementation:** `Backend/services/core/src/main/resources/db/migration/V1__create_network_line_stop_sequence.sql` creates minimal `network_line`, `network_stop`, and `stop_on_line` tables. The association uses `line_id`, `stop_id`, and integer `position`, foreign keys to the line and stop records, and a primary key on `(line_id, position)`. The migration permits one stop to be associated with multiple lines and does not prevent a line from visiting the same stop at different positions. V3 adds two fictitious demonstration lines and their sequences as allowed by Q-08. The schema and seed were exercised against isolated H2 test databases; production PostgreSQL execution remains for environment validation.

## Interaction

```mermaid
sequenceDiagram
    actor Passenger
    participant Web as Frontend/apps/web
    participant Core as Backend/services/core
    Passenger->>Web: Opens available-line list (RF-01)
    Passenger->>Web: Selects "View stops" and a direction
    Web->>Core: GET /api/v2/lines/{lineId}/stops?directionId=...
    Core-->>Web: Ordered stops or structured error
    Web-->>Passenger: Displays the list
```

**Contract:** [`contracts/ordered-stops.md`](contracts/ordered-stops.md) now defines the target v2 direction-aware line list and stop-order operations, including their success responses and errors. The existing v1 implementation does not yet fulfill this target; feature 003 owns its design and implementation.

The web page presents the available lines as a list. Each item has a **View stops** action; the passenger then selects an available direction and sees its stops in the order returned by `core`. The team ratified the line-selection interaction as D-01 on 2026-11-29.

**Failures:** an unknown line ID returns `404 LINE_NOT_FOUND`; a temporary inability to serve returns `503 SERVICE_UNAVAILABLE`. The frontend treats transport failures or gateway `5xx` responses as unavailable, never as an empty successful list. A known line with no configured stops is distinct from a missing line and returns `200` with an empty `stops` array. The operation is public under feature 005, FR-006. It does not change data and needs no distributed compensation or event.

## Decisions and Open Questions

| ID | Decision or question | Rationale / effect |
|---|---|---|
| A-01 | One ordered sequence per published direction | Approved by the team on 2026-11-30, superseding the 2026-11-29 one-sequence-per-line decision. This is not prescribed by the project statement. |
| D-01 | Show available lines in a list; each line has a **View stops** action that displays its ordered stops | Selected by the user on 2026-11-28 and ratified by the team on 2026-11-29. This is not prescribed by the project statement. |
| D-02 | `core` returns an already ordered list | It owns the network data; the interface need not reconstruct the order. |
| D-03 | Synchronous consultation | The response is requested at consultation time; event-based communication is not justified. |
| D-04 | Position is an integer ordinal unique within a line; start value and gaps remain unspecified | Minimal invariant to keep each line's configured sequence unambiguous; provisional implementation decision derived from RF-02, not an official statement rule. |
| Q-01 | Exact direction IDs, stop sequences, and official timetable entries | Q-08 selects official Metro Mondego sources; feature 003 must verify their current contents and define the direction identifiers and data representation. |
| Q-02 | API route, payload, and errors | Resolved in [`contracts/ordered-stops.md`](contracts/ordered-stops.md); T006 implements the contract. |

## Verification

The original [spec.md](spec.md) scenarios were verified: A–B–C retains its order, the **View stops** action displays the chosen line's sequence, and a one-stop line displays that stop once. A missing line, an existing line with no configured stops, and a `core` failure remain distinguishable. This evidence does not verify the direction-specific extension approved on 2026-11-30; see `validation.md`.
