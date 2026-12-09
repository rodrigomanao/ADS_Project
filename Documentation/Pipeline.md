# CI Pipeline and Repository Security (PL8)

**Status:** initial version, pending team review. Spec Kit feature: [002-ci-cd-pipeline](../.ai/sdd/specs/002-ci-cd-pipeline/spec.md). Related requirements: RNF-11 (security), RNF-12 (automated validation), RNF-13 (automated deployment), RNF-17 (traceability).

This document explains what the first CI pipeline does, how it was made safe against *pwn requests*, and how code review is enforced with code owners. Nothing here has been executed on GitHub yet; section 6 lists what must still be configured and tested there.

## 1. What the pipeline does

The workflow is [`.github/workflows/ci.yml`](../.github/workflows/ci.yml). It runs on every pull request to `main`, on every push to `main`, and manually (`workflow_dispatch`).

| Job | Purpose | Notes |
|---|---|---|
| **Workflow guard** | Runs [`check-workflows.sh`](../.github/scripts/check-workflows.sh) to enforce the security rules of section 3, then ShellCheck on the helper scripts. | Fails if someone later adds a risky workflow. ShellCheck step: untested (not installed locally). |
| **Secret scan** | Runs gitleaks over the full history. | Supports RNF-11 ("no secrets in source code"). |
| **Backend (core / ticketing / notification)** | Sets up Java 21 and runs [`build-component.sh`](../.github/scripts/build-component.sh) for each service. | One matrix entry per service, in line with RNF-16. |
| **Frontend (web)** | Sets up Node 22 and runs the same script for `Frontend/apps/web`. | Runs `npm ci --ignore-scripts`, lint, test and build. |
| **Image (core / ticketing / notification / web)** | Runs [`build-image.sh`](../.github/scripts/build-image.sh): builds the container image of each component from its `Dockerfile`, without pushing. | Skipped with a notice until a component has a `Dockerfile`. Untested (Docker not available locally). |
| **Publish (per component)** | On `push` to `main` only, after all other jobs passed, pushes the image to GitHub Container Registry tagged with the full commit SHA. | The only job with `packages: write`. Never runs for pull requests. Untested. |
| **CI gate** | Succeeds only if all jobs above succeeded. | This is the single status check the branch ruleset requires. |

`build-component.sh` picks the build tool from the files present (Gradle wrapper, Maven wrapper, `pom.xml`, `build.gradle(.kts)` or `package.json`). Components without a manifest print a notice and pass, so the pipeline existed before the code did.

Since 2026-11-10 two components have minimal code (PR-2026-11-10-04):

- **`Backend/services/core`**: Spring Boot 4.1.1 on Java 21 with `GET /health` returning `{"status":"UP"}`, one `@WebMvcTest` test, and Checkstyle 13.4.2 bound to the `validate` phase (rules in `checkstyle.xml`; any violation fails `./mvnw verify`). The CI job runs `./mvnw -B -ntp verify`.
- **`Frontend/apps/web`**: Next.js 16.4.6 + TypeScript with one page, one Vitest test, and ESLint (`eslint-config-next`, `--max-warnings=0`). The CI job runs `npm ci --ignore-scripts`, `npm run lint`, `npm test`, `npm run build`.

Both have a multi-stage `Dockerfile` with a non-root user and a health check, so the `Image` and `Publish` jobs now build real images. `ticketing` and `notification` still contain only a README and are skipped.

Static analysis and further tests:
- **Static analysis (state on 2026-12-08):**
  - Checkstyle in all three Java services (`core`, `ticketing`, `notification`), bound to the `validate` phase with `failOnViolation`, so a style violation fails `./mvnw verify` and the CI job;
  - ESLint for the web (`--max-warnings=0`);
  - gitleaks (job *Secret scan*) for secrets.
- **Since added:**
  - automatic rollback of a failed deployment (`deploy.sh` returns to the previous version when the new one is not healthy) and a manual *Rollback* workflow (section 11);
  - the deployment smoke test (010);
  - the end-to-end and failure tests of 012, run by hand against the local stack and development, not in CI (012 plan D-5).
- **Still not included:** SpotBugs, Sonar, CodeQL, coverage and mutation tests.

`.github/dependabot.yml` opens weekly pull requests to update the pinned action versions; they go through the same review.

## 2. Part 1: is the repository susceptible to pwn requests?

**What a pwn request is** (GitHub Security Lab): a workflow triggered by `pull_request_target` (or `workflow_run`) runs with the *base* repository's secrets and a read/write token, but then checks out and builds code from the pull request. A fork can then run arbitrary code with those privileges, for example to steal secrets or push to the repository. Script injection is a related risk: PR titles, branch names or comment text pasted into `run:` blocks become shell code.

**Assessment.** Before this exercise the repository had no workflows (`.github/` only held the Spec Kit skills, and it was even excluded by `.gitignore`), so there was no pwn-request exposure. The risk would have appeared with the first workflow added carelessly. The new pipeline is built so that it is not susceptible:

| Risk | Mitigation in this repository |
|---|---|
| Privileged trigger on untrusted code | CI uses only `pull_request` and `push`. For `pull_request`, GitHub gives fork PRs a read-only token and no secrets. The single exception is `deploy.yml`, which uses `workflow_run` to start after CI (see rule 1 below). |
| Dangerous trigger added later | *Workflow guard* fails the build if `pull_request_target` appears anywhere, or if `workflow_run` appears outside `deploy.yml` or without its safety conditions. |
| Over-privileged token | Top-level `permissions: contents: read`; only *Secret scan* adds `pull-requests: read`. The guard requires a `permissions:` block in every workflow. |
| Token left in git config for later steps | `actions/checkout` uses `persist-credentials: false`. |
| Script injection | No `${{ github.event.* }}` text is used in shell code. The only expression in a `run` context is a matrix value, passed through `env:` and quoted. The guard rejects the usual untrusted fields (PR title/body/head ref, issue and comment text, commit message). |
| Compromised or retagged third-party action | Actions are pinned to full commit SHAs (the tag is kept in a comment); Dependabot proposes updates. The guard rejects unpinned actions. |
| Malicious dependency install scripts | `npm ci --ignore-scripts`. |
| Secrets exposed | The pipeline uses no secrets except the automatic `GITHUB_TOKEN`. When deployment is added, secrets must go in *environments* with required reviewers, and deployment jobs must not run on pull requests from forks. |
| Someone changes the workflow in a PR to weaken it | Workflow files, scripts and CODEOWNERS are code-owned (section 4), and a PR that changes them still needs a code-owner review before merging. |

Limitation: the guard is a text check, not a full parser. It is a safety net for review, not a replacement for it.

## 3. Rules enforced by the Workflow guard

1. No `pull_request_target` trigger. `workflow_run` is allowed only in `deploy.yml`, and only if the file requires `conclusion == 'success'`, `workflow_run.event == 'push'` and `branches: [main]`. That makes it safe: it never runs for pull requests or forks, never checks out PR code (it checks out the `head_sha` already merged into `main`) and never reads PR text. It is used so that deployment starts only after CI has published the images, instead of polling for them (decision D-06).
2. Every workflow declares top-level `permissions:`.
3. Every external `uses:` is pinned to a 40-character commit SHA.
4. No untrusted PR/issue text inside expressions.

## 4. Part 2: roles, code owners and review process

### Roles (proposal, to be confirmed by the team)

The assignment of people to roles below is inferred from the commit history and is **not** a team decision yet. Change [`CODEOWNERS`](../.github/CODEOWNERS) if the roles differ.

Updated 2026-12-08: @Paulo71092 left the course; the Backend and Frontend rows now name the two members with most commits there.

| Role | Members | Owns |
|---|---|---|
| Backend | @Gmoreira346, @hramos08 | `/Backend/` |
| Frontend | @rodrigomanao, @hramos08 | `/Frontend/` |
| Requirements and documentation | @Gmoreira346, @rodrigomanao | `/Documentation/`, `/.ai/` (steering files and feature specs), `/.specify/`, default `*` |
| DevOps and security | @rodrigomanao, @Gmoreira346, @hramos08 | `/.github/` (workflows, scripts, CODEOWNERS), `/.gitignore` |

Every path has **at least two** owners (three for the pipeline and security paths, since 2026-11-10). GitHub does not let a pull request author approve their own PR, so with a single owner that person's changes would be unmergeable (or would require an administrator bypass). The workflow files and CODEOWNERS are owned by a different person than the one who normally edits them where possible, giving the independent review the exercise asks for.

### Process

1. Nobody pushes to `main`. All changes go through a branch and a pull request.
2. The CI gate must pass and the branch must be up to date with `main`.
3. At least one approval is required, and it must come from a code owner of every changed path (*Require review from Code Owners*).
4. New commits dismiss earlier approvals, and the last pusher cannot be the approver.
5. All review conversations must be resolved before merging.
6. Force pushes and deletion of `main` are blocked; no bypass actors, so the rule also applies to administrators.

These rules are in [`.github/rulesets/main-protection.json`](../.github/rulesets/main-protection.json). A `CODEOWNERS` file alone does not enforce anything: the review requirement only works once the ruleset (or an equivalent branch protection rule) is active.

## 5. Pending setup on GitHub (cannot be done from the repository files)

1. Merge this change to `main` through a pull request.
2. *Settings → Rules → Rulesets → New ruleset → Import a ruleset*: import `.github/rulesets/main-protection.json`. The status check `CI gate` only becomes selectable after the workflow has run once.
3. *Settings → Actions → General*: set *Workflow permissions* to **Read repository contents and packages permissions**, keep *Allow GitHub Actions to create and approve pull requests* off, and set *Fork pull request workflows* to require approval for all outside collaborators.
4. *Settings → Collaborators*: confirm all four members have **Write** access. Code owners without write access do not count as reviewers.
5. Enable secret scanning and push protection where the plan allows it.
6. gitleaks-action is free for personal repositories; if the repository moves to an organisation it needs a licence key, or the job should be replaced by the gitleaks binary.

## 6. Permission tests (to run after section 5)

Run with an account that is **not** a code owner of the touched path, or with the PR author trying to approve their own change. Record the real result and date in the last column.

| # | Action | Expected result | Result |
|---|---|---|---|
| T1 | Push a commit directly to `main`. | Rejected: changes must be made through a pull request. | **As expected** (2026-11-30, @rodrigomanao, repository admin): a fast-forward push of an empty commit to `main` was declined with `GH013`: "Changes must be made through a pull request" and "Required status check \"CI gate\" is expected". The ruleset has no bypass actors, so it applies to the admin too. |
| T2 | Open a PR that edits `.github/workflows/ci.yml`; author approves own PR. | Merge blocked: code-owner review required, author's approval does not count. | **As expected** (checked by @rodrigomanao before 2026-11-30): GitHub does not let the author approve their own PR, and the merge stays blocked until another member approves. |
| T3 | Same PR approved by a user who is not a code owner of `/.github/`. | Merge still blocked. | **Not applicable** (decided 2026-11-30 by @rodrigomanao, CI/CD owner): since 2026-11-17 `CODEOWNERS` lists all five members on every path, and the team keeps this shared ownership so that any member can review any change. There is therefore no member who is not a code owner of `/.github/`. The rule `require_code_owner_review` stays active, and T2 shows that the author's own approval does not count. |
| T4 | Same PR approved by `@rodrigomanao`, `@Gmoreira346` or `@hramos08` (not the author), CI gate green. | Merge allowed. | **As expected** (2026-11-29): PR #74 (edits `.github/workflows/deploy.yml`, `promote.yml`, `.github/scripts/promote-pick.sh`), author @rodrigomanao, approved by @hramos08 with CI gate green, then merged. |
| T5 | PR that edits `.github/CODEOWNERS` approved by a backend-only owner. | Merge blocked. | **Not applicable** (decided 2026-11-30 by @rodrigomanao, CI/CD owner): since 2026-11-17 `CODEOWNERS` lists all five members on every path, and the team keeps this shared ownership so that any member can review any change. There is therefore no member who is not a code owner, and no backend-only owner. Consequence: any member other than the author can approve a change to the CI/CD files and to `CODEOWNERS` itself; restoring separate owners for `/.github/` would make T3 and T5 meaningful again. |
| T6 | PR that adds a workflow using `pull_request_target`. | *Workflow guard* fails, so *CI gate* fails and the merge is blocked. | **As expected** (2026-11-30): draft PR #76 added `.github/workflows/permission-test-unsafe.yml`; CI run [46523441523](https://github.com/rodrigomanao/ADS_Project/actions/runs/46523441523): *Workflow guard* failed with "Privileged trigger pull_request_target is forbidden; use pull_request.", the required *CI gate* failed and the merge was blocked. PR closed without merging. |
| T7 | PR that adds `uses: actions/checkout@v4` (unpinned). | *Workflow guard* fails. | **As expected** (2026-11-30): same PR #76 and run as T6; the guard also reported "Action not pinned to a commit SHA: actions/checkout@v4". |
| T8 | PR that commits a fake secret. | *Secret scan* fails. | **As expected** (2026-11-30): draft PR #77 added a file with a random, fake `api_key` (made with `openssl rand`); CI run [46524021106](https://github.com/rodrigomanao/ADS_Project/actions/runs/46524021106): gitleaks reported `generic-api-key` in `permission-test-fake-secret.env` ("leaks found: 1"), *CI gate* failed. The push itself was not blocked (GitHub push protection only knows provider token formats). PR closed without merging. |
| T9 | Push a new commit after approval. | Approval dismissed; a new review is needed. | **As expected** (2026-11-29): PR #73, approved by @hramos08 at 01:47 UTC; new commits pushed at 03:23 and 03:30 dismissed that approval, and a new approval (@Gmoreira346, 11:49) was needed before the merge. |
| T10 | Force push to `main`, delete `main`. | Rejected. | **As expected** (2026-11-30, @rodrigomanao): `git push --force origin origin/main~1:main` was declined with `GH013`: "Cannot force-push to this branch" and "Changes must be made through a pull request". `git push origin --delete main` was refused by GitHub itself ("refusing to delete the current branch"), because `main` is the default branch; the ruleset's `deletion` rule was therefore not the check exercised. |

The guard script (T6, T7) was checked locally against a deliberately bad workflow and reported all four violations; the workflow YAML parses; and `build-component.sh` prints its "no manifest yet" notice for the current components. The GitHub behaviour (T1–T5, T8–T10) is untested.

## 7. How to add things later

- **New job:** add it to `ci.yml`, pin its actions by SHA, give it the minimum `permissions`, and add it to the `needs` list of `ci-gate`.
- **New component:** add its directory to the matrix and to `CODEOWNERS`.
- **Deployment:** use a separate workflow triggered from `main` only, with a protected *environment*, never from `pull_request`.

## 8. Gap against the project statement (Milestone 2, 17 November)

Status on 2026-11-10, after the first green run on GitHub (run #8).

| Milestone 2 requirement | Status |
|---|---|
| Project built automatically from the repository | **Done** for `core` and `web` (run #8 on `main`). `ticketing` and `notification` have no code and are skipped. |
| Automated tests run in the pipeline | **Done, minimal**: one test per component (JUnit 5 in `core`, Vitest in `web`). No integration or end-to-end tests. |
| Basic code quality checks | **Done**: Checkstyle (`core`), ESLint (`web`), secret scan, workflow guard, ShellCheck. |
| Application containerized | **Done** for `core` and `web` (images built locally and in CI). |
| Successful run produces a deployable, versioned artifact | **Done**: `ads_project/core` and `ads_project/web` are in GHCR, tagged with the commit SHA (confirmed 2026-11-13: the deploy pulled `core:514f2c84…` by tag). |
| Automatic deployment to the development environment | **Done** (2026-11-13; moved to the DEI VM on 2026-11-16): `deploy.yml` runs on push to `main` on the self-hosted runner `metro-dev` and verifies `/health`. See the status list below. |

Status of the deployment work (tasks T012-T016 of [spec 002](../.ai/sdd/specs/002-ci-cd-pipeline/tasks.md)), updated 2026-11-13:

1. **Decided (Q-07, Q-09):** the development machine is the DEI cloud VM `manao-vm01` (Ubuntu Server 24.04, 4 vCPU, 8 GiB RAM, 50 GiB disk, private address `10.17.0.151`; renamed `metro-dev` and, after the DEI maintenance of 2026-11-26, `10.17.0.203` (addresses come from DHCP and may change; the runner only makes outbound connections, so deployments are not affected), reachable from the DEI network or VPN; the allocation expires on 2027-02-01 and must be renewed). It was requested and approved on 2026-11-16. Until then the first deployments ran on a team member's MacBook with a temporary runner, which has been removed. The database password is the `DEV_DB_PASSWORD` secret in the GitHub `development` environment.
2. **Done:** Docker installed on the VM and a self-hosted runner registered to this repository only, label `metro-dev`, installed as a systemd service (`svc.sh install`), so it starts with the VM and needs no open terminal. The runner executes only workflows from the protected `main` (the deploy workflow does not run on pull requests).
3. **Done:** `development` environment restricted to `main`, holding `DEV_DB_PASSWORD`.
4. **Done:** `infra/dev/compose.yaml` (db, core, web; `restart: unless-stopped`; `core` and `web` are pulled as `linux/amd64`, which is native on the VM) and `.github/workflows/deploy.yml` (`workflow_run` after a successful CI run on `main`, `environment: development`, starts after a green CI run via `workflow_run` (decision D-06), checks that the commit's images exist, health checks on core and web). **Recovery (RNF-15):** a failed health check fails the job and the run shows which step broke. Recovery is by re-running the last green "Deploy dev" run (Actions → that run → Re-run all jobs), which redeploys that commit's SHA-tagged images — rollback by redeployment (decision D-05). Automatic rollback inside the job is planned for Milestone 3.
5. **Evidence:** first successful deployment on 2026-11-13 on the temporary Mac runner (run "Deploy dev" #2, 39s, "Deployed 514f2c84… to the development environment"). On 2026-11-16 the same workflow was re-run on the VM runner for commit `26de864`: `docker ps` on the VM showed `db`, `core` and `web` all `healthy`, and `curl http://localhost:8080/health` returned `{"status":"UP"}`. Two earlier failed runs are themselves evidence of the checks working: an arm64/amd64 manifest mismatch and a race with the CI publish job, both fixed the same day. A deliberate failed-deployment test (T016) has not been run.

From PL8: the ruleset was imported on 2026-11-10 (T005 done). `main` is protected and CODEOWNERS is enforced; PRs #12-#14 were merged only after code-owner review, and pushes to the PR branch dismissed existing approvals as configured. The formal permission tests (T006: direct push to `main`, PR without review, CODEOWNERS change) are still to be run and recorded.

Security note for the missing deployment job: a self-hosted runner must never execute pull requests from forks. The deployment job must run only on `push` to `main`, in a protected `development` environment, and the runner must be dedicated to this repository.

Other known gaps: `mvnw` is a small team-written wrapper (no `mvnw.cmd` for Windows yet); it can be replaced by the official one with `mvn wrapper:wrapper -Dtype=only-script` on a machine with Maven. Dependabot only updates GitHub Actions, not npm or Maven dependencies. Base images are pinned by tag, not by digest. `.specify/` is ignored by `.gitignore` on purpose: each team member keeps a local Spec Kit configuration adapted to the agent they use; the shared constitution text is `Documentation/Constituicao.md`. `ticketing` and `notification` still have no code.

## 9. Verification status

Environment used on 2026-11-10: the student's computer (Node 22, npm registry reachable, Java 11 only, no Docker) and a cloud workspace (Java 21, Maven 3.9.11, Docker). In both, Maven Central and Docker Hub were **blocked by the network policy**, so nothing that downloads Maven artifacts or base images could run.

| Claim | Status |
|---|---|
| `ci.yml` and `dependabot.yml` parse as YAML | Tested locally. |
| Guard rejects a deliberately unsafe workflow / accepts the real one | Tested locally. |
| Build scripts skip components without manifest or Dockerfile | Tested locally. |
| web: `npm ci --ignore-scripts` | Ran on a clean copy: passed. |
| web: `npm run lint` | Ran: 0 problems. Also checked it fails (exit 1) when an unused variable is added. |
| web: `npm run typecheck` | Ran: passed. |
| web: `npm test` | Ran: 1 test passed. |
| web: `npm run build` | Ran: passed; the standalone server served the page with the `MetroIsJustABus` heading. |
| core: `./mvnw verify` (tests and Checkstyle) | Not run in the AI's shells (Maven Central blocked). **Ran on the student's Mac** with `scripts/verify-local.sh` (2026-11-10 15:44): Maven 3.9.11 downloaded by `mvnw`, 0 Checkstyle violations, 1 test passed, BUILD SUCCESS. Repeated at 15:47 after the change to `metro.core`: same result (`metro.core.HealthControllerTest`, 1 test passed). |
| core: `mvnw` script | Tested with a fake archive, then for real on the student's Mac (inside `eclipse-temurin:21-jdk`): downloaded Maven from Maven Central and ran the build. |
| `docker build` for core and web | Not run in the AI's shells (Docker Hub blocked). **Ran on the student's Mac** (Docker Desktop, arm64): both images built. |
| core container answers `/health` with `{"status":"UP"}` | **Ran on the student's Mac** (15:44 and again at 15:47 with `metro.core`): response `{"status":"UP"}`, script printed `PASS`. |
| Only the publish job has `packages: write` and only runs on `push` to `main` | Checked from the parsed YAML; not run on GitHub. |
| Every path in `CODEOWNERS` has two owners | Checked by reading the file. Write access of the accounts is untested. |
| Ruleset JSON is valid | Tested locally; import untested. |
| Jobs on GitHub | **Ran on GitHub** (run #8 on `main`, 2026-11-10, from a screenshot by the student): all jobs green, including CI gate. 1 warning and 1 notice in Annotations, not yet read. |
| Image push to GHCR | **Confirmed** (2026-11-13): packages `ads_project/core` and `ads_project/web` visible, and the deploy pulled `core` by its SHA tag. `ticketing`/`notification` are skipped (no Dockerfile yet). |
| Deploy to development | **Ran on GitHub + the dev machine**: "Deploy dev" #2 green in 39s on 2026-11-13 (Mac runner), summary records the deployed SHA. On 2026-11-16 re-run on the DEI VM runner for `26de864`: three containers `healthy`, `/health` answered `{"status":"UP"}`. Two prior failures (arm64 manifest, image-publish race) diagnosed and fixed. |
| Deploy to development and production (Milestone 3) | **Ran on GitHub + both VMs** (2026-11-28). Deploy #1 for `52ace2b` (merge of PR #68): development 38 s, production 48 s, 1 m 35 s in total; development recorded the previous version `fbc3c46` from the running container. Deploy #2 for `7fb1e87` (merge of PR #69): development 36 s, production 29 s, previous `52ace2b` on both. Checked on each VM after #2 (screenshots and terminal output from the student): `core` and `web` on `7fb1e87…`, all three containers `healthy`, `current_tag` = `7fb1e87…`, `previous_tag` = `52ace2b…`, `/health` answered `{"status":"UP"}`; the database containers were not recreated (up 16 h on dev, 43 min on prod). |
| Dev machine survives a reboot | Not tested. `restart: unless-stopped` was added to the compose file (2026-11-16) and takes effect on the next deployment. |
| Code-owner enforcement, ruleset | **Tested on GitHub** (2026-11-30): ruleset `main-protection` active on `main` since 2026-11-10, no bypass actors; permission tests T1, T2, T4, T6 to T10 of section 6 gave the expected result. T3 and T5 do not apply: since 2026-11-17 `CODEOWNERS` lists all five members on every path, and this shared ownership was kept on 2026-11-30, so there is no member who is not a code owner. |

To check `core` and both images before pushing, run `bash scripts/verify-local.sh` on a machine with Docker (tasks T008 and T010 of [spec 002](../.ai/sdd/specs/002-ci-cd-pipeline/tasks.md)).

## 10. Requirements covered by the pipeline work

Checked on 2026-11-10 against [Structure.md](Structure.md). "Partial" means some of the acceptance criterion is met, not the requirement.

**Functional requirements (RF-01 to RF-21): none.** The only application code is `GET /health` in `core` and one static page in `web`. No line, stop, timetable, ticket, account, disruption or notification behaviour exists.

| ID | Status | What exists | What is missing |
|---|---|---|---|
| RNF-01 Distributed architecture | Partial | `core` and `web` are separate components, each with its own image. | `ticketing` and `notification` have no code; nothing is deployed. |
| RNF-11 Security | Partial | Secret scan in CI; no secrets in the repository; least-privilege pipeline; code owners defined. | Ruleset not active; no access control by profile; no security tests of the application. |
| RNF-12 Testability and quality | Partial | Unit tests and static analysis (Checkstyle, ESLint) run automatically. | Integration, system/end-to-end and failure tests. |
| RNF-13 Deployability | Partial | Components containerized; images versioned by commit SHA. | Deployment by the pipeline. |
| RNF-14 Reproducibility | Partial | Dockerfiles, workflow and build configuration are versioned. | Environment definitions (compose/infrastructure) for development and production. |
| RNF-16 Maintainability | Partial | Separate folders, builds, images and code owners per component. | Documented interfaces between components. |
| RNF-17 Traceability | Partial | Image tag = commit SHA; image label with the source revision; spec 002 links requirements, tasks and evidence. | Link to a deployed version; requirement-to-test links for features. |
| RNF-02 to RNF-10, RNF-15, RNF-18 | Not started | | Interfaces and events, resilience, idempotency, consistency, history, observability, performance, availability, deployment recovery, usability. |

## 11. Automatic deployment and promotion (Milestone 3)

**Goal (RNF-13, RNF-14, RNF-15, RNF-17):** deploy every change merged into `main` automatically to development, let a person promote a version that works on development to production, and make a failed deployment reversible.

**Two environments, two steps (decision D-08, 2026-11-29).** `.github/workflows/deploy.yml` starts when the CI workflow finishes successfully for a push to `main` (`workflow_run`, decision D-06) and deploys that commit's images on the development VM (`metro-dev`, runner label `metro-dev`) only. Its last step writes the result on the commit as the status `deploy/development` (success or failure, with a link to the run). Production changes only when someone runs **Actions → Promote to production** (`.github/workflows/promote.yml`): it deploys **the same commit and the same images** on the production VM (`metro-prod`, runner label `metro-prod`). Images are built once and promoted, never rebuilt.

**Two approvals: the pull request, then the promotion.** The first human decision is the review of the pull request (required by the ruleset on `main`, `Pipeline.md` §5); it approves the code. The second is the promotion: after the team has used the new version on the development VM, a member with write access runs *Promote to production*. With the SHA field empty it promotes the newest commit on `main` that passed development; a SHA can be given to promote an older one. `.github/scripts/promote-pick.sh` refuses any commit that is not on `main` or whose `deploy/development` status is not success, so a version that failed on development can never reach production. This is continuous delivery to production with continuous deployment to development (the statement's CI/CDE/CD). GitHub environment *required reviewers* would give the same gate on a single workflow, but they are not available for private repositories on our plan (GitHub Free/Pro allow them only in public repositories), so the manual workflow takes their place. Until 2026-11-29 production followed development automatically (D-07); the team chose the manual promotion so that nothing reaches production before someone has checked it on development.

**Strategy: recreate (decision D-07).** Both VMs run the same stack, `infra/dev/compose.yaml` (db, RabbitMQ, core, ticketing, notification, web and the Nginx gateway since U6, 2026-11-30), as compose project `metro-dev` or `metro-prod`, so each VM has its own containers and its own database volume. `.github/scripts/deploy.sh` does:
1. Pull the new images and run `docker compose up -d --wait`: the application containers are replaced by the new version and the job waits for the images' own health checks. The database and RabbitMQ containers and their volumes are kept. `ticketing` and `notification` exist only for commits from U6 on: for an older commit (a rollback) they are stopped and the version runs without them.
2. Check the real ports: `/health` of core on 8080, the web home page on 3000, and on port 80 the gateway's own `/gateway/health`, the web through the gateway and `/api/ticketing/health` and `/api/notification/health` when those services run.
3. If either step fails, start the **previous version again automatically** and fail the job, so the run shows the failure and the environment is back on the version that worked.
4. On success, record the deployed tag and the one before it in `~/metro-state/<env>/` on the VM.

**Gateway configuration (2026-12-08).** `nginx.conf` is mounted into the gateway, so a change to that file alone does
not change the service and `compose up` kept the gateway running the old file: the rate limits of #105 (merged
2026-12-07) never reached the development VM (90 quick requests and 9 wrong sign-ins from one address were all
answered). `deploy.sh` and the Makefile now pass the file's hash as a label of the gateway (`GATEWAY_CONFIG_HASH`),
so a new `nginx.conf` recreates it; checked on `make up` (gateway recreated after a one-line change, limits then
active). The same change gives the pages Next.js prefetches for the links on screen their own limit (300 a minute
per address, apart from the 60 of every other request): with the general limit alone, one person browsing for two
minutes got 429 on 115 of 228 requests; with the separate limit, none, while plain requests and sign-in keep theirs. **On the development VM, 2026-12-08** (after `bda5678`): 75 quick requests from one address to
`/api/ticketing/health` gave 66 × 200 and then 9 × 429, so the limits are active there now.

**HTTPS (013, 2026-12-07).** The gateway serves the site over HTTPS (TLS 1.2 and 1.3) on port 443 of each VM; port 80 answers only `/gateway/health` (the container and `deploy.sh` checks) and redirects everything else to HTTPS. The certificate is **self-signed and made on the VM** by `deploy.sh` the first time it runs there (`~/metro-state/<env>/tls/`, key readable by the runner's user only, valid 825 days, named for `localhost`, the VM's host name and its addresses), and kept across deployments and rollbacks; the key never leaves the VM and is not a GitHub secret. A public authority cannot sign it: the VMs have DEI-internal addresses and no public domain. So browsers warn the first time, and the site is accepted by hand; no `Strict-Transport-Security` header is sent, so that this stays possible. `deploy.sh` now checks the web and the services through `https://localhost` (`curl -k`), and the smoke test below runs over HTTPS too. If the DEI network drops 443 (it drops 3000), the environment variable `GATEWAY_TLS_PORT` (GitHub → Settings → Environments → `development` / `production`) moves HTTPS to another port, with the redirect following, without a code change. The session cookie is `Secure` behind the gateway (it reads `X-Forwarded-Proto`). Locally, `make up` makes its own certificate in `.local/tls/` and serves `https://localhost:8443` (`http://localhost:8000` redirects). Checked locally on 2026-12-07: redirect with path and query kept, TLS 1.2 and 1.3, `Secure; HttpOnly` cookie after signing in and after registering, smoke test 4/4 over HTTPS; the certificate step run on Ubuntu 24.04 (made once, kept on the next run). **On the development VM, 2026-12-08:** the merge of PR #107 (`bda5678`) was deployed by Deploy run [47958158250](https://github.com/rodrigomanao/ADS_Project/actions/runs/47958158250), green, smoke test included. From a laptop on the VPN: `https://10.17.0.203/` answered 200 over TLS 1.3 with the VM's own certificate (`CN=MetroIsJustABus dev`, valid to March 2029); `http://10.17.0.203/timetables?x=1` answered 301 to the same path and query over HTTPS. Production not yet promoted. Port 443 from the VPN checked on 2026-12-07 with `nc`: refused (open on the network, nothing listening yet) on development (`10.17.0.203`) and production (`10.17.0.202`), so HTTPS stays on 443. core's port 8080 is bound to each VM's loopback since PR #105 (development already refuses it from the VPN; production until it is promoted with #105), so nothing reaches core over plain HTTP from the network.

**Monitoring (013, RNF-08, 2026-12-08).** Each VM's stack also runs:
- **Prometheus** reads core, ticketing and notification (Micrometer, at `/actuator/prometheus` on their management
  port 9090, which the gateway never routes) and RabbitMQ (per queue).
- **A blackbox probe** asks the gateway over HTTPS for `/`, `/timetables` and the two services' health every 30 s,
  as a passenger would. It gives the consultation availability of TD-05.
- **Loki** keeps the logs of the project's own containers 14 days. **Grafana Alloy** sends them, labelled `service`
  and `container`.
- **Grafana** shows two provisioned dashboards: *Services* (state, probes, 30-day availability, requests, 5xx, p95,
  JVM, database pool, logs) and *Events* (queues, deliveries, consumers, dead letters).

Alert rules (`infra/dev/monitoring/rules.yml`) show in Prometheus and Grafana; no notification channel is
configured. Grafana is the only part reachable from outside: `https://<vm>/grafana/`, user `admin`. The password is
made by `deploy.sh` on the VM the first time, in `~/metro-state/<env>/grafana-admin-password` (mode 600; read it
with SSH), and is never a GitHub secret. Locally, `make grafana` shows the sign-in.

Monitoring starts after the application passed its checks. If it does not start, the deployment still succeeds and
the job summary says so. Details and decisions: `.ai/sdd/specs/013-production-and-observability/`. Checked on
`make up` on 2026-12-08 (013 tasks T003 to T006). Not yet run on the VMs.

**Old images (2026-12-08).** Each deployment pulls the four application images of a new commit, tagged with its SHA. `deploy.sh` ran `docker image prune -f`, which removes only untagged images, so every version stayed on the VM. On the development VM, 158 images (16 GB) filled the 23 GB disk, and the first deployment with monitoring (run 47973342424) failed with "No space left on device". The site kept running. After `docker image prune -af` by hand (4.99 GB freed; 35% used), the re-run was green. `deploy.sh` now removes, after a successful deployment or rollback, the application images (`ghcr.io/rodrigomanao/ads_project/*`) other than the live and the previous version. An older one is pulled again from GHCR if it is ever needed; images in use are never removed. Checked with the Docker test double (deploy, rollback, failed dump) and ShellCheck.

**Production, 2026-12-08 (013 T012, T013).**
- **Promotion:** `49094cc` was promoted by run [48158766781](https://github.com/rodrigomanao/ADS_Project/actions/runs/48158766781) (green). The VM made its certificate (`CN=MetroIsJustABus prod`), the dump `before-49094cc` was written, and monitoring started.
- **Checked from the VPN:** HTTPS 200 on the site and on both services' health; `/grafana/login` 200; HTTP 301 to HTTPS with path and query kept; port 8080 closed.
- **Rollback, first time on production:** run [48159785043](https://github.com/rodrigomanao/ADS_Project/actions/runs/48159785043) went to `b48156b`, and run [48160774815](https://github.com/rodrigomanao/ADS_Project/actions/runs/48160774815) back to `49094cc`. Both green, in 46 s and 79 s; the site answered afterwards.
- **Memory:** production has 1.9 GiB of memory (development 7.7 GiB). With monitoring, 525 MiB stayed available right after the promotion. Monitoring used about 275 MiB on development.

**Backups (013, RNF-14, 2026-12-08).** The `backup` service dumps the whole database
(`pg_dump --format=custom`, every schema) once a day into `~/metro-state/<env>/backups/` and deletes dumps older than
14 days. `deploy.sh deploy` takes one more, `metro-<time>-before-<sha>.dump`, before it starts new images, because a
rollback does not undo a Flyway migration; if that dump fails, nothing is changed. Locally, `make backup` writes one
to `.local/backups/`. The dumps are on the VM's own disk: they cover a bad migration or a mistaken delete, not the
loss of the VM.

To restore a dump (a manual decision: it also loses what was written after the dump):

```sh
cd ~/actions-runner/_work/ADS_Project/ADS_Project   # the runner's checkout of the repository
P=metro-<env>; F=~/metro-state/<env>/backups/<dump>
docker compose -p $P -f infra/dev/compose.yaml stop core ticketing notification web
docker compose -p $P -f infra/dev/compose.yaml exec -T db \
  pg_restore -U metro -d metro --clean --if-exists --no-owner < "$F"
```

Then run *Rollback* or *Deploy* again to start the application. The `compose` commands need the same variables
`deploy.sh` sets. The runner's checkout path is the usual one and may differ on a VM. Checked on 2026-12-08 on
`make up` by restoring a dump into a scratch database: the same tables and rows in `core` (14 tables, 21 348 rows),
`ticketing` (8, 147) and `notification` (7, 22). The `--clean` restore over the live database was not run.

**Smoke test on development (feature 010, O-01, 2026-12-04).** After `deploy.sh`, `deploy.yml` runs `Frontend/apps/web/e2e/smoke.spec.ts` with Playwright against `http://localhost/` on the VM, through the gateway, as a visitor sees the site: the home page loads `core`'s lines (`/api/network`), the tickets page has no "temporarily unavailable", an unknown address answers 404 with the site's page, and `/staff` sends a visitor to the sign-in page. It reads only and needs no account. It runs in Playwright's official image `mcr.microsoft.com/playwright:v1.65.2-noble` (the version of the web's `@playwright/test`), as the runner's user, so the VM needs only Docker. If it fails, the job fails and the commit gets `deploy/development` failure, so `promote.yml` refuses it; unlike a failed health check, the new version stays deployed so the failure can be looked at, and **Rollback** returns to the previous one. Checked on 2026-12-04 against `make up` with the same image: 4 tests pass, and with `ticketing` stopped the tickets test fails. Not yet run on the development VM. The job's time limit went from 20 to 30 minutes for the first pull of the image (about 1.5 GB). Production (`promote.yml`) does not run it.

The environment is unavailable for the seconds core and web take to start (no zero-downtime guarantee). We chose this over blue/green to keep the deployment simple: the lecturer asked for automatic deployment, not for a particular strategy, and blue/green would need a proxy and two copies of the application on each VM. Blue/green (two copies of production behind a router, switched in one step) remains the option if downtime during deployments becomes a problem.

**Recovery.** `.github/workflows/rollback.yml` (manual, choice `dev` or `prod`, runs only from `main`, can be started only by people with write access) starts the previous recorded version again and verifies it. Running it again returns to the newer version. This replaces the manual "re-run the last green run" of decision D-05.

**Database.** Since feature 005, `core` runs Flyway at startup in schema `core`, so a deployment migrates the database of that environment. A rollback starts the previous code on a schema that may be newer; Flyway ignores newer migrations by default, but the old code must still work with the new schema, so migrations must stay backward compatible (add before you remove). Exercised on 2026-11-30 (T024, below): `core` at `05a559a` (migrations up to V2) started on the development database already at V3; Flyway logged "Schema \"core\" has a version (3) that is newer than the latest available migration (2) !" as a warning, then "No migration necessary", and `core` was healthy.

**Manual rollback on development (T024, second part, 2026-11-30).** Before: `core` and `web` on `e3c99a5` (merge of PR #75, adds V3), `current_tag` `e3c99a5`, `previous_tag` `05a559a`, `/health` UP, database container up 2 days. Rollback run [46524600110](https://github.com/rodrigomanao/ADS_Project/actions/runs/46524600110) (target `dev`, green): `core` and `web` on `05a559a`, both `healthy`; `current_tag` `05a559a`, `previous_tag` `e3c99a5`; `/health` UP; the database container was not recreated (still up 2 days). Rollback run [46525082401](https://github.com/rodrigomanao/ADS_Project/actions/runs/46525082401) (again `dev`, green): back on `e3c99a5`, tags swapped back, `/health` UP, Flyway "Current version of schema \"core\": 3 … No migration necessary" with no warning. Output from the development VM pasted by the student. Production was not touched.

**Failed deployment and automatic return (T016, T024 first part, 2026-11-30).** PR #78 changed only the `HEALTHCHECK` of the `core` image to ask for `/health-broken`, a path that does not exist, so the code and its tests were unchanged. Its merge `fea9cda`: CI green; Deploy run [46528376920](https://github.com/rodrigomanao/ADS_Project/actions/runs/46528376920) failed, as expected. Log: `22:34:27 [deploy:dev] starting images fea9cda…`, `22:35:55 container metro-dev-core-1 is unhealthy`, `[deploy:dev] new version fea9cda… is not healthy`, `[deploy:dev] automatic rollback to e3c99a5…`, `starting images e3c99a5…`, exit code 1 at 22:36:09. The commit got the status `deploy/development` failure ("Development deployment failed; cannot be promoted"). On the development VM afterwards: `core` and `web` on `e3c99a5`, both `healthy`, `current_tag` `e3c99a5` and `previous_tag` `05a559a` unchanged (a failed deployment does not change the recorded state), `/health` UP, database container not recreated (output pasted by the student). Development was unavailable for about 1.5 minutes, while the broken version was starting.

**Promotion of a failed commit refused (T025, 2026-11-30).** *Promote to production* run [46529123215](https://github.com/rodrigomanao/ADS_Project/actions/runs/46529123215) with `sha` = `fea9cda…` failed at "Choose the version that passed development" with "Commit fea9cda… has not passed the development deployment (deploy/development is not success)."; the GHCR, image check and deploy steps were skipped, so production was not touched. Earlier, on 2026-11-29, the merge of PR #74 (`05a559a`) was deployed by Deploy run [46286217689](https://github.com/rodrigomanao/ADS_Project/actions/runs/46286217689) to development only (job "Deploy to development"), and *Promote to production* run [46286438591](https://github.com/rodrigomanao/ADS_Project/actions/runs/46286438591) deployed the same images on the production VM (`[deploy:prod] live: 05a559a… (previous: 88d4785…)`).

**End of the test.** PR #79 reverted PR #78 (merge `1dae2c2`); Deploy run [46530955500](https://github.com/rodrigomanao/ADS_Project/actions/runs/46530955500) green in 43 s: `[deploy:dev] live: 1dae2c2… (previous: e3c99a5…)`, status `deploy/development` success. `1dae2c2` was not promoted.

**Set-up on GitHub (cannot be done from the repository files).**
- Environment `production`: *Deployment branches*: only `main` (done 2026-11-28), and the secrets `PROD_DB_PASSWORD`, `CORE_JWT_PRIVATE_KEY` (a key generated for production, never the development one) and `STAFF_SEED_ACCOUNTS` (production accounts only). The variable `METRO_JWT_PUBLIC_KEY` (the matching public key) is set for the services that verify tokens, as in `Team-Plan.md` section 6; the deployment passes it to `ticketing` and `notification`. Since U6 both environments also need the secret `RABBITMQ_PASSWORD` (password of the RabbitMQ user `metro`, a different random value per environment); without it `deploy.sh` stops before changing anything. The environment `development` holds the same names with its own values.
- Runner on the production VM with the label `metro-prod` (same steps as for `metro-dev`), Docker installed, and the VM reachable from the DEI network.

**Access from the DEI network (VPN).** The DEI network drops port 3000 from the VPN (checked 2026-11-28: `curl` to 3000 timed out, to 80 and 8080 answered). Until U6 the web was also published on port 80; since U6 port 80 belongs to the Nginx gateway (`infra/dev/gateway/nginx.conf`), and since 013 (2026-12-07) the site is `https://<vm>/` (port 80 redirects): `https://<vm>/api/ticketing/` and `https://<vm>/api/notification/` the services, and `core` answers only on the VM itself (`127.0.0.1:8080`, PR #105). Port 443 from the VPN answers; see HTTPS above. The deployment check still uses `localhost:3000` and `localhost:8080` on the VM. RabbitMQ, PostgreSQL, `ticketing` and `notification` publish no port.

**Known limits.** A job of any workflow that asks for the label `metro-prod` would run on that VM, so production trust depends on pull-request review and on the team's access; GitHub runner groups (organization repositories) would restrict this. The checks use `/health`, the web home page and the gateway only. The U6 change to `deploy.sh` (services that may be missing in an older version) was tested with the Docker test double (deploy, rollback to a version without `ticketing` and `notification`, rollback back, failed deploy with automatic return) and with `make up` on a Mac. On the development VM since 2026-12-01: merge of PR #81 (`ec73247`), CI published the four images (`core`, `ticketing`, `notification`, `web`), Deploy run [46547031894](https://github.com/rodrigomanao/ADS_Project/actions/runs/46547031894) green in 70 s (`[deploy:dev] live: ec73247… (previous: a35a583…)`, which `deploy.sh` prints only after all the checks above passed). On the VM afterwards (pasted by the student): the seven containers `gateway`, `web`, `ticketing`, `notification`, `rabbitmq`, `core` and `db` all `healthy`, the database container kept (up 3 days); `curl localhost/api/ticketing/health` and `curl localhost/api/notification/health` answered `{"status":"UP"}`. Production on 2026-12-01: *Promote to production* run [46552852531](https://github.com/rodrigomanao/ADS_Project/actions/runs/46552852531), green in 57 s, picked `90a9552` (newest commit that passed development: U6 plus the Dependabot PRs #82, #86 and #87 and PR #85, each deployed green on development first): `[deploy:prod] live: 90a9552… (previous: 1dae2c2…)`, so all the checks above passed on the production VM, with its own `RABBITMQ_PASSWORD`. #82 moved the deployment workflows to `actions/checkout` 7 and `docker/login-action` 4; the green deployments and the promotion are its test. Not yet: a rollback on a VM to the version before U6. Images are `linux/amd64` only. The script was tested with a Docker test double (first deploy, update, failed deploy with automatic return, rollback, rollback again), and on 2026-11-30 on the development VM (failed deploy with automatic return, rollback there and back; see above). Recovery on the production VM has not been exercised.
