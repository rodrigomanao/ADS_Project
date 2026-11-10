# CI Pipeline and Repository Security (PL8)

**Status:** initial version, pending team review. Spec Kit feature: [002-ci-cd-pipeline](../specs/002-ci-cd-pipeline/spec.md). Related requirements: RNF-11 (security), RNF-12 (automated validation), RNF-13 (automated deployment), RNF-17 (traceability).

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

Not included yet: deployment to the development environment (RNF-13/15, blocked by Q-07), static analysis for the Java services (Checkstyle, SpotBugs, Sonar), coverage and mutation tests, CodeQL, and end-to-end tests. They should be added as extra jobs listed in `needs` of the CI gate.

`.github/dependabot.yml` opens weekly pull requests to update the pinned action versions; they go through the same review.

## 2. Part 1: is the repository susceptible to pwn requests?

**What a pwn request is** (GitHub Security Lab): a workflow triggered by `pull_request_target` (or `workflow_run`) runs with the *base* repository's secrets and a read/write token, but then checks out and builds code from the pull request. A fork can then run arbitrary code with those privileges, for example to steal secrets or push to the repository. Script injection is a related risk: PR titles, branch names or comment text pasted into `run:` blocks become shell code.

**Assessment.** Before this exercise the repository had no workflows (`.github/` only held the Spec Kit skills, and it was even excluded by `.gitignore`), so there was no pwn-request exposure. The risk would have appeared with the first workflow added carelessly. The new pipeline is built so that it is not susceptible:

| Risk | Mitigation in this repository |
|---|---|
| Privileged trigger on untrusted code | Only `pull_request` and `push` are used. For `pull_request`, GitHub gives fork PRs a read-only token and no secrets. |
| Dangerous trigger added later | *Workflow guard* fails the build if `pull_request_target` or `workflow_run` appears. |
| Over-privileged token | Top-level `permissions: contents: read`; only *Secret scan* adds `pull-requests: read`. The guard requires a `permissions:` block in every workflow. |
| Token left in git config for later steps | `actions/checkout` uses `persist-credentials: false`. |
| Script injection | No `${{ github.event.* }}` text is used in shell code. The only expression in a `run` context is a matrix value, passed through `env:` and quoted. The guard rejects the usual untrusted fields (PR title/body/head ref, issue and comment text, commit message). |
| Compromised or retagged third-party action | Actions are pinned to full commit SHAs (the tag is kept in a comment); Dependabot proposes updates. The guard rejects unpinned actions. |
| Malicious dependency install scripts | `npm ci --ignore-scripts`. |
| Secrets exposed | The pipeline uses no secrets except the automatic `GITHUB_TOKEN`. When deployment is added, secrets must go in *environments* with required reviewers, and deployment jobs must not run on pull requests from forks. |
| Someone changes the workflow in a PR to weaken it | Workflow files, scripts and CODEOWNERS are code-owned (section 4), and a PR that changes them still needs a code-owner review before merging. |

Limitation: the guard is a text check, not a full parser. It is a safety net for review, not a replacement for it.

## 3. Rules enforced by the Workflow guard

1. No `pull_request_target` or `workflow_run` triggers.
2. Every workflow declares top-level `permissions:`.
3. Every external `uses:` is pinned to a 40-character commit SHA.
4. No untrusted PR/issue text inside expressions.

## 4. Part 2: roles, code owners and review process

### Roles (proposal, to be confirmed by the team)

The assignment of people to roles below is inferred from the commit history and is **not** a team decision yet. Change [`CODEOWNERS`](../.github/CODEOWNERS) if the roles differ.

| Role | Members | Owns |
|---|---|---|
| Backend | @hramos08, @Paulo71092 | `/Backend/` |
| Frontend | @Paulo71092, @hramos08 | `/Frontend/` |
| Requirements and documentation | @Gmoreira346, @rodrigomanao | `/Documentation/`, `/specs/`, `/.ai/`, `/.specify/`, default `*` |
| DevOps and security | @rodrigomanao, @Gmoreira346 | `/.github/` (workflows, scripts, CODEOWNERS), `/.gitignore` |

Every path has **two** owners. GitHub does not let a pull request author approve their own PR, so with a single owner that person's changes would be unmergeable (or would require an administrator bypass). The workflow files and CODEOWNERS are owned by a different person than the one who normally edits them where possible, giving the independent review the exercise asks for.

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
| T1 | Push a commit directly to `main`. | Rejected: changes must be made through a pull request. | _not run_ |
| T2 | Open a PR that edits `.github/workflows/ci.yml`; author approves own PR. | Merge blocked: code-owner review required, author's approval does not count. | _not run_ |
| T3 | Same PR approved by a user who is not a code owner of `/.github/`. | Merge still blocked. | _not run_ |
| T4 | Same PR approved by `@rodrigomanao` or `@Gmoreira346` (not the author), CI gate green. | Merge allowed. | _not run_ |
| T5 | PR that edits `.github/CODEOWNERS` approved by a backend-only owner. | Merge blocked. | _not run_ |
| T6 | PR that adds a workflow using `pull_request_target`. | *Workflow guard* fails, so *CI gate* fails and the merge is blocked. | _not run_ |
| T7 | PR that adds `uses: actions/checkout@v4` (unpinned). | *Workflow guard* fails. | _not run_ |
| T8 | PR that commits a fake secret. | *Secret scan* fails. | _not run_ |
| T9 | Push a new commit after approval. | Approval dismissed; a new review is needed. | _not run_ |
| T10 | Force push to `main`, delete `main`. | Rejected. | _not run_ |

The guard script (T6, T7) was checked locally against a deliberately bad workflow and reported all four violations; the workflow YAML parses; and `build-component.sh` prints its "no manifest yet" notice for the current components. The GitHub behaviour (T1–T5, T8–T10) is untested.

## 7. How to add things later

- **New job:** add it to `ci.yml`, pin its actions by SHA, give it the minimum `permissions`, and add it to the `needs` list of `ci-gate`.
- **New component:** add its directory to the matrix and to `CODEOWNERS`.
- **Deployment:** use a separate workflow triggered from `main` only, with a protected *environment*, never from `pull_request`.

## 8. Gap against the project statement (Milestone 2, 17 November)

| Milestone 2 requirement | Status |
|---|---|
| Project built automatically from the repository | Done for `core` and `web`; `ticketing` and `notification` are skipped (no code). Not yet run on GitHub. |
| Automated tests run in the pipeline | One test per component (JUnit 5 in `core`, Vitest in `web`). No integration or end-to-end tests yet. |
| Basic code quality checks | Checkstyle (`core`), ESLint (`web`), secret scan, workflow guard, ShellCheck. |
| Application containerized | Dockerfiles for `core` and `web`. Not built yet: Docker Hub was unreachable where the code was written (see section 9). |
| Successful run produces a deployable, versioned artifact | Images published to GHCR from `main`, tagged with the commit SHA. Untested. |
| Automatic deployment to the development environment | **Missing, blocked by Q-07.** Needs a development machine with Docker and a self-hosted runner, a `compose.yaml` (core, web and the single shared PostgreSQL database), and a `deploy-dev` job. |

Security note for the missing deployment job: a self-hosted runner must never execute pull requests from forks. The deployment job must run only on `push` to `main`, in a protected `development` environment, and the runner must be dedicated to this repository.

Other known gaps: `mvnw` is a small team-written wrapper (no `mvnw.cmd` for Windows yet); it can be replaced by the official one with `mvn wrapper:wrapper -Dtype=only-script` on a machine with Maven. Dependabot only updates GitHub Actions, not npm or Maven dependencies. Base images are pinned by tag, not by digest.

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
| Jobs on GitHub, image push, code-owner enforcement | Untested. **The first CI run on GitHub is the real test for `core` and the images.** |

To check `core` and both images before pushing, run `bash scripts/verify-local.sh` on a machine with Docker (tasks T008 and T010 of [spec 002](../specs/002-ci-cd-pipeline/tasks.md)).
