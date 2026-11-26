# Review — Accounts and Access (005)

**Date**: 2026-11-24 | **Method**: `/speckit-analyze` (Claude Code, Claude Opus 5.5) across spec, plan,
research, data model, contracts and tasks, against the constitution and `Structure.md` §4.1.
**Result**: no critical issues and no constitution conflicts; 17 of 18 requirements and success criteria
covered by at least one task before the fixes below. The student approved all fixes.

Only findings verified against the artifacts or the environment are recorded here.

| Id | Severity | Finding | Verification | Fix applied |
|---|---|---|---|---|
| M1 | Medium | Edge case "session expired while a page is open" had no web task | Read spec edge cases and tasks T020/T021 | T020 tests and T021 implements the redirect to sign-in on `401` |
| M2 | Medium | SC-004 (`core` down) cannot be fully verified inside 005 | T023 only verifies inside `core`; `ticketing` has no code yet | T030 keeps scenario 5 "pending 006"; SC-004 not marked met before then |
| M3 | Medium | T005 required Testcontainers while the existing `V1` test uses H2, and Docker availability was unknown | `StopOnLineMigrationTest` uses `jdbc:h2:mem`; `docker --version` returned 28.4.0 on 2026-11-24 | T005 uses Testcontainers locally and in CI and keeps the H2 test |
| L1 | Low | T004 tied the JDBC/JPA choice to T001, which is about Flyway | Read T001, T004 and plan Technical Context | New decision P-11 (`JdbcClient`, no JPA) in plan and research; T004 updated |
| L2 | Low | T024 named `middleware.ts`; Next.js 16 renamed it | Next.js docs page "proxy.js" (read 2026-11-24): the middleware convention is deprecated and renamed to proxy | T024 and the plan structure use `proxy.ts` |
| L3 | Low | T028 changes `.github/workflows/deploy-dev.yml` without naming the CI/CD owner or the workflow rules | `AGENTS.md` rule on `.github/`; `Team-Plan.md` ownership | T028 requires @rodrigomanao's change or review and a green Workflow guard |
| L4 | Low | Plan said "4 endpoints, 4 pages" | Contract has 5 operations on 4 paths; 3 pages (A-04) | Plan Technical Context corrected |
| L5 | Low | "sign in" (spec) vs "login" (contract, classes) | Read spec and contract | Terminology note added to `contracts/access-token.md` |

SC-001 (time to register and sign in) had no task; T030 now records the measured time.

## Second analysis — 2026-11-26

**Method**: `/speckit-analyze` again after the merge of PR #66, plus `git fetch` and the GitHub CLI to
check the other members' work. **Result**: no critical issues and no new inconsistencies between the
artifacts; the findings are blockers for implementation. The student approved all fixes and asked to assume
the other members' answers so that 005 can proceed ("they will adapt their part to this one").

| Id | Severity | Finding | Verification | Fix applied |
|---|---|---|---|---|
| B1 | High | O-01 to O-03 unanswered; T005 and T028 blocked | No comment, PR or commit from the named members since 2026-11-24 (`gh pr list`, `gh issue list`, `git log`) | Assumed answers recorded in `plan.md`; T001–T003 marked done as "recorded, not agreed" |
| B2 | High | Plan box needs every affected owner; only @hramos08 approved PR #66 | `gh pr view 66`: one review, APPROVED by @hramos08 | Spec box ticked in `Team-Plan.md`; Plan box left open; token contract declared version 1, final for implementation; owners listed in `Team-Plan.md` §6 |
| M1 | Medium | T007 makes `core` refuse to start without `CORE_JWT_PRIVATE_KEY`, which the development deploy does not pass yet | `infra/dev/compose.yaml` on `main` has no such variable | T007 and T028 must reach `main` in the same pull request; T028 also creates the secrets and the public-key variable |
| M2 | Medium | 010 (web foundation) not started; the pages depended on it | `Frontend/apps/web/app` on `main` has only `layout.tsx` and `page.tsx` | Under the assumed O-02, 005 adds `lib/session.ts`, `app/api/session/` and `proxy.ts`; 010 absorbs them later |
| L1 | Low | U6 (platform skeleton) not started | `Backend/services/ticketing` and `notification` hold only a README | No change in 005: SC-004 already stays "pending 006" (T030) |
| L2 | Low | Spec status and specs index still said "awaiting review" | Read both files | Status lines updated |
| L3 | Low | The `.ps1` Spec Kit scripts are blocked by the PowerShell execution policy outside Claude Code | Running `check-prerequisites.ps1` through `powershell -Command` failed with "running scripts is disabled" | `Documentation/Como-usar-Spec-Kit.md` explains `-ExecutionPolicy Bypass` and the Claude Code integration |
