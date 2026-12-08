---
description: "Tasks for the web foundation"
---

# Tasks: Web Foundation

**Input**: Design documents in `.ai/sdd/specs/010-web-foundation/`

**Prerequisites**: `spec.md`, `plan.md`

**Note**: 010 was written after most of its code (spec, Context). Tasks T001 to T009 record the parts that were
built with other features and how each was checked; T010 onwards are the work of 2026-12-04. A task is done only
when its completion condition was actually checked (`AGENTS.md`).

## Format: `[ID] [P?] [Story] Description — done when … [requirements]`

- **[Story]**: US1 layout, US2 guard, US3 failures, US4 motion

---

## Phase 1: Already built with other features (recorded)

- [X] T001 [US1] Shared layout in `app/layout.tsx` (skip link, backdrop, header, main, footer) — done when every route renders inside it; checked on the local stack during 003, 004, 006 and 008. [FR-001, FR-002]
- [X] T002 [US1] Header with the signed-in state (`app/ui/SiteHeader.tsx`, `signedInUser()` in `lib/session.ts`) — done when `tests/signed-in.test.tsx` passes. [FR-003] — Built in PR #98.
- [X] T003 [US2] Route guard `proxy.ts` and session code `lib/session.ts`, `app/api/session/` — done when `tests/proxy.test.ts` passes (8 cases). [FR-004 to FR-006] — Built by 005 (T024, T025); owned by 010 from 2026-12-04 (D-2).
- [X] T004 [US3] Clients with time limits and shape checks: `lib/core-api.ts`, `lib/disruptions-api.ts`, `lib/tickets-api.ts`, `lib/ticketing-api.ts` — done when their tests pass (`tests/core-api.test.ts`, `tests/disruptions-api.test.ts`, `tests/tickets-api.test.ts`, `tests/ticketing-api.test.ts`). [FR-007; D-1]
- [X] T005 [US3] Pages show "temporarily unavailable" where a service's data would be — done when the feature tests of the pages pass (staff and passenger pages of 003, 004, 006, 008). [FR-007; RNF-03]
- [X] T006 [US1] Visual language: tokens, cards, buttons and forms in `app/globals.css`; `PageIntro`, `GlassNav`, `TextInput`, `PasswordInput`, icons — done when the pages of SC-001 use them. [FR-001] — Built with the passenger pages and PR #98.
- [X] T007 [US4] Shared choice and date components with reduced-motion paths: `Segmented`, `ChoiceList`, `useBloom`, `DatePicker`, `TimeField` — done when `tests/date-picker.test.tsx` and the pages' tests pass with motion off. [FR-011] — Built in PRs #98 and #99 and on this branch.
- [X] T008 [US4] `SavedCard` (drawn tick after a save), used by the staff maintenance pages — done when the 003 save test passes. [FR-011] — Built on this branch (2026-12-04).
- [X] T009 [US4] Disabled buttons: the not-allowed cursor, the busy cursor only with `aria-busy` — done when checked in the browser on the local stack. [FR-012] — 2026-12-04.

## Phase 2: Common states (2026-12-04)

- [X] T010 [P] [US3] Write `tests/common-states.test.tsx` for the not-found page, the error page (reference shown, message not shown, "Try again" calls `reset`) and the loading state — done when it passes against T011 to T013. [FR-008 to FR-010] — Written together with the pages, not run failing first.
- [X] T011 [US3] `app/not-found.tsx` with `app/ui/LostLine.tsx` — done when T010 passes and an unknown address answers 404 on the local stack. [FR-008; SC-004]
- [X] T012 [US3] `app/error.tsx` — done when T010 passes. [FR-009]
- [X] T013 [US3] `app/loading.tsx`, shown after 400 ms — done when T010 passes. [FR-010]

## Phase 3: Records and open items

- [X] T014 Write `spec.md`, `plan.md`, `tasks.md`, `validation.md`; record D-1 to D-3 — done when they match the code.
- [X] T015 Tick 010 Spec, Plan and Built in `Documentation/Team-Plan.md` and add 010 to `.ai/sdd/specs/README.md`.
- [ ] T016 Check SC-001 and SC-003 on the development deployment after the merge (every route in the layout; `core` stopped gives "temporarily unavailable"), with the Deploy run and SHA in `validation.md`. **Partly 2026-12-08** (by the agent; see `validation.md`): SC-001 passed; SC-003 (`core` stopped) not run.
- [X] T017 O-01 → D-4: smoke test `e2e/smoke.spec.ts` and its step in `deploy.yml` — done when it passes against `make up` through the gateway in the same Docker image, fails with `ticketing` stopped, and `check-workflows.sh` passes. [FR-013] — Done 2026-12-04 (4 passed; with `ticketing` stopped 1 failed, 3 passed).
- [X] T019 First run of the smoke test on the development VM after the merge (SC-005), with the Deploy run in `validation.md`. — Done 2026-12-07: Deploy run 47818821353, commit `a5ef7ce`, 4 passed.
- [X] T018 O-02: server actions behind the gateway — done when a staff page's server action answers through the gateway on `make up`. — Already fixed by `98f4292` (2026-12-02); checked 2026-12-04 (200 on ports 8000 and 3000).
