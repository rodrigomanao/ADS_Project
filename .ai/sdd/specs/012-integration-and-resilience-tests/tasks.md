---
description: "Tasks for the integration and resilience tests"
---

# Tasks: Integration and Resilience Tests

**Input**: [spec.md](spec.md), [plan.md](plan.md)

A task is done only when its completion condition was actually checked (`AGENTS.md`).

## Format

`[ID] [Story] Description — done when … [requirements]`

- [X] T001 [US1] Write `Frontend/apps/web/e2e/passenger.spec.ts`: consultation, registration, errors, purchase and
  validation, subscription, and a notification from a staff disruption.
  - **Done when:** it passes on `make up` with the local staff account.
  - **Requirements:** FR-001, FR-002; SC-001.
  - **Checked 2026-12-08:** 6 passed (see `validation.md`).
- [X] T002 [US2, US3] Write `tests/resilience/resilience.sh` (R1 to R7).
  - **Done when:** ShellCheck is clean and it passes on `make up`.
  - **Requirements:** FR-003 to FR-007; SC-002, SC-003.
  - **Checked 2026-12-08:** 7 passed.
- [X] T003 Check that the tests clean up after themselves.
  - **Done when:** the disruptions they create are closed, and the stack is running at the end.
  - **Requirements:** FR-007.
  - **Checked 2026-12-08:** in the database, `closed_at` was set on the E2E and R3 disruptions; every container was
    healthy at the end.
- [X] T004 Record the local results.
  - **Done when:** `validation.md` has the date, target, commit and the output.
  - **Requirements:** FR-008.
- [x] T005 Run `passenger.spec.ts` against development after the merge, and record the run and SHA in
  `validation.md`. Use `E2E_BASE_URL=https://10.17.0.203`, `E2E_IGNORE_HTTPS_ERRORS=1`, and the development staff
  account in `E2E_STAFF_*` (never written to a file in the repository).
  - **Requirements:** SC-004.
  - **Done 2026-12-08** (`cfeaf2c`). At 22:46 UTC, without a staff account: 5 passed, 1 skipped. At 23:19 UTC, with
    the development staff account: 6 passed. See `validation.md`.
- [x] T006 Run `resilience.sh` on the development VM over SSH and record the result. On the VM, set:
  - `PROJECT=metro-dev`;
  - `BASE=https://localhost`;
  - `SEED` to a file with the development staff account, made only for the run;
  - `MQ_PASSWORD_FILE` to the RabbitMQ password.

  `jq` must be installed on the VM.
  - **Who:** a student with SSH.
  - **Requirements:** SC-004.
  - **Done 2026-12-08, about 23:35 UTC** (`cfeaf2c`) by @rodrigomanao over SSH: 7 passed, 0 failed. See
    `validation.md`.
- [ ] T007 Review by @hramos08 (012 coordinator) and by the owners of the features the tests touch (004, 006, 007,
  009). Then tick 012 in `Documentation/Team-Plan.md` as the evidence allows.
