# Specification Review — Ordered Stops Consultation

**Status:** At the initial PL6 review, team approval of A-01 and D-01 was pending and the feature had not been implemented or tested. Later status updates are recorded in the dated addenda below.

## Initial Draft Versus Current Specification

The [earlier draft](drafts/pre-migration-requirements.md), originally created under `.ai/sdd/`, was archived as review evidence. The [current specification](spec.md) follows the Spec Kit structure, with a user story, `FR` requirements, acceptance scenarios, and success criteria. Both documents are now in English. Team decisions are identified separately from project-statement requirements.

| Finding | Identified by | Decision | Rationale |
|---|---|---|---|
| The draft's `REQ-01` said the passenger consulted a **stop**, although RF-02 concerns consulting a **line** and the order of its stops. | AI, with human review | Accept and correct | `FR-001` and scenario 1 now start with consulting a line, consistent with RF-02 and the project statement. |
| The statement does not define how to handle directions or variants of one line. | Human | Accept provisional assumption A-01 | The user said to assume one sequence per line for this version; this is not attributed to the statement and must be revisited if the data contradicts it. |
| Selecting a line is a reasonable interaction, but the statement does not prescribe the mechanism. | AI, with human review | Keep as D-01, pending team confirmation | `FR-002` is traced to a proposed decision, while RF-01 and RF-02 support the need for consultation. |
| The initial plan did not distinguish a `core` failure from a valid stop sequence. | AI, with human review | Accept and add an error state to the plan and validation | A communication failure must not appear as a valid consultation; the exact contract remains to be defined in T002. |
| Creating ticketing or notification dependencies immediately for RF-02 would add components with no role in this journey. | AI, with human review | Reject that dependency for this feature | Consultation uses only the web application and the service responsible for network data; RNF-07 supports independence from other services. |

## Traceability Matrix

| Project source or documented assumption | Requirement | Design element | Task | Acceptance criterion |
|---|---|---|---|---|
| Project statement, Technical Description, p. 7; RF-02 in `Documentation/Structure.md` | FR-001 | `plan.md`: stop position within a line, ordered query in `core`, list presented by the web application | T003–T006, T008–T010 | Scenario 1; SC-001: displayed order matches configured order. |
| Proposed decision D-01, supported by RF-01 and RF-02 | FR-002 | `plan.md`: line selection in the web application and a query to `core` by identifier | T001–T002, T007, T009–T010 | Scenario 2; SC-002: sequence belongs to the selected line. |
| Assumption A-01, stated by the user | Limits FR-001 and FR-002 | `plan.md`: one sequence per line in this version | T001, T003–T005, T008 | Scenarios use one sequence per line; revisit if the data contains variants. |

## Testability Challenge for FR-001

The following scenarios were derived from FR-001 without adding business rules:

1. A line configured with A, B, and C displays A, B, and C in the same order.
2. A line configured with one stop displays that stop.
3. When two lines have different sequences, the sequence displayed for each line matches its configuration.

The expected result comes from each line's configuration. If lines have variants, A-01 no longer holds and the team must revise the specification before acceptance. None of these scenarios was executed in PL6.

## Cross-Artifact Consistency

- **Coverage:** FR-001 and FR-002 have design elements, implementation tasks, and validation tasks. Both success criteria correspond to acceptance scenarios.
- **Dependencies:** T001 addresses D-01 and A-01. T002 defines the contract before integration; T003 resolves the data source before persistence work.
- **Limits at initial PL6 review:** `Backend/` and `Frontend/` contained no application code. The paths in `tasks.md` were proposed implementation areas for PL7.
- **Pending matters at initial PL6 review:** team approval of A-01 and D-01; data source; exact API contract. They were documented in `plan.md` and the tasks without attribution to the project statement.

## Brief Record of AI Use

The normalized PL6 prompts, their effects, and human interventions are in the [project prompt log](../../../../Documentation/Registo-de-Prompts.md). They are identified as retrospective reconstructions, not a verbatim transcript.

- **Tool:** Codex assistant with the local GitHub Spec Kit 1.0.12 structure.
- **Representative instruction:** use RF-02 and the one-sequence-per-line assumption to produce the PL6 specification, preliminary plan, tasks, and review without implementation.
- **Input:** project statement, PL6 exercise sheet, `.ai/steering/` files, `Documentation/Structure.md`, earlier draft, and the user's provisional no-variants assumption.
- **Output:** `spec.md`, `plan.md`, `tasks.md`, and this `review.md`; a quality checklist is only a Spec Kit aid.
- **Corrections and human decisions:** the consultation object was corrected from stop to line; A-01 came from the user; D-01 remains a team proposal. Final team review and approval are pending.

## 2026-11-28 Addendum

The user selected a list of available lines with a **View stops** action for D-01. The specification, plan, tasks, and validation notes now describe this interaction. Team ratification of D-01 and confirmation of A-01 remain pending; this update does not claim either decision is an official project requirement.

## 2026-11-29 Addendum

The user, acting on behalf of the team, ratified A-01 (one sequence per line, without directions or variants) and D-01 (a line list with a **View stops** action). T001 is complete. The public ordered-stops contract is documented in `contracts/ordered-stops.md`, including the distinction between an unknown line and an existing line with an empty stop list; T002 is complete. These remain team decisions, not requirements from the project statement.
