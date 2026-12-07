# Tasks — Milestone 2 CI/CD Pipeline Baseline

**Input**: [spec.md](spec.md) and [plan.md](plan.md)  
**Status**: `[x]` = done **and** its completion condition was checked; `[~]` = done but the completion condition was not checked yet (reason given); `[ ]` = not done.  
Format: `- [ ] T### [US#] Action in path — completion condition`.

## Phase 1 — US4: Protect `main` and the pipeline (PL8)

- [x] T001 [US4] Create `.github/workflows/ci.yml` with `pull_request`/`push` triggers only, read-only token, SHA-pinned actions — YAML parses; workflow guard accepts it. [FR-001, FR-010]
- [x] T002 [US4] Create `.github/scripts/check-workflows.sh` — rejects a deliberately unsafe workflow (4/4 violations reported). [FR-010]
- [x] T003 [US4] Create `.github/CODEOWNERS` with at least two owners per path, including workflows and itself — checked by reading. `@hramos08` added as third owner of the pipeline paths on 2026-11-10. [FR-009]
- [x] T004 [US4] Create `.github/rulesets/main-protection.json` — valid JSON. [FR-009]
- [x] T005 [US4] (checked 2026-11-30: ruleset `main-protection` active since 2026-11-10, no bypass actors; Actions workflow permissions read-only, Actions cannot approve pull requests; all members have write access) Import the ruleset and set Actions permissions on GitHub (`Pipeline.md` §5) — ruleset active on `main`. Needs the first green `CI gate`. [FR-009]
- [x] T006 [US4] (2026-11-30: T1, T2, T4, T6 to T10 as expected; T3 and T5 not applicable, because every member owns every path in `CODEOWNERS` and that shared ownership was kept; results in `Pipeline.md` §6) Run permission tests T1–T10 and record results in `Pipeline.md` §6 — all give the expected result. Depends on T005. [SC-004]

## Phase 2 — US1: Verify every change

- [x] T007 [US1] Create `web` in `Frontend/apps/web` (one page, Vitest test, ESLint) — `npm ci --ignore-scripts`, lint, typecheck, test and build pass; lint fails on a deliberate violation. [FR-002, FR-003]
- [x] T008 [US1] Create `core` in `Backend/services/core` (`/health`, `@WebMvcTest`, Checkstyle in `validate`) — `./mvnw verify` passes. **Checked** on the student's Mac with `scripts/verify-local.sh` (2026-11-10 15:47, package `metro.core`): 0 Checkstyle violations, `metro.core.HealthControllerTest` 1 test passed, BUILD SUCCESS. [FR-002, FR-003]
- [x] T009 [US1] Confirm the first CI run on GitHub is green for all jobs — `CI gate` succeeds on `main`. **Checked** (screenshot from the student, 2026-11-10 ~16:09): run #8 "feat: add initial setup for Metro web application" succeeded; all jobs green: Workflow guard, Secret scan, Backend (core, ticketing, notification), Frontend (web), Image (4), Publish (4), CI gate. The run shows 1 warning and 1 notice in Annotations (not yet read). [SC-001]

## Phase 3 — US2: Traceable, deployable version

- [x] T010 [US2] Create multi-stage, non-root Dockerfiles for `core` and `web` — both build and the `core` container answers `/health` with `{"status":"UP"}`. **Checked** in the same run: both `docker build` finished, `/health` returned `{"status":"UP"}`, `PASS`. [FR-005]
- [~] T011 [US2] Publish images to GHCR tagged with the commit SHA from `main` (`build-image.sh`, `publish-images` job) — package visible in GHCR with tag = merge SHA. **Partly checked**: the four Publish jobs ran green on `main`, but the package and its tag were not yet seen in GitHub (Packages). Note: Publish (ticketing/notification) are green only because they skip components without a Dockerfile. [FR-006; SC-002]

## Phase 4 — US3: Deploy to development

- [x] T012 [US3] (2026-11-13; updated 2026-11-16) Decided: first a team member's MacBook, then the DEI VM `manao-vm01`; `DEV_DB_PASSWORD` secret in the `development` environment. Recorded in `plan.md`. Original task: Decide the development machine (Q-07) and the database-password location (Q-09); record both in `plan.md`. [FR-007]
- [x] T013 [US3] (2026-11-16) Done on the DEI VM `manao-vm01`: Docker installed, runner `metro-dev` registered to this repository and installed as a service. The temporary Mac runner (2026-11-13) was removed. Original task: Install Docker and register a self-hosted runner with label `metro-dev`, scoped to this repository — runner shows "Idle" in Settings → Actions → Runners. Depends on T012. [FR-007, FR-010]
- [x] T014 [US3] (2026-11-13) Done; `platform: linux/amd64` for core/web on Apple Silicon. Original task: Create `infra/dev/compose.yaml` (db, core, web; `IMAGE_TAG`; named volume; password from environment) — `docker compose config` is valid. [FR-007]
- [x] T015 [US3] (2026-11-13) Done; first green deploy run #2. (2026-11-17) now triggered by `workflow_run` after a green CI run (D-06), so no waiting for images; health checks on core and web; recovery is by re-running the last green deploy (D-05), automatic rollback deferred to Milestone 3. Original task: Create `.github/workflows/deploy.yml` (push to `main` only, `environment: development`, health checks, recovery per D-05) — workflow guard accepts it; a merge deploys that SHA. Depends on T011, T013, T014. [FR-007, FR-008; SC-003]
- [x] T016 [US3] (2026-11-30: done with the Milestone 3 mechanism, which replaced D-05: the `core` image health check was broken on purpose (PR #78), the deployment failed and `deploy.sh` started the previous version again automatically (run 46528376920), then PR #79 reverted it (run 46530955500, green); evidence in `Pipeline.md` §11) Demonstrate detection and recovery: break `/health` on a branch, merge, watch the deploy fail, then recover by re-running the last green deploy run; record the evidence in `Pipeline.md` §9. Depends on T015. [FR-008]

## Phase 5 — Polish

- [x] T017 (2026-11-30: generated with `maven-wrapper-plugin` 3.3.4, `-Dtype=only-script`, Maven 3.9.11; no `distributionSha256Sum`, because the wrapper switches to the `.tar.gz` where `unzip` is missing (the JDK container of `scripts/verify-local.sh`) and one checksum cannot match both archives; `./mvnw -B -ntp verify` in `eclipse-temurin:21-jdk` without `unzip`: 78 tests, BUILD SUCCESS) Replace the team-written `mvnw` with the official Maven Wrapper (`mvn wrapper:wrapper -Dtype=only-script`) and add `mvnw.cmd`. [FR-002]
- [x] T018 (2026-11-30: npm for `Frontend/apps/web` and Maven for `Backend/services/core`, one grouped pull request per ecosystem per month; YAML parses; not yet seen running on GitHub) Add npm and Maven ecosystems to `.github/dependabot.yml` (grouped, monthly). [RNF-11] (2026-12-01: ran on GitHub as soon as the configuration reached `main`: PRs #82 Actions, #83 Maven, #84 npm; #84 failed CI on major versions (TypeScript 7, ESLint 10), so npm now gets minor and patch updates only, and Maven covers the three services in one PR.)

- [x] T019 Add a root `Makefile` (`verify`, `build`, `up`, `down`, `health`, `logs`, `clean`) for running the system locally — `make help` lists the targets; `make -n up` shows the expected commands. [developer convenience]

## Dependencies

`T001–T004 → T009 → T005 → T006`; `T007, T008 → T009 → T011`; `T010 → T011`; `T012 → T013 → T015`; `T014 → T015 → T016`. T007/T008 and T014 can proceed in parallel.

## Milestone 3: automatic deployment and production (decision D-07)

- [x] T020 (2026-11-24; simplified 2026-11-28) Write `.github/scripts/deploy.sh` with `deploy` (recreate, automatic return to the previous version) and `rollback`, using `infra/dev/compose.yaml` on both VMs. Tested with a Docker test double; ShellCheck clean. The first version was blue/green (`infra/bluegreen/`), removed for simplicity. [RNF-13, RNF-15]
- [x] T021 (2026-11-24) Replace `deploy-dev.yml` by `deploy.yml` (jobs `dev` and `prod`, same commit, `production` environment; production after a healthy dev deployment, no second approval) and add `rollback.yml`; the Workflow guard allows `workflow_run` only in `deploy.yml`. [RNF-14, RNF-17]
- [X] T022 Install Docker and the runner `metro-prod` on the production VM; create the `production` environment (branch `main`, secrets `PROD_DB_PASSWORD`, `CORE_JWT_PRIVATE_KEY`, `STAFF_SEED_ACCOUNTS`). Docker and the runner done 2026-11-27; environment, branch rule and secrets done 2026-11-28 (required reviewers not available for private repositories on our plan, see D-07). Done: production deployments run on `metro-prod` (Promote to production run 46552852531, 2026-12-01, `Pipeline.md` §11), and the owner confirmed on 2026-12-05 that production works.
- [x] T023 (2026-11-28) Run the first deployment on both VMs and record the evidence (run numbers, `docker ps`, `~/metro-state/<env>/current_tag`). Deploy #1 (`52ace2b`) and #2 (`7fb1e87`) green on development and production; evidence in `Pipeline.md` §9.
- [x] T024 (2026-11-30, on development: a deployment whose health check fails returned to the previous version automatically, run 46528376920; manual rollback there and back, runs 46524600110 and 46525082401, with the older `core` starting on the newer schema; evidence in `Pipeline.md` §11) Demonstrate recovery: deploy a version whose `/health` fails (expect: the job fails and the previous version is running again), then run the Rollback workflow on a healthy deployment. [RNF-15]
- [x] T025 (2026-11-29, D-08; checked on GitHub 2026-11-29 and 2026-11-30: merge of PR #74 deployed to development only and promoted with run 46286438591; promotion of `fea9cda`, which failed development, refused by run 46529123215; evidence in `Pipeline.md` §11) Split production out of `deploy.yml` into the manual `promote.yml`; `deploy.yml` writes the commit status `deploy/development`; `.github/scripts/promote-pick.sh` accepts only a commit on `main` that passed development. Workflow guard, ShellCheck and a local test of `promote-pick.sh` with a stubbed API pass; **not yet run on GitHub**. Done when: a merge deploys only to development, the commit shows `deploy/development` success, *Promote to production* deploys that SHA on the production VM, and a promotion of a commit that failed development is refused; evidence in `Pipeline.md` §9. [RNF-13, RNF-15, RNF-17]
- [~] T026 (U6, 2026-11-30; 2026-12-01: deployed on development and promoted to production, see `Pipeline.md` §11; still to do: a rollback on a VM to the version before U6, run so far only with the test double) Add `ticketing`, `notification`, RabbitMQ and the Nginx gateway to the deployment: compose file, `deploy.sh` (services absent from older versions are stopped; checks through the gateway), the new secret `RABBITMQ_PASSWORD` and the variable `METRO_JWT_PUBLIC_KEY` in `deploy.yml`, `promote.yml` and `rollback.yml`. Workflow guard, ShellCheck, the Docker test double and `make up` on a Mac pass; **not yet run on the VMs**. Done when: the merge deploys the seven containers on development, `http://<vm>/api/ticketing/health` and `/api/notification/health` answer through port 80, a rollback to the version before U6 works, and production runs the same after a promotion. [RNF-13, RNF-15]

