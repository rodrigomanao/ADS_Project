# Preliminary Technical Plan — Ordered Stops Consultation

**Feature:** RF-02 · `001-query-sorted-stops`  
**Sources:** [spec.md](spec.md), [Structure.md](../../../../Documentation/Structure.md), and `.ai/steering/`  
**Status:** Implementation and acceptance evidence complete; reviewer sign-off remains pending

## Technical Context

The passenger chooses a line from the available-line list using its **View stops** action, then sees the line's stops in configured order. The team ratified this D-01 interaction and the A-01 scope (one sequence per line, without directions or variants) on 2026-11-29. These are team decisions, not requirements from the project statement. RF-01 supplies available lines; this feature consults the chosen line's sequence.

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
- **StopOnLine:** association between a line and a stop with a **position** that determines order. The position belongs to the line's sequence, not to the stop globally or to an alphabetical sorting of names.

The `core` service stores and returns this order. The interface displays the list without reordering it. T003–T005 implement the association and ordering query; T006 exposes the public line list and ordered-stop API, and T007 implements the passenger interface.

### PL7 T003 — Data source and position constraints

- **Operational source/owner:** the project statement says operations staff maintain network information (RF-18 in `Documentation/Structure.md`); this plan assigns network data ownership to `core`. Q-08 in `Documentation/Structure.md` resolves the initial dataset as a small fictitious demonstration network delivered as seed data; V3 installs two sample lines and their stop sequences, with no official-data import in scope.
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
    Passenger->>Web: Selects "View stops" for a line
    Web->>Core: GET /api/v1/lines/{lineId}/stops
    Core-->>Web: Ordered stops or structured error
    Web-->>Passenger: Displays the list
```

**Contract:** [`contracts/ordered-stops.md`](contracts/ordered-stops.md) defines the public `GET /api/v1/lines/{lineId}/stops` operation, its ordered success response, and its not-found and unavailable-service errors. The same contract documents the supporting public `GET /api/v1/lines` list used by the line selector. Each list item has a **View stops** action that requests only the selected line's sequence.

The web page presents the available lines as a list. Each item has a **View stops** action; activating it displays the selected line's stops in the order returned by `core`. The team ratified this interaction as D-01 on 2026-11-29.

**Failures:** an unknown line ID returns `404 LINE_NOT_FOUND`; a temporary inability to serve returns `503 SERVICE_UNAVAILABLE`. The frontend treats transport failures or gateway `5xx` responses as unavailable, never as an empty successful list. A known line with no configured stops is distinct from a missing line and returns `200` with an empty `stops` array. The operation is public under feature 005, FR-006. It does not change data and needs no distributed compensation or event.

## Decisions and Open Questions

| ID | Decision or question | Rationale / effect |
|---|---|---|
| A-01 | One sequence per line in this version, without directions or variants | Ratified by the team on 2026-11-29, based on the bounded RF-02 scope; revisit if the demonstration data requires directions or variants. This is not prescribed by the project statement. |
| D-01 | Show available lines in a list; each line has a **View stops** action that displays its ordered stops | Selected by the user on 2026-11-28 and ratified by the team on 2026-11-29. This is not prescribed by the project statement. |
| D-02 | `core` returns an already ordered list | It owns the network data; the interface need not reconstruct the order. |
| D-03 | Synchronous consultation | The response is requested at consultation time; event-based communication is not justified. |
| D-04 | Position is an integer ordinal unique within a line; start value and gaps remain unspecified | Minimal invariant to keep each line's configured sequence unambiguous; provisional implementation decision derived from RF-02, not an official statement rule. |
| Q-01 | Exact line/stop values and sequence for the fictitious demonstration dataset | Q-08 resolves the source and format to team-created seed data; the records still need to be prepared and checked against the ratified one-sequence-per-line scope. |
| Q-02 | API route, payload, and errors | Resolved in [`contracts/ordered-stops.md`](contracts/ordered-stops.md); T006 implements the contract. |

## Verification

The [spec.md](spec.md) scenarios were verified: A–B–C retains its order, the **View stops** action displays the chosen line's sequence, and a one-stop line displays that stop once. A missing line, an existing line with no configured stops, and a `core` failure remain distinguishable. Execution evidence is in `validation.md`; human review of the checklist and specification approval remain pending.
