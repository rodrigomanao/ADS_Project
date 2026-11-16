# Feature Specification: Milestone 2 CI/CD Pipeline Baseline

**Feature Branch**: `002-ci-cd-pipeline` (feature identifier; no Git branch has been created)  
**Created**: 2026-11-10  
**Status**: Draft for team review. Written **after** part of the work (PR-2026-11-10-01 to -04) to bring it into the Spec Kit flow; the remaining work (deployment) is specified here before implementation.  
**Input**: Milestone 2 list in the project statement; PL8 exercise sheet (pwn requests, code owners, review enforcement); `Documentation/Pipeline.md`.

## Scope and Source

- **Goal**: every change to `main` is built, tested, quality-checked and packaged automatically, the resulting version is deployed to the development environment, and no one can change `main` or the pipeline without an independent review.
- **Source in the project statement**: Milestone 2 (17 November): automatic build, automated tests, basic code quality checks, containerized application, deployable version from a successful run, deployment to the development environment. CI/CDE/CD section: versioned artifacts and traceability between source, artifact and deployed version. Deployment section: development environment with a self-hosted runner.
- **Source in PL8**: no pwn requests; code owners for relevant paths, including workflows and `CODEOWNERS`; a forbidden action by someone without permission is refused.
- **Traceability**: RNF-11, RNF-12, RNF-13, RNF-14, RNF-15, RNF-17 in [Structure.md](../../../../Documentation/Structure.md).
- **Out of scope**: production deployment and its gate, deployment strategy (blue-green, canary), integration and end-to-end tests, business features, and the `ticketing` and `notification` services.

## User Scenarios & Testing

Actors: **developer** (team member opening a pull request), **reviewer** (code owner), **outsider** (anyone without write access, including forks).

### User Story 1 — Every change is verified automatically (P1)

As a developer, I want each pull request and each push to `main` to be built, tested and quality-checked, so that broken changes are visible before they are merged.

**Why this priority**: it is the base of every other story and the first Milestone 2 item.

**Independent test**: open a pull request with a failing test, then one with a style violation, and check that the required status fails in both; fix them and check that it passes.

**Acceptance scenarios**:

1. **Given** a pull request to `main`, **when** it is opened or updated, **then** every component with code is built, its tests run and its quality checks run, and a single required status reports the result. [FR-001, FR-002, FR-003]
2. **Given** a component whose test fails or whose code violates the agreed style rules, **when** the pipeline runs, **then** the required status fails. [FR-002, FR-003]
3. **Given** a component that has no code yet, **when** the pipeline runs, **then** it is reported as skipped and does not make the required status fail. [FR-004]

### User Story 2 — A successful run produces a traceable, deployable version (P1)

As the team, we want every successful run on `main` to produce container images identified by the commit, so that we always know which code is running.

**Why this priority**: Milestone 2 requires a deployable version; RNF-17 requires traceability.

**Independent test**: after a merge, find the published image tag and check that it equals the merge commit SHA and that the image carries the source revision as metadata.

**Acceptance scenarios**:

1. **Given** a push to `main` with all checks passing, **when** the pipeline finishes, **then** each component with a container definition has an image published and tagged with the full commit SHA. [FR-005, FR-006]
2. **Given** a pull request, **when** the pipeline runs, **then** images are built but not published. [FR-005, FR-010]

### User Story 3 — The verified version reaches the development environment (P2)

As the team, we want the version produced by `main` to be deployed automatically to the development environment and checked after deployment, so that we can demonstrate and test the running system.

**Why this priority**: last Milestone 2 item; it depends on US2 and on decision Q-07 (resolved: DEI VM `manao-vm01`).

**Independent test**: merge a change, wait for the pipeline, and check that the development environment runs the images tagged with that commit and that its health endpoints answer.

**Acceptance scenarios**:

1. **Given** a successful run on `main`, **when** deployment runs, **then** the development environment runs the images of that commit, together with the single shared database. [FR-007]
2. **Given** a deployment whose health check fails, **when** the check runs, **then** the deployment is reported as failed and the previously running version can be restored by redeploying its SHA tag (automatically, or by re-running the last successful deployment — D-05 in `plan.md`). [FR-008]
3. **Given** a pull request from a fork, **when** the pipeline runs, **then** no job runs on the development environment's runner. [FR-010]

### User Story 4 — The pipeline and `main` cannot be changed without review (P1)

As a reviewer, I want changes to `main`, to the workflows and to `CODEOWNERS` to require approval from a code owner who is not the author, so that nobody can weaken the pipeline alone.

**Why this priority**: required by PL8; it protects every other story.

**Independent test**: run the permission tests T1–T10 of `Documentation/Pipeline.md` section 6.

**Acceptance scenarios**:

1. **Given** any member, **when** they push directly to `main`, **then** the push is refused. [FR-009]
2. **Given** a pull request that changes a workflow or `CODEOWNERS`, **when** only the author or a non-owner approves it, **then** it cannot be merged. [FR-009]
3. **Given** a pull request that adds a privileged trigger, an unpinned third-party action or untrusted text in a shell command, **when** the pipeline runs, **then** the required status fails. [FR-010]

### Edge Cases

- New commits pushed after an approval invalidate the approval.
- The development machine is offline when deployment runs: the deployment job waits or fails visibly; it must not be reported as successful.
- A secret committed by mistake makes the required status fail.

## Requirements

### Functional Requirements

- **FR-001**: The pipeline must run on every pull request to `main` and every push to `main`. [Milestone 2]
- **FR-002**: Every component with code must be built and its automated tests run. [Milestone 2; RNF-12]
- **FR-003**: Basic quality checks (style or lint rules per component, secret scan) must run and fail the pipeline on violation. [Milestone 2; RNF-11, RNF-12]
- **FR-004**: Components without code must not fail the pipeline. [team decision, PR-2026-11-10-01]
- **FR-005**: Each component with code must have a container definition, built in every run. [Milestone 2; RNF-13]
- **FR-006**: Runs on `main` must publish versioned images identified by the commit. [Milestone 2; RNF-17]
- **FR-007**: Runs on `main` must deploy the published version to the development environment. [Milestone 2; RNF-13]
- **FR-008**: A deployment must be validated after it runs and recoverable when the validation fails. [RNF-15]
- **FR-009**: `main` must only change through reviewed pull requests, with code-owner approval for owned paths, including workflows and `CODEOWNERS`. [PL8]
- **FR-010**: Untrusted code (pull requests, forks) must never run with write permissions, secrets, or on the self-hosted runner. [PL8; RNF-11]

### Key Entities

- **Component**: an independently built unit (`core`, `web`; later `ticketing`, `notification`).
- **Image**: a container image of a component, identified by the commit SHA.
- **Environment**: the development environment (this feature) and, later, production.

## Success Criteria

- **SC-001**: 100% of runs on pull requests report one required status that fails whenever a test, quality check, secret scan or workflow rule fails. [FR-001–FR-003, FR-010]
- **SC-002**: For every successful run on `main`, the published image tags equal the commit SHA. [FR-006]
- **SC-003**: For every successful run on `main`, the development environment runs that commit's images and its health endpoints answer, without manual steps. [FR-007, FR-008]
- **SC-004**: All permission tests T1–T10 in `Pipeline.md` give the expected result. [FR-009]

## Assumptions and Open Questions

- **A-01 — Two components first**: only `core` and `web` get code for Milestone 2; the others follow. Team decision recorded in PR-2026-11-10-04.
- **A-02 — One shared database**: the development environment runs one PostgreSQL instance for all services. Team decision, 2026-11-10 (`.ai/steering/tech-stack.md`).
- **Q-07 — Development machine (resolved 2026-11-16: DEI VM `manao-vm01`)**: which machine hosts the development environment and the self-hosted runner. It must have Docker, be reachable when the pipeline runs, and be dedicated to this repository.
