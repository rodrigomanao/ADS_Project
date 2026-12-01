# Tasks — Ordered Stops Consultation (RF-02)

**Input:** [spec.md](spec.md) and [plan.md](plan.md)  
**Status:** T001–T012 complete for the original one-sequence-per-line scope; the direction-specific extension approved on 2026-11-30 is not yet implemented and will be planned under feature 003.
**Organization:** one user story, US1. The paths below are implementation areas. `Backend/services/core/` contains the Flyway migrations, ordered query, public API, and focused RF-02 tests. `Frontend/apps/web/` contains the line selector and ordered-stops view.

Format: `- [ ] T### [US1] Action in path — verifiable completion condition`. T001–T003 prepare the feature; T004–T010 implement and validate US1.

## Phase 1 — Decisions and Contract

- [x] T001 Review A-01 and ratify D-01 with the team; record the outcome in `.ai/sdd/specs/001-query-sorted-stops/spec.md` — on 2026-11-29 the user, acting on behalf of the team, accepted one sequence per line and ratified the line list with a **View stops** action. On 2026-11-30, the team superseded A-01 with one ordered sequence per published direction. [FR-001, FR-002]
- [x] T002 Define the line-ID consultation, ordered-list format, and errors in `.ai/sdd/specs/001-query-sorted-stops/contracts/ordered-stops.md` — the contract specifies public access, `200` ordered results, `404 LINE_NOT_FOUND`, `503 SERVICE_UNAVAILABLE`, transport-failure behavior, and the distinction between an unknown line and a known line with no stops. [FR-001, FR-002]
- [x] T003 Identify the operational source of line and stop data and define position constraints in `.ai/sdd/specs/001-query-sorted-stops/plan.md` — operator-maintained network data belongs to `core`; Q-08 selects fictitious demonstration seed data; position is an integer ordinal unique within a line for this provisional implementation. [FR-001]

## Phase 2 — US1: Consult a Line

**Goal:** the passenger selects a line and sees only its stops, in configured order.  
**Independent test:** given two lines with different sequences, selecting each one displays its sequence without sorting by name.

- [x] T004 [US1] Create the persisted line–stop association with a position and its migration in `Backend/services/core/` — two lines can share a stop while maintaining their own positions. Depends on T003. [FR-001]
- [x] T005 [US1] Implement the query in `Backend/services/core/` that returns a line's stops in ascending position — A–B–C is returned as A–B–C, including the one-stop case. Depends on T004. [FR-001; scenario 1]
- [x] T006 [US1] Expose public `GET /api/v1/lines/{lineId}/stops` and the supporting line list in `Backend/services/core/` — permit both GET routes in `SecurityConfig`, check line existence separately from the stop query, and map `LINE_NOT_FOUND`/`SERVICE_UNAVAILABLE` to the contract's structured errors. Verified by MVC contract tests. Depends on T002 and T005. [FR-001; feature 005 FR-006]
- [x] T007 [US1] Present available lines as a list with a **View stops** action and display the selected line's response without reordering it in `Frontend/apps/web/` — verified that each action requests and displays only its chosen line's sequence, with explicit missing-line and unavailable states. Depends on T001, T002, and T006. [FR-002; scenario 2]

## Phase 3 — Validate US1

- [x] T008 [US1] Complete coverage in `Backend/services/core/` for A–B–C, a one-stop line, and positions belonging to two different lines — query and migration tests prove results match configured data. Depends on T005. [FR-001; SC-001]
- [x] T009 [US1] Create contract and integration tests between `Frontend/apps/web/` and `Backend/services/core/` — API MVC and full-context H2 tests verify the backend contract; web tests verify the matching client contract, line selection, ordering, and distinct missing, empty, and unavailable states. Depends on T006 and T007. [FR-001, FR-002; SC-001, SC-002]
- [x] T010 [US1] Run the acceptance scenarios from `.ai/sdd/specs/001-query-sorted-stops/spec.md` and record evidence in `.ai/sdd/specs/001-query-sorted-stops/review.md` — evidence covers the configured data, response, and passenger display; PostgreSQL-backed verification remains environment-limited because Docker is unavailable. Depends on T008 and T009. [FR-001, FR-002; SC-001, SC-002]
- [x] T011 [US1] Connect the ordered-lines consultation to the refreshed homepage in `Frontend/apps/web/app/page.tsx` — the server-rendered page retrieves the public line list from `core` and displays each line's **View stops** action beneath the main hero; web tests verify successful data and unavailable-service states. Depends on T006 and T007. [FR-001, FR-002]
- [x] T012 [US1] Bound public network reads to five seconds in `Frontend/apps/web/lib/core-api.ts` — one abort signal covers the request and response-body read, and a timeout in either phase maps to `unavailable`; regression tests cover a stalled fetch and a stalled response body. Depends on T011. [FR-001; RNF-04]

## Dependencies and Scope

`T001 → T002`; `T003 → T004 → T005`; `{T002, T005} → T006`; `{T001, T002, T006} → T007 → T009 → T010`; `T006, T007 → T011 → T012`, with `T005 → T008 → T010`. T001–T012 are complete for the original scope. Direction-specific persistence, API, and passenger display remain follow-up work to be specified in feature 003; the existing acceptance evidence does not cover that extension.

## Parallel Opportunities

- T008 was completed independently after T005, within the ratified one-sequence-per-line scope.
- T006 depends on T002 and T005; T007 depends on T001, T002, and T006. T009 and T010 remain sequential after those implementation and validation tasks.
