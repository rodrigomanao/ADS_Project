# Implementation Plan: Milestone 2 CI/CD Pipeline Baseline

**Feature**: `002-ci-cd-pipeline` · [spec.md](spec.md)  
**Status**: US1-US4 implemented (first successful deploy to development on 2026-11-13; verification partial, see [tasks.md](tasks.md)).  
**Detailed operation**: [Documentation/Pipeline.md](../../../../Documentation/Pipeline.md) is the reference for jobs, security rules and permission tests; this plan records the design decisions.

## Summary

One GitHub Actions workflow (`.github/workflows/ci.yml`) verifies every pull request and push to `main`, builds a container image per component, publishes images tagged with the commit SHA from `main`, and (US3) deploys them to the development environment through a self-hosted runner. `main` is protected by a branch ruleset that requires the workflow's single `CI gate` status and code-owner review.

## Technical Context

| Aspect | Choice | Source |
|---|---|---|
| CI/CD service | GitHub Actions | Repository is on GitHub; PL8 |
| `core` | Spring Boot 4.1.1, Java 21, Maven (`mvnw`), Checkstyle 13.4.2 | `.ai/steering/tech-stack.md` |
| `web` | Next.js 16, TypeScript, ESLint, Vitest | `.ai/steering/tech-stack.md` |
| Images | Docker multi-stage, non-root, health check; GitHub Container Registry | Milestone 2; RNF-13, RNF-17 |
| Development environment | Docker Compose on a self-hosted runner machine | Project statement (self-hosted runner); machine decided (Q-07): DEI cloud VM `manao-vm01`, since 2026-11-16 |
| Database | One PostgreSQL container shared by all services | A-02 |

## Constitution Check

| Principle | Status |
|---|---|
| I. Traceability and evidence | Requirements traced to Milestone 2, PL8 and RNF-xx; every verification is labelled run / not run in `Pipeline.md` §9. Image tag = commit SHA. |
| II. Explicit boundaries | One build job and one image per component. **Tension**: the shared database (A-02) weakens data boundaries; mitigated by one owning service per table (`conventions.md`). |
| III. Verification before acceptance | One test per component only; enough for the pipeline, not for features. `core` and both images verified locally with `scripts/verify-local.sh`; not yet on GitHub. |
| IV. Security | PL8 rules enforced by the workflow guard; least-privilege token; no secrets except `GITHUB_TOKEN`. |
| V. Reproducible delivery | Containerized, versioned definitions. **Gap**: production gate and production environment are out of scope for this feature. |

## Design

### Jobs and gates (US1, US2, US4 — implemented)

```mermaid
flowchart LR
  PR[pull_request / push] --> G[Workflow guard]
  PR --> S[Secret scan]
  PR --> B[Backend matrix]
  PR --> F[Frontend]
  PR --> I[Image build]
  G & S & B & F & I --> CG[CI gate: required status]
  G & S & B & F & I -->|push to main only| P[Publish images :sha]
  P -->|US3| D[deploy: dev then prod, recreate, self-hosted runners]
```

### Deployment to development (US3 — design, not implemented)

- **New workflow file** `.github/workflows/deploy.yml`, triggered by `push` to `main` only (never `pull_request`), with `needs` on the publish step's success. A separate file keeps the self-hosted runner out of the CI workflow that pull requests run.
- **Job** `dev` of `deploy.yml` and job `promote` of `promote.yml` (D-07, D-08): `runs-on: [self-hosted, metro-dev]` / `[self-hosted, metro-prod]`, `environment: development` / `production` (deployment only from `main`). `dev` runs after every green CI run on `main` and writes the commit status `deploy/development`; `promote` is started by hand and accepts only a commit whose `deploy/development` status is success. Permissions: `contents: read, packages: read`, plus `statuses: write` (`dev`) or `statuses: read` (`promote`).
- **Definition** `infra/dev/compose.yaml`: services `db` (PostgreSQL, named volume), `core`, `web`; images referenced as `ghcr.io/<repo>/<component>:${IMAGE_TAG}`; database password from an environment secret, not from the repository.
- **Steps**: log in to GHCR with `GITHUB_TOKEN` → `IMAGE_TAG=<sha> docker compose pull && up -d` → poll `core` `/health` and the web page → on failure, redeploy the previous tag (stored in a file on the runner) and fail the job.
- **Runner hardening**: dedicated machine or VM; runner registered to this repository only, label `metro-dev`; Actions setting "require approval for fork pull requests" kept on.

## Decisions and Open Questions

| ID | Decision or question | Rationale |
|---|---|---|
| D-01 | One required status (`CI gate`) | Adding jobs does not require changing the ruleset. |
| D-02 | Components without code are skipped | Pipeline could exist before the code (FR-004). |
| D-03 | Publish only on `push` to `main` | Pull requests never get `packages: write` (FR-010). |
| D-04 | Deployment in a separate workflow | The self-hosted runner is never referenced by the workflow that pull requests run. |
| D-05 | Recovery by redeploying a previous SHA tag: re-run the last successful deploy run (manual, documented in `Pipeline.md` §8); automatic rollback inside the job is deferred to Milestone 3 | Satisfies RNF-15's "rollback or equivalent recovery"; immutable SHA tags make any past version redeployable. Accepted 2026-11-13. |
| D-06 | `deploy.yml` is triggered by `workflow_run` of the CI workflow (only `conclusion == 'success'`, `event == 'push'`, `branches: [main]`) instead of `push` plus a 10-minute wait for the images | Suggested by the lecturer. Removes the race with the image publish job: a green CI run implies the images exist. Safe because the run never involves PR code or forks; the Workflow guard allows `workflow_run` only in this file and only with those conditions. Accepted 2026-11-17. |
| D-07 | Deployment strategy **recreate**: on each VM `deploy.sh` replaces core and web with the new images (`docker compose up --wait`), checks them, and starts the previous version again automatically if they are unhealthy; a manual rollback workflow runs the previous version. Production is a second VM, deployed by a second job of the same workflow once the development deployment is healthy (continuous deployment: the human approval is the pull-request review; environment required reviewers are not available for private repositories on our plan), with the same images as development; both VMs use `infra/dev/compose.yaml` as projects `metro-dev` / `metro-prod` | The lecturer asked for automatic deployment, not a specific strategy. Recreate keeps the deployment simple (no proxy, one copy of the application per VM) at the cost of a few seconds of downtime per deployment; RNF-15 recovery without a rebuild and promotion of one tested artifact (RNF-13, RNF-14, RNF-17). Blue/green was implemented first and dropped on 2026-11-28 for simplicity. Details in `Pipeline.md` section 11. Accepted 2026-11-28. |
| D-08 | Production is no longer deployed automatically. `deploy.yml` deploys to development only and marks the commit with the status `deploy/development`; a person promotes to production with the manual workflow `promote.yml`, which deploys the same SHA-tagged images and accepts only a commit on `main` that passed development (`.github/scripts/promote-pick.sh`). Replaces the automatic `prod` job of D-07; the recreate strategy, automatic return to the previous version and the rollback workflow are unchanged. | Asked by the student on 2026-11-29: tests passing does not prove a version is fit for production, so the team checks it on the development VM first. Environment required reviewers would do this in one workflow but are not available for private repositories on our plan. Continuous delivery to production, continuous deployment to development. Accepted by the student 2026-11-29; to be confirmed by the team. |
| Q-07 | Development machine | **Resolved**: first a team member's MacBook (2026-11-13, runner on demand), then the DEI cloud VM `manao-vm01` (2026-11-16, runner installed as a service; allocation expires 2027-02-01). |
| Q-09 | Where the database password lives | Decided by the student (2026-11-10): `DEV_DB_PASSWORD` secret in the `development` environment. Team to confirm. |

### Q-07 and Q-09 (proposed by the AI on 2026-11-10; accepted by the student on 2026-11-13; Q-07 carried out on a DEI VM on 2026-11-16)

- **Q-07, development machine:** a Linux virtual machine that stays on (a DEI/university VM if the course provides one; otherwise a small cloud VM), with Docker and the self-hosted runner. Reason: deployments must work whenever someone merges, and a runner executes pipeline code on the machine, so it should not be a personal laptop with personal data. **Outcome:** the fallback (a member's laptop) was used for the first deployments on 2026-11-13; the DEI VM `manao-vm01` was approved on 2026-11-16 and now hosts the runner as a service.
- **Q-09, database password:** a secret named `DEV_DB_PASSWORD` in the GitHub environment `development`, passed to `docker compose` by the deployment job as an environment variable. The repository holds no value for it: `compose.yaml` refuses to start without it. Reason: the value is never in Git, only deployments from `main` can read it, and it can be rotated in one place.
