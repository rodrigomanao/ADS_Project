# Tasks — Ordered Stops Consultation (RF-02)

**Input:** [spec.md](spec.md) and [plan.md](plan.md)  
**Status:** work plan for PL7; no task was executed in PL6  
**Organization:** one user story, US1. The paths below are proposed implementation areas; these directories currently contain only README files.

Format: `- [ ] T### [US1] Action in path — verifiable completion condition`. T001–T003 prepare the feature; T004–T010 implement and validate US1.

## Phase 1 — Decisions and Contract

- [ ] T001 Confirm A-01 and D-01 with the team and record the outcome in `specs/001-consulta-paragens-ordenadas/spec.md` — the assumptions and interaction are accepted or revised before implementation; if A-01 is rejected, pause dependent tasks and revise the specification. [FR-001, FR-002]
- [ ] T002 Define the line-ID consultation, ordered-list format, and responses for a nonexistent line and service unavailability in `specs/001-consulta-paragens-ordenadas/contracts/ordered-stops.md` — frontend and `core` can use the same contract without inferring fields or errors. Depends on T001. [FR-001, FR-002]
- [ ] T003 Identify the source of line and stop data and define position constraints in `specs/001-consulta-paragens-ordenadas/plan.md` — the team can explain how the configured A–B–C order is obtained. Depends on T001. [FR-001]

## Phase 2 — US1: Consult a Line

**Goal:** the passenger selects a line and sees only its stops, in configured order.  
**Independent test:** given two lines with different sequences, selecting each one displays its sequence without sorting by name.

- [ ] T004 [US1] Create the persisted line–stop association with a position and its migration in `Backend/services/core/` — two lines can share a stop while maintaining their own positions. Depends on T003. [FR-001]
- [ ] T005 [US1] Implement the query in `Backend/services/core/` that returns a line's stops in ascending position — A–B–C is returned as A–B–C, including the one-stop case. Depends on T004. [FR-001; scenario 1]
- [ ] T006 [US1] Expose the REST operation defined in T002 in `Backend/services/core/` — the response follows the contract, distinguishes a nonexistent line, and changes no data. Depends on T002 and T005. [FR-001]
- [ ] T007 [US1] Implement line selection and display the response without reordering it in `Frontend/apps/web/` — the selected line determines the displayed sequence. Depends on T001, T002, and T006; blocked if D-01 is not confirmed. [FR-002; scenario 2]

## Phase 3 — Validate US1

- [ ] T008 [US1] Create tests in `Backend/services/core/` for A–B–C, one stop, and positions belonging to two different lines — results match the configured data. Depends on T005. [FR-001; SC-001]
- [ ] T009 [US1] Create contract and integration tests between `Frontend/apps/web/` and `Backend/services/core/` — selecting either of two lines displays only its sequence; a nonexistent line and an unavailable `core` are not shown as valid sequences. Depends on T006 and T007. [FR-001, FR-002; SC-001, SC-002]
- [ ] T010 [US1] Run the acceptance scenarios from `specs/001-consulta-paragens-ordenadas/spec.md` and record evidence in `specs/001-consulta-paragens-ordenadas/review.md` — the team can verify correspondence between configured data, the response, and the display. Depends on T008 and T009. [FR-001, FR-002; SC-001, SC-002]

## Dependencies and Scope

`T001 → {T002, T003} → T004 → T005 → T006 → T007 → T009 → T010`, with `T008` after T005 and before T010. T002 and T003 can proceed in parallel after T001. The first vertical delivery is complete US1, including validation. These tasks are for PL7; PL6 only plans and reviews them.
