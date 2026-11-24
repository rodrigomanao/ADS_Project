# Specifications — MetroIsJustABus

Features live in `.ai/sdd/specs/<number>-<name>/`, the location shown in the PL5 exercise sheet, and keep the GitHub Spec Kit file names. Mapping to the names used in the exercise sheets: `spec.md` = requirements, `plan.md` = design, `tasks.md` = tasks, plus `review.md` (PL6) and `validation.md` (PL7). The status of each feature is the last column of the table below.

| ID | Feature | Source | Status |
|---|---|---|---|
| 001 | [Consult a line's ordered stops](001-consulta-paragens-ordenadas/spec.md) | RF-02, supported by RF-01 | PL6 artifacts on `main`; PL7 work (T003–T005, tests and `validation.md`) is on branch `PL7`, not merged yet |
| 002 | [Milestone 2 CI/CD pipeline baseline](002-ci-cd-pipeline/spec.md) | Milestone 2; PL8; RNF-11–RNF-17 | US1, US2, US4 implemented (verification partial); US3 blocked by Q-07 |
| 005 | [Accounts and access](005-accounts-and-access/spec.md) | RF-15, RNF-11; Q-05, TD-01 | Spec, plan, contracts and tasks (T001–T030) drafted on 2026-11-24; awaiting review by every service owner (token contract); T001–T003 resolve open questions O-01 to O-03 |

Project-wide rules remain in [`Documentation/Structure.md`](../../../Documentation/Structure.md) and the context files under [`.ai/steering/`](../../steering/). Each specification distinguishes the project statement from team assumptions and decisions.
