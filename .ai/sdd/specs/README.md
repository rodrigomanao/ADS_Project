# Specifications — MetroIsJustABus

Features live in `.ai/sdd/specs/<number>-<name>/`, the location shown in the PL5 exercise sheet, and keep the GitHub Spec Kit file names. Mapping to the names used in the exercise sheets: `spec.md` = requirements, `plan.md` = design, `tasks.md` = tasks, plus `review.md` (PL6) and `validation.md` (PL7). The status of each feature is the last column of the table below.

| ID | Feature | Source | Status |
|---|---|---|---|
| 001 | [Consult a line's ordered stops](001-query-sorted-stops/spec.md) | RF-02, supported by RF-01 | Original T001–T012 scope complete; direction-aware v2 contract/spec updated, with implementation and validation extension planned under feature 003 |
| 002 | [Milestone 2 CI/CD pipeline baseline](002-ci-cd-pipeline/spec.md) | Milestone 2; PL8; RNF-11–RNF-17 | US1, US2, US4 implemented (verification partial); US3 blocked by Q-07 |
| 003 | [Network and timetables](003-network-and-timetables/spec.md) | RF-01, RF-03, RF-04, network scope of RF-18; amended Q-08 | Built on branch `feat/003-staff-maintenance` (2026-12-03), including staff decisions D-1 to D-5 (to be confirmed by the team); verify, web tests and Playwright e2e pass (see `validation.md`). Open: T023 `ScheduleChanged` (waits for U4) and T024's comparison with the official documents |
| 004 | [Disruptions](004-disruptions/spec.md) | RF-05 = RF-19, RF-06, RF-07, RF-20 (consultation and event); Q-04, Q-06, TD-06 | Spec, plan, research, data model, contracts, quickstart and 38 tasks drafted and analysed 2026-12-02 (O-01 to O-08 open); implemented (US1 to US3) and validated locally, merged with `main` on the branch; open: team review (T002), handover (T036), development deployment (T037) |
| 006 | [Ticket types and purchase](006-ticket-types-and-purchase/spec.md) | RF-08, RF-09, ticket scope of RF-18; Q-01, TD-03 | Spec, plan, contracts and 27 tasks drafted 2026-12-02 (O-02, O-03 and O-05 open); awaiting team review; next: `/speckit-implement` |
| 008 | [Occupancy](008-occupancy/spec.md) | RF-13, RF-14; TD-04, Q-02 | Spec, contracts (U4 proposal), plan, research, data model and quickstart drafted 2026-12-01; 33 tasks generated (`tasks.md`); implementation 2026-12-01 (T001–T029 built; ticketing 48 tests, web 77 tests; local quickstart in `validation.md`); waits for the visual check of the staff page and labels, the CI run, the development deployment (T031), @Paulo71092's agreement on `TicketValidated` and 007's events (T032) |
| 005 | [Accounts and access](005-accounts-and-access/spec.md) | RF-15, RNF-11; Q-05, TD-01 | Spec, plan, contracts and tasks merged (PR #66, 2026-11-24); O-01 to O-03 answered by assumption on 2026-11-26 (T001–T003); ready for `/speckit-implement` from T004 |

Project-wide rules remain in [`Documentation/Structure.md`](../../../Documentation/Structure.md) and the context files under [`.ai/steering/`](../../steering/). Each specification distinguishes the project statement from team assumptions and decisions.
