# Project prompt log

This file records the prompts used in AI-assisted work across the project, in the order in which they are logged. Each entry identifies the date, purpose, prompt text, affected artifacts, and human review. Add new entries at the end without changing existing identifiers.

**Note on PL6:** The prompts below were **retrospectively normalized** on 2026-10-27 from the instructions and decisions in this conversation. Their wording is more formal and combines related messages; **they were not submitted verbatim as single prompts**. The dates shown are registration dates because the dates of all the original messages were not established. The exact model used in earlier interactions was not confirmed. Keep the original conversation as well if a complete audit of the exchanges is required.

## PL6 — RF-02: consult ordered stops

### PR-2026-10-27-01 — Specify the feature

- **Date recorded:** 2026-10-27
- **Tool:** Codex with GitHub Spec Kit 1.0.12 project structure; exact model not confirmed
- **Context:** official project statement, p. 7; PL6 exercise sheet; `Documentation/Structure.md`; `.ai/steering/`; initial RF-02 draft

**Prompt:**

> Analyze RF-02 as a bounded feature for PL6. Create the specification in Spec Kit format, in English. Identify the actor, input, output, dependencies, requirements, and verifiable acceptance scenarios. Distinguish requirements stated in the project brief from team decisions and assumptions. For this first version, assume one stop sequence per line, with no directions or route variants. Compare the revised specification with the initial draft, and do not introduce business rules without a source.

**Effect:** Created [spec.md](../.ai/sdd/specs/001-consulta-paragens-ordenadas/spec.md) and retained the [initial draft](../.ai/sdd/specs/001-consulta-paragens-ordenadas/drafts/pre-migration-requirements.md). A-01 was identified as an assumption and D-01 as a proposed interaction.

**Human review and intervention:** The user selected RF-02, chose the Spec Kit workflow from `MoreiraBranch`, and specified the assumption that lines have no variants. The initial request for European Portuguese documentation was later superseded by a request for English project files. Final team approval of A-01 and D-01 is still pending.

### PR-2026-10-27-02 — Produce the preliminary plan

- **Date recorded:** 2026-10-27
- **Tool:** Codex with GitHub Spec Kit 1.0.12 project structure; exact model not confirmed
- **Context:** [spec.md](../.ai/sdd/specs/001-consulta-paragens-ordenadas/spec.md), `Documentation/Structure.md`, `.ai/steering/`, and the PL6 exercise sheet

**Prompt:**

> Produce a preliminary technical plan for RF-02 only. Identify the components involved, the data needed to preserve stop order, the interaction between the user interface and the central service, relevant failure cases, and outstanding decisions. Use the structure and technologies proposed in the project's context files, identifying them as technical choices. Do not involve components that have no role in this consultation, and do not implement code.

**Effect:** Created [plan.md](../.ai/sdd/specs/001-consulta-paragens-ordenadas/plan.md), covering the `core` service's responsibility, the association between a line, a stop, and its position, the interaction with the web application, and open questions Q-01 and Q-02.

**Human review and intervention:** The plan was checked against RF-02, RNF-07, and the project context files. The source of the network data and the exact API contract are still undecided.

### PR-2026-10-27-03 — Break down the work for PL7

- **Date recorded:** 2026-10-27
- **Text status:** retrospectively normalized prompt
- **Tool:** Codex with GitHub Spec Kit 1.0.12 project structure; exact model not confirmed
- **Context:** [spec.md](../.ai/sdd/specs/001-consulta-paragens-ordenadas/spec.md), [plan.md](../.ai/sdd/specs/001-consulta-paragens-ordenadas/plan.md), and the PL6 exercise sheet

**Prompt:**

> Break RF-02 down into implementation and validation tasks for PL7. Give each task an identifier, repository area, dependencies, covered requirements, and an observable completion condition. Include tests derived from the acceptance scenarios. Mark tasks blocked by pending decisions. During PL6, limit the work to planning: do not carry out the tasks or run tests for the feature.

**Effect:** Created [tasks.md](../.ai/sdd/specs/001-consulta-paragens-ordenadas/tasks.md), with T001–T010, dependencies, and coverage of FR-001/FR-002 and SC-001/SC-002.

**Human review and intervention:** The tasks were compared with the specification and plan. A-01 and D-01 still need confirmation before implementation.

### PR-2026-10-27-04 — Review and trace the specification

- **Date recorded:** 2026-10-27
- **Tool:** Codex with GitHub Spec Kit 1.0.12 project structure; exact model not confirmed
- **Context:** official project statement, PL6 exercise sheet, `.ai/steering/` files, [spec.md](../.ai/sdd/specs/001-consulta-paragens-ordenadas/spec.md), [plan.md](../.ai/sdd/specs/001-consulta-paragens-ordenadas/plan.md), and [tasks.md](../.ai/sdd/specs/001-consulta-paragens-ordenadas/tasks.md)

**Prompt:**

> Review the consistency of the RF-02 artifacts. Identify requirements without a source, ambiguities, scenarios that are difficult to test, design gaps, and tasks without traceability. For each relevant finding, record the decision and its justification. Build a matrix linking each source or assumption to a requirement, design element, task, and acceptance criterion. Derive three test scenarios for FR-001 without adding new rules. Record how AI was used and distinguish matters that still require human approval.

**Effect:** Created [review.md](../.ai/sdd/specs/001-consulta-paragens-ordenadas/review.md), with findings, decisions, a traceability matrix, and a testability challenge.

**Human review and intervention:** The findings were checked against the artifacts and the project statement. Final team review is pending; no feature tests were run.

## PL8 — Initial CI pipeline and repository security

### PR-2026-11-10-01 — Implement the initial pipeline following PL8

- **Date recorded:** 2026-11-10
- **Text status:** verbatim (original Portuguese, as submitted)
- **Tool:** Claude (Sonnet 5.5) in the Claude desktop app, working on the local repository
- **Context:** PL8 exercise sheet (`pl8-v1.0.pdf`), the repository files, `.ai/steering/`, `Documentation/Structure.md`

**Prompt:**

> Implementa uma pipeline inicial e documenta o funcionamento do mesmo. Guia te pela ficha 8 para ter em conta a parte de segurança da pipeline.
> És um estudante universitario.
>
> Regista depois este prompt nos prompt.md

**Effect:** Created [ci.yml](../.github/workflows/ci.yml), [check-workflows.sh](../.github/scripts/check-workflows.sh), [build-component.sh](../.github/scripts/build-component.sh), [CODEOWNERS](../.github/CODEOWNERS), [main-protection.json](../.github/rulesets/main-protection.json), [dependabot.yml](../.github/dependabot.yml) and [Pipeline.md](Pipeline.md). Replaced `/.github/` with `/.github/skills/` in `.gitignore` so the workflows can be committed, and linked Pipeline.md from the README. The prompt asked for `prompt.md`; no such file exists, so the entry was added to this project-wide log instead.

**Human review and intervention:** Pending. The team must confirm the roles and owners in CODEOWNERS (inferred from commit history), import the ruleset, change the Actions settings, and run the permission tests in Pipeline.md section 6. Nothing was run on GitHub, and nothing was committed.

### PR-2026-11-10-02 — Structured prompt to complete the PL8 pipeline

- **Date recorded:** 2026-11-10
- **Text status:** structured rewrite following the course's prompt pattern (role, task, constraints, output, success criteria, example). It was written after PR-2026-11-10-01 and then **submitted verbatim** by the student on 2026-11-10 to continue the same task. The text below is the exact submission.
- **Tool:** Claude (Sonnet 5.5) in the Claude desktop app
- **Context:** PL8 exercise sheet, project statement (Milestone 2 and the CI/CDE/CD section), `Documentation/Structure.md`, `.ai/steering/`

**Prompt:**

> Role. You are a DevOps engineer on a university team building MetroIsJustABus, a distributed urban-bus system (Next.js web app, Spring Boot services `core`, `ticketing` and `notification`, PostgreSQL, RabbitMQ). The team has four members on GitHub and a repository that currently has no code, only READMEs and specifications.
>
> Task. Implement the initial GitHub Actions CI pipeline and document how it works. Follow the PL8 exercise sheet for the security part: (1) assess and prevent pwn requests; (2) define code owners based on the team roles, including workflow files and `CODEOWNERS` itself; (3) enforce review so that someone without permission cannot perform a forbidden action. Cover the Milestone 2 baseline from the project statement: automatic build, automated tests, basic code quality checks, containerization, a versioned deployable artifact, and deployment to the development environment.
>
> Constraints. Use only `pull_request` and `push` triggers, never `pull_request_target` or `workflow_run`. Use the minimum `permissions`, pin third-party actions to commit SHAs, and keep untrusted text out of shell code. Do not invent roles, infrastructure or business rules: where the team has not decided (for example, open question Q-07), say so and ask. The pipeline must not fail only because a component has no code yet. Write project files in English. Do not claim that anything works on GitHub unless it was actually run there.
>
> Output. Workflow and helper scripts under `.github/`, a `CODEOWNERS` file, an importable branch ruleset, and `Documentation/Pipeline.md` (jobs, security decisions, review process, permission tests with expected results, gaps against the project statement). Add the prompt to `Documentation/Registo-de-Prompts.md`. Do not commit.
>
> Success criteria. The workflow YAML parses; the guard script rejects a deliberately unsafe workflow; every path in `CODEOWNERS` has two owners; every claim in the documentation is labelled as tested or untested; and the document lists what is still missing for Milestone 2.
>
> Example. “Risk: privileged trigger on untrusted code. Mitigation: only `pull_request`; the guard job fails the build if `pull_request_target` appears. Status: checked locally, not yet on GitHub.”

**Effect:** Compared the earlier result with the success criteria and the project statement (Milestone 2). Added [build-image.sh](../.github/scripts/build-image.sh) and the `Image` and `Publish` jobs to [ci.yml](../.github/workflows/ci.yml), ShellCheck on the helper scripts, and sections 8 (gaps) and 9 (verification status) in [Pipeline.md](Pipeline.md). Did not write Dockerfiles (no code yet) or a development deployment job (Q-07 undecided).

**Human review and intervention:** The student wrote this version after reading the prompt-pattern slide. The roles and people it refers to still need team confirmation, and the Q-07 decision (development environment and self-hosted runner) is still needed.

### PR-2026-11-10-03 — Switch to a single shared database

- **Date recorded:** 2026-11-10
- **Text status:** verbatim (original Portuguese, as submitted)
- **Tool:** Claude (Opus 5.5) in the Claude desktop app
- **Context:** `.ai/steering/tech-stack.md`, `.ai/steering/conventions.md`, RF-02 plan

**Prompt:**

> atualiza isso so uma DB para tudo

**Effect:** Replaced database-per-service with one shared PostgreSQL database in [tech-stack.md](../.ai/steering/tech-stack.md) (new section "Why one shared database?" with the accepted trade-offs) and [conventions.md](../.ai/steering/conventions.md) (single owning service per table). Updated the storage row in the RF-02 [plan.md](../.ai/sdd/specs/001-consulta-paragens-ordenadas/plan.md).

**Human review and intervention:** The decision was made by the team; the rationale written in tech-stack.md (less infrastructure, cross-table transactions) was proposed by the AI and must be confirmed. Schema separation and per-service credentials are still undecided.

### PR-2026-11-10-04 — Minimum code for the Milestone 2 pipeline

- **Date recorded:** 2026-11-10
- **Text status:** verbatim (structured prompt written with the AI's help in the previous exchange, then submitted unchanged by the student)
- **Tool:** Claude (Opus 5.5) in the Claude desktop app
- **Context:** `.ai/steering/`, `Documentation/Pipeline.md`, `.github/workflows/ci.yml` and its helper scripts

**Prompt:**

> Role. You are a software engineer on a university team building MetroIsJustABus, a distributed urban-bus system. The repository already has a GitHub Actions CI pipeline (.github/workflows/ci.yml) that builds each component with .github/scripts/build-component.sh and builds container images with .github/scripts/build-image.sh, but the components contain only READMEs. Read .ai/steering/ (tech stack, conventions) and Documentation/Pipeline.md before starting.
>
> Task. Create the minimum code needed for the Milestone 2 pipeline to build, test, check quality and containerize something real. Only two components:
> (1) Backend/services/core: a Spring Boot (Java 21, Maven wrapper) service with a GET /health endpoint returning {"status":"UP"}, and one JUnit 5 test for it.
> (2) Frontend/apps/web: a Next.js + TypeScript app with one page showing "MetroIsJustABus", one test (Vitest), and ESLint.
> Each component gets a Dockerfile in its own folder (multi-stage, non-root user, small runtime image).
>
> Constraints. Do not implement business features (lines, stops, tickets) or any database access yet: the team decided on one shared PostgreSQL database, but it is not needed for this step. Leave ticketing and notification untouched. The code must work with the existing scripts without changing the workflow: core is built with ./mvnw verify, web with npm ci --ignore-scripts, npm run lint, npm test and npm run build, and each image from the Dockerfile in the component folder. Include Checkstyle in the Maven build so style violations fail mvn verify. Commit package-lock.json and the Maven wrapper files. No secrets, no hard-coded environment values. Write code and docs in English. Do not commit or push.
>
> Output. The two components, their Dockerfiles, a short README in each explaining how to build, test and run it locally, and an updated Documentation/Pipeline.md (section 8 gaps and section 9 verification status). Add this prompt verbatim to Documentation/Registo-de-Prompts.md.
>
> Success criteria. ./mvnw verify passes in core (tests and Checkstyle); npm run lint, npm test and npm run build pass in web; docker build succeeds for both Dockerfiles; running the core container answers /health with {"status":"UP"}. For every criterion, say whether you actually ran it or could not run it, and why. List what is still missing for Milestone 2 (development environment, self-hosted runner, deployment).
>
> Example. "core: ./mvnw verify — ran locally, 1 test passed, 0 Checkstyle violations. docker build — not run, Docker not available on this machine."

**Effect:** Created the `core` skeleton in `Backend/services/core` (Spring Boot 4.1.1, `GET /health`, one `@WebMvcTest`, Checkstyle in the `validate` phase, `mvnw`, Dockerfile, README) and the `web` skeleton in `Frontend/apps/web` (Next.js 16.4.6, one page, one Vitest test, ESLint, `package-lock.json`, Dockerfile, README). Updated sections 1, 4, 8 and 9 of [Pipeline.md](Pipeline.md). Workflow and scripts unchanged.

**Verification (from Pipeline.md section 9):** web: `npm ci --ignore-scripts`, lint, typecheck, test and build ran and passed; lint was also shown to fail on a deliberate violation. core: `./mvnw verify` **not run**, because Maven Central was blocked by the network policy; the `mvnw` script was tested with a fake archive. `docker build` and the `/health` check on the container **not run**, because Docker Hub was blocked. The first CI run on GitHub is the real test of `core` and the images.

**Human review and intervention:** Pending. The student must check the first CI run on GitHub and fix `core` if it fails. The `mvnw` script was written by the AI instead of generated by the official Maven Wrapper plugin; it should be reviewed or replaced. Q-07 (development environment and self-hosted runner) is still open.

### PR-2026-11-10-05 — Use Spec Kit and Docker

- **Date recorded:** 2026-11-10
- **Text status:** verbatim (original Portuguese, as submitted)
- **Tool:** Claude (Opus 5.5) in the Claude desktop app; Spec Kit 1.0.12 script `create-new-feature.sh`
- **Context:** `.specify/` templates and constitution, spec 001 as a format example, `Documentation/Pipeline.md`, project statement (Milestone 2)

**Prompt:**

> ja tenho o docker ligado usa o speck kit tmb

**Effect:** Created feature `002-ci-cd-pipeline` with the Spec Kit script and filled [spec.md](../.ai/sdd/specs/002-ci-cd-pipeline/spec.md) (4 user stories, FR-001–FR-010, SC-001–SC-004), [plan.md](../.ai/sdd/specs/002-ci-cd-pipeline/plan.md) (constitution check, design of the development deployment) and [tasks.md](../.ai/sdd/specs/002-ci-cd-pipeline/tasks.md) (T001–T018 with verified status), plus the quality checklist; linked it from `.ai/sdd/specs/README.md` and `Pipeline.md`. Added [scripts/verify-local.sh](../scripts/verify-local.sh) to run `./mvnw verify`, both `docker build`s and the `/health` check on a machine with Docker. The AI could not use the student's Docker: its shell runs in a separate VM without access to Docker Desktop.

**Human review and intervention:** The spec is partly retrospective (US1, US2, US4 implemented before it); this is stated in the spec and the checklist. The student must run `scripts/verify-local.sh` and report the result; the team must approve the spec and answer Q-07 and Q-09.

### PR-2026-11-10-06 — Read `.ai/` and simplify the Java packages

- **Date recorded:** 2026-11-10
- **Text status:** verbatim (original Portuguese, as submitted)
- **Tool:** Claude (Opus 5.5) in the Claude desktop app
- **Context:** all files in `.ai/steering/`, `Backend/services/core`

**Prompt:**

> E viste a pasta .ai? isso tmb é importnate o que está Aí. Also tens muitas pastas é um absurdo isso e muito pt/uc/dei/metro.

**Effect:** Read `principles.md` and `product.md`, which had not been read before (only `tech-stack.md` and `conventions.md` had). No conflict with the work done; principle 12 (prefer simple) supports the change below, and principles 6, 10 and 11 support keeping unverified items marked as such. Changed the `core` package from `pt.uc.dei.metro.core(.health)` to `metro.core` (all classes in one package; `groupId` `metro`), deleted the old empty folders and the stale `target/`. Recorded the student's first `verify-local.sh` result in `tasks.md` (T008) and `Pipeline.md` section 9.

**Human review and intervention:** The student pointed out both issues: the AI had not read the whole `.ai/` folder before working, and the package structure was unnecessarily deep. `scripts/verify-local.sh` must be rerun with the new package.

### PR-2026-11-10-07 — Result of `scripts/verify-local.sh`

- **Date recorded:** 2026-11-10
- **Text status:** the student attached the terminal output of `bash scripts/verify-local.sh` without further text
- **Tool:** Claude (Opus 5.5) in the Claude desktop app
- **Context:** terminal output from the student's Mac (macOS, Apple M4 Pro, Docker Desktop)

**Prompt:** *(attachment only: terminal output)*

**Effect:** Recorded the evidence in [tasks.md](../.ai/sdd/specs/002-ci-cd-pipeline/tasks.md) (T008, T010) and [Pipeline.md](Pipeline.md) section 9: `./mvnw verify` BUILD SUCCESS (0 Checkstyle violations, 1 test), both `docker build`s finished, `/health` returned `{"status":"UP"}`, `PASS`.

**Human review and intervention:** The student ran the verification the AI could not run. The first run used the package name from before PR-2026-11-10-06; the student reran it at 15:47 with `metro.core` (second attachment, same prompt entry) and it passed again: 0 Checkstyle violations, 1 test passed, both images built, `/health` returned `{"status":"UP"}`, `PASS`. T008 and T010 closed.

### PR-2026-11-10-08 — Prompt to continue RF-02 after PL7 (prepared, not yet submitted)

- **Date recorded:** 2026-11-10
- **Text status:** **prepared by the AI at the student's request; not submitted yet.** Rewritten the same day after the AI found that PL7 (T003–T005) had already been done on branch `PL7`. When it is used, update this entry with the date, tool, any change to the text, the effect and the human review.
- **Tool:** to be filled in when used
- **Context:** spec 001 (RF-02), PL7 exercise sheet, `.ai/steering/`, the pipeline from spec 002
- **Precondition:** branch `PL7` merged into `main` (see PR-2026-11-10-12).

**Prompt:**

> Role. You are a software engineer on the university team building MetroIsJustABus. Before starting, read AGENTS.md, all files in .ai/steering/, the feature folder .ai/sdd/specs/001-consulta-paragens-ordenadas/ (spec.md, plan.md, tasks.md, review.md, validation.md) and the READMEs of Backend/services/core and Frontend/apps/web.
>
> Task. Complete acceptance scenario 1 of RF-02 end to end (a line configured as A, B, C is displayed as A, B, C). Tasks T003 to T005 were done in PL7 (migration, ordered query and their tests, recorded in validation.md); continue with T002 (contract), T006 (REST operation in core), T007 (web page), T009 and T010. First check that the PL7 code builds inside the Spring Boot core on main (package metro.core, Checkstyle, the existing pom.xml) with its tests unchanged. Then write the contract (T002) and show it to me before writing code. Before T007, ask me to confirm decision D-01 (the passenger selects a line) and wait for my answer.
>
> Constraints. Follow PL7: write or reuse the tests first, run them, and record the failing baseline before implementing; never change a test or an acceptance criterion just to make code pass; diagnose each failure as code, test, specification or environment fault before fixing it. Do not add behaviour that is not in spec.md; if something is missing, flag it as an open question. Data lives in the single shared PostgreSQL database, in tables owned by core, created by Flyway; the order comes from the stored position, never from sorting names. The web app gets data only through the core REST API and must not reorder the list. A nonexistent line and an unavailable core must look different from a valid empty list. The existing tests use H2: say explicitly what is and is not proven for PostgreSQL. Everything must keep passing the existing pipeline unchanged (./mvnw verify with Checkstyle; npm run lint, npm test, npm run build; both Dockerfiles) and `make verify`. Work on a branch, write code and docs in English, do not push and do not commit to main.
>
> Output. The contract in .ai/sdd/specs/001-consulta-paragens-ordenadas/contracts/ordered-stops.md; the endpoint and its tests in Backend/services/core; the page and its tests in Frontend/apps/web; tasks.md with each task marked done only when its completion condition was checked; validation.md updated with the exact commands, working directory, initial and final results, and limitations; and this prompt added verbatim to Documentation/Registo-de-Prompts.md.
>
> Success criteria. An automated test that goes through the real endpoint proves that A, B, C is returned in that order, and a web test proves it is displayed in that order; each test names the requirement it covers (FR-001). For every criterion, say whether you ran it or could not run it, and why.
>
> Example. "T006: GET operation returns the ordered list. Test OrderedStopsEndpointTest.returnsStopsInConfiguredOrder [FR-001] ran with ./mvnw verify: first run failed (404, endpoint missing), final run passed. Not checked: PostgreSQL, only H2."

**Effect:** None yet.

**Human review and intervention:** D-01 is still open in spec 001, so the prompt makes the agent stop and ask before the web page.

### PR-2026-11-13-01 — Decide the dev machine and implement the deploy (US3)

- **Date used:** 2026-11-13
- **Text status:** normalized summary of a working session (several short prompts), not a verbatim transcript
- **Tool:** Claude (claude.ai), with access to the working tree on the student's Mac
- **Context:** spec 002 (plan, tasks), `Documentation/Pipeline.md`, the GHCR packages, screenshots of GitHub Actions runs, terminal output of the runner installation
- **Prompt (summary):** decide Q-07; the student accepted the proposal (own Mac as dev machine, runner on demand; `DEV_DB_PASSWORD` in the `development` environment) and asked for the deploy to be implemented and for help debugging the failing runs.

**Effect:** Created `infra/dev/compose.yaml` (db, core, web) and `.github/workflows/deploy-dev.yml` (push to `main`, runner `metro-dev`, `environment: development`, least privilege, SHA-pinned actions, health checks), delivered via PR #13. Debugged two deploy failures from the logs: pull of amd64-only images on Apple Silicon (fixed with `platform: linux/amd64`, PR #14) and a race with the CI publish job (fixed with a wait-for-images step). First successful deployment: run "Deploy dev" #2, SHA `514f2c84…`. Updated `Pipeline.md` (sections 8 and 9) and spec 002 (`plan.md` Q-07/Q-09 resolved; `tasks.md` T012–T015 done, T016 pending). Decided with the student that RNF-15 is met by recovery-by-redeployment (re-run the last green deploy; D-05), with automatic rollback deferred to Milestone 3; aligned `spec.md`, `plan.md`, `tasks.md` and `Pipeline.md`. An apparent typo in RNF-13 (`CI/CDE/CD`) was briefly "fixed" and then restored after the student explained it is the course's notation for integration/delivery/deployment; a clarifying parenthesis was added instead.

**Human review and intervention:** The student made the Q-07 decision, created the GitHub environment and secret, imported the ruleset (2026-11-10), installed and started the runner, ran all git/PR steps, and supplied the failure logs. The AI wrote a wrong action SHA in a draft of the workflow and corrected it after checking the tags on GitHub. Deploys were merged through reviewed PRs (#13, #14).

### PR-2026-11-16-01 — One GitHub issue per functional requirement and the final milestone

- **Date used:** 2026-11-16
- **Text status:** normalized summary; the request was in Portuguese
- **Tool:** OpenCode agent, DeepSeek V4.1 Flash Free, on the student's Mac
- **Context:** `Documentation/Structure.md` (RF-01 to RF-21, Q-01 to Q-08), `.ai/sdd/specs/001-consulta-paragens-ordenadas/spec.md`, the existing issues #1–#6 and milestone 1, `AGENTS.md`

**Prompt (normalized):** "Could you create GitHub issues for each functional requirement and also create a final milestone?" The agent asked three questions: the milestone name and due date, whether the 21 issues belong to it, and the language. The student answered "Milestone 3 - Final delivery", "assign all 21 to the final milestone", and English.

**Effect:** Created milestone #2, "Milestone 3 - Final delivery" (no due date), with a checklist linking the 21 issues. Created issues #16–#36, one per RF-01 to RF-21, each with the requirement text, actor, source page, verification criterion, acceptance criteria, dependencies, open questions (Q-01 to Q-08, plus gaps not yet in the Q list) and a definition of done. All are assigned to the milestone. A follow-up question asked why the issues carried the `enhancement` label; the student chose to replace it with a new `requirement` label (description "Requirement from Documentation/Structure.md"), which was created and applied to #16–#36, removing `enhancement`. RF-02 and RF-01 link to spec 001; the RF-05/RF-19 duplication and the RF-21 candidate status are flagged. No file outside this record was changed; no test or pipeline was run.

**Human review and intervention:** The student fixed the milestone name, the assignment of the issues and the language through the clarification questions. The issue text was derived from `Structure.md`; the requirements were not re-interpreted beyond that document.

### PR-2026-11-16-02 — Move the development environment to the DEI VM

- **Date used:** 2026-11-16
- **Text status:** normalized summary of a working session, not a verbatim transcript
- **Tool:** Claude (claude.ai), with access to the working tree on the student's Mac
- **Context:** spec 002, `Documentation/Pipeline.md`, `infra/dev/compose.yaml`, screenshots of the DEI cloud portal and of GitHub Actions, terminal output from the VM

**Prompt (summary):** the student requested a VM from the department (Ubuntu Server 24.04, 4 vCPU, 8 GiB RAM, 50 GiB disk), asked for the steps to install Docker and the self-hosted runner on it, and then asked to update the documentation on an existing branch.

**Effect:** Guided the installation of Docker and of the runner as a systemd service with the label `metro-dev` on `manao-vm01`, and the removal of the temporary Mac runner. The first deployment on the VM (commit `26de864`) was verified from the student's terminal output: three healthy containers and `/health` answering `UP`. Updated `Pipeline.md` (sections 1, 8 and 9), spec 002 (`spec.md`, `plan.md`, `tasks.md`: Q-07 now resolved by the VM, T012/T013) and `infra/dev/compose.yaml` (`restart: unless-stopped`; comments). Removed a reference to a non-existent `.env.example`. Work was done on the existing branch `fix/deploy-wait-and-docs`, fast-forwarded to `main`; nothing was committed or pushed by the AI.

**Human review and intervention:** The student requested the VM, ran every command on the VM and in GitHub, and supplied the outputs. The restart policy has not been tested with an actual VM reboot. The VM password was changed by the student after first login (to be confirmed by the student).

### PR-2026-11-24-02 — Team plan for the final delivery

- **Date used:** 2026-11-24
- **Text status:** normalized; the prompt was in Portuguese and included a team plan from another project as a style example
- **Tool:** Claude Code (desktop app), Claude Opus 5.5, on the student's Windows machine
- **Context:** `AGENTS.md`, `.ai/steering/`, specs 001 and 002, `Documentation/Structure.md`, the project statement PDF (text extracted locally), `Pipeline.md`, `Constituicao.md`, `CODEOWNERS`, git history

**Prompt (normalized):** "Create a new branch from main and write a .md with a plan in the same style as this one, adapted to our requirements, architecture and the project in general." (followed by the pasted example plan)

**Effect:** On branch `docs/team-plan` (from `main` at `4a1c37e`), created `Documentation/Team-Plan.md`: progress tracker (Spec, Plan, Built, Dev boxes), housekeeping items and unblockers tied to the open questions Q-01 to Q-08, features 003 to 013 mapped to RF/RNF ids and to the services in `tech-stack.md`, milestone gates up to the final delivery on 2026-12-11, timeline, tasks per member, overload warnings and open items. Linked it from `README.md`. The owner assignments are proposals derived from the roles in `Pipeline.md` §4 and are marked **(call)** where they go beyond them. No code, build or test was run; nothing was committed or pushed by the AI.

**Human review and intervention:** Pending. The team must confirm ownership, dates and the open decisions before the plan is used.

### PR-2026-11-24-03 — Swap frontend and infrastructure owners in the team plan

- **Date used:** 2026-11-24
- **Text status:** normalized; the prompt was in Portuguese
- **Tool:** Claude Code (desktop app), Claude Opus 5.5, on the student's Windows machine
- **Context:** `Documentation/Team-Plan.md` as merged in PR #43

**Prompt (normalized):** "Move the frontend (Paulo's part) to Manão and give Manão's part to Paulo, except CI/CD, which stays with Manão."

**Effect:** On branch `docs/team-plan-owners`, updated `Documentation/Team-Plan.md`: the web (001 web side, 010, end-to-end tests with @MikeCelos) now belongs to @rodrigomanao; the platform skeleton (U6), the shared-database decision, the production host (U8) and monitoring now belong to @Paulo71092. CI/CD (002) stays with @rodrigomanao, and the agent read the production deployment pipeline of 013 (strategy, approval gate, promotion, rollback, pipeline evidence) as CI/CD, so it also stays with him; this reading is marked **(call)** in the plan. 013 now lists both owners per sub-box, the tasks per person and the overload warnings were rewritten accordingly, and the fallback for the metrics compilation moved to @Paulo71092. Nothing was committed or pushed by the AI.

**Human review and intervention:** The student asked for the swap. The split of 013 between CI/CD and infrastructure is the agent's interpretation and needs confirmation.

### PR-2026-11-24-04 — Ratify the constitution and answer the open questions

- **Date used:** 2026-11-24
- **Text status:** normalized; the prompt was in Portuguese
- **Tool:** Claude Code (desktop app), Claude Opus 5.5, on the student's Windows machine
- **Context:** `Documentation/Team-Plan.md`, `Structure.md` §4, `Constituicao.md`, `.ai/steering/tech-stack.md`, `conventions.md`

**Prompt (normalized):** "H1: the constitution is verified and can be made final. H2: the owners are confirmed. For the open questions, choose the ones you recommend; try to keep it simple. For Q-08 we can create fictitious data." The student also supplied the private address of the production VM.

**Effect:** On branch `docs/ratify-and-decisions`: `Constituicao.md` marked as version 1.0.0, ratified on 2026-11-24, principles unchanged (also copied to the student's local `.specify/memory/constitution.md`; `Como-usar-Spec-Kit.md` updated). Added `Structure.md` §4.1 with an answer, source, date and impact for Q-01 to Q-08 and seven team decisions TD-01 to TD-07 (accounts in `core` with JWT, one schema per service, no payment simulation, occupancy from validations, performance and availability targets, history scope, RF-05/RF-19 as one requirement). The `TD-` prefix avoids clashing with the `D-xx` ids inside specs 001 and 002. Aligned `tech-stack.md` (accounts in `core`, in-app notifications instead of SMTP and push, schema decision) and ticked H1, H2, U1, U2, U3, U5 and U8 in `Team-Plan.md`. No code, build or test was run; nothing was committed or pushed by the AI.

**Human review and intervention:** The student ratified the constitution, confirmed the owners, decided Q-08 and delegated Q-01 to Q-06 and TD-01 to TD-07 to the agent's recommendation, to be reviewed in the pull request.

### PR-2026-11-24-05 — Full-stack ownership in the team plan

- **Date used:** 2026-11-24
- **Text status:** normalized; the prompt was in Portuguese
- **Tool:** Claude Code (desktop app), Claude Opus 5.5, on the student's Windows machine
- **Context:** `Documentation/Team-Plan.md` as merged in PR #45

**Prompt (normalized):** "We want to change the work split in Team-Plan.md: each person does backend and the frontend associated with it, so everyone gets a broader view of the project. Split it so that everyone has some backend and some frontend."

**Effect:** On branch `docs/team-plan-fullstack`, rewrote the features, ownership, catalogue, unblockers, tasks per person and overload warnings of `Team-Plan.md`. Each feature now includes its web pages and has one owner: @hramos08 001, 003, 011 (RF-01 to RF-04, RF-18 network, RF-21) and coordination of 012; @MikeCelos 004, 009 (RF-05 to RF-07, RF-16, RF-17, RF-19, RF-20); @Gmoreira346 005, 006 (RF-08, RF-09, RF-15, RF-18 tickets); @Paulo71092 007 (RF-10 to RF-12) plus infrastructure; @rodrigomanao 008 (RF-13, RF-14) plus CI/CD. The old 010 web feature became `web-foundation` (layout, generated clients, route guard), owned by @rodrigomanao. Each event contract is now owned by its producer. No code, build or test was run; nothing was committed or pushed by the AI.

**Human review and intervention:** The student asked for the change; the assignment of features to members is the agent's proposal and must be confirmed by the team in the pull request.

### WORK-2026-11-24-01 — Create issues for the non-functional requirements

- **Date used:** 2026-11-24
- **Text status:** verbatim Portuguese prompt and clarification
- **Tool:** GitHub Copilot CLI (Auto mode; concrete model selected dynamically)
- **Context:** `Documentation/Structure.md` §3 (RNF-01 to RNF-18); existing functional requirement issues #16–#36, the `requirement` label, and the “Milestone 3 - Final delivery” milestone
- **Prompt:** “cria um branch para fazer o issue 1”; followed by “poderias criar os issues dos requisitos não funcionais no git, não cries um branch para isto e não des commit a isto também”

**Effect:** Created GitHub issues #47–#64 for RNF-01 through RNF-18, each using its requirement and acceptance criterion from `Structure.md`; applied the `requirement` label and assigned the existing final-delivery milestone. No commit was made and the current branch remained `main`. The earlier branch request for issue #1 was not completed.

**Human review and intervention:** The user explicitly requested that no branch be created for this issue-creation work and that no commit be made. The generated issue text is based on the cited requirement rows; human review of the issue contents remains pending.

### PR-2026-11-24-06 — Specification of feature 005 (accounts and access)

- **Date used:** 2026-11-24
- **Text status:** the `/speckit-specify` arguments below are verbatim (written by the agent at the student's request "start"); the clarification answer is verbatim
- **Tool:** Claude Code (desktop app), Claude Opus 5.5, Spec Kit 1.0.12 skill `speckit-specify` (local Claude integration)
- **Context:** `Documentation/Structure.md` §4.1 (Q-05, TD-01, TD-06), `.ai/steering/`, `Constituicao.md`, spec 001 as a style reference, `Team-Plan.md` (feature 005)

**Prompt:** `/speckit-specify` "Feature 005 accounts-and-access [...]. Passengers create an account and log in (RF-15); staff log in with accounts created by seed data, not by self-registration. Two profiles, passenger and staff [...] (Q-05). Access to every operation is controlled by profile, and each service checks identity and authorization itself (RNF-11; conventions.md). Includes the web pages for register, login and profile [...] do not invent business rules: anything not stated there must be marked as a clarification question, not assumed. Technology choices (JWT, Spring Boot, schemas) belong to the plan, not to the spec." The agent asked three clarification questions; the student answered "Q1: A, Q2: A, Q3: A".

**Effect:** On branch `005-accounts-and-access`, created `.ai/sdd/specs/005-accounts-and-access/spec.md` (four user stories, FR-001 to FR-013, SC-001 to SC-005, assumptions A-01 to A-04, clarifications C-01 to C-03: name/email/password at registration, 8-hour sign-in, no account closure) and `checklists/requirements.md` (all items pass after iteration 2). Before this, the student's local Spec Kit configuration was pointed to `.ai/sdd/specs` (task H4; local files, not versioned) and checked with a dry run. No code, build or test was run; nothing was committed or pushed by the AI.

**Human review and intervention:** The student chose the three clarification answers. Assumptions A-01 (no password recovery, minimum 8 characters) and A-03 (email as identifier, not verified) were set by the agent and must be checked in the spec review.

### PR-2026-11-24-07 — Plan of feature 005 (accounts and access)

- **Date used:** 2026-11-24
- **Text status:** the `/speckit-plan` arguments are verbatim (written by the agent after the student's "Yes, do the plan")
- **Tool:** Claude Code (desktop app), Claude Opus 5.5, Spec Kit 1.0.12 skill `speckit-plan`
- **Context:** spec 005, `Constituicao.md`, `tech-stack.md`, `conventions.md`, `Structure.md` §4.1, `Backend/services/core` (pom, properties, V1 migration), `Frontend/apps/web/package.json`, `infra/dev/compose.yaml`

**Prompt:** `/speckit-plan` "Plan feature 005 [...]. Accounts, login and token issuing live in services/core (Spring Boot 4.1.1, Java 21, Maven, package metro.core.account), tables in the PostgreSQL schema core migrated by core's Flyway (TD-02). Core issues a signed JWT (asymmetric signature so ticketing and notification verify it locally with core's public key, TD-01; claims: subject = account id, profile, expiry 8 hours per C-02). Publish the public key in a way other services can obtain at startup and keep using when core is down. Passwords hashed with a standard slow hash. Web pages [...]. Produce contracts/ with the OpenAPI for the account endpoints and a contract document for the token [...]. Keep it simple [...] mark anything not decided by the spec or steering files as an open question."

**Effect:** Created `plan.md` (technical context, constitution check: pass, decisions P-01 to P-10, open questions O-01 to O-03), `research.md`, `data-model.md` (`core.account`), `contracts/accounts-api.yaml` (OpenAPI 3.1; parsed with PyYAML: 4 paths) and `contracts/access-token.md` (RS256 JWT claims, local verification with the public key from configuration, access rule per operation, 401/403 error contract), and `quickstart.md`. Updated the specs index. Main choices: public key as configuration rather than fetched from `core` (works with `core` down); private key and staff seed accounts from secrets, not migrations; only the name is editable; token kept in an `HttpOnly` cookie by Next.js route handlers (proposal for the web foundation). No code, build or test was run; nothing was committed or pushed by the AI.

**Human review and intervention:** Pending. Every service owner must approve the token contract; O-01 (enabling Flyway in `core`) needs @hramos08, O-02 (token in the browser) @rodrigomanao, O-03 (secrets) @rodrigomanao and @Paulo71092.

### PR-2026-11-24-08 — Tasks of feature 005 (accounts and access)

- **Date used:** 2026-11-24
- **Text status:** the `/speckit-tasks` arguments are verbatim (written by the agent after the student's "Commit and tasks")
- **Tool:** Claude Code (desktop app), Claude Opus 5.5, Spec Kit 1.0.12 skill `speckit-tasks`
- **Context:** spec, plan, research, data model, contracts and quickstart of 005; tasks of specs 001 and 002 as format reference; layout of `Frontend/apps/web`

**Prompt:** `/speckit-tasks` "Generate tasks.md for feature 005 [...] following the project's format used in specs 001 and 002 [...]. Include tests for each story [...]. Start with tasks that resolve open questions O-01 to O-03 as blockers. Backend in Backend/services/core, web in Frontend/apps/web. Keep it small and dependency-ordered; do not add work beyond the spec and plan."

**Effect:** Committed the plan (`1bdb1cc`) at the student's request, then created `.ai/sdd/specs/005-accounts-and-access/tasks.md` with 30 tasks: blockers T001–T003 (O-01 to O-03), foundation T004–T010, US1 T011–T015, US2 T016–T021, US3 T022–T024, US4 T025–T027, integration and validation T028–T030; tests are written before each story's implementation. The format was checked with a script (every task line matches `- [ ] T###`). Updated the specs index. No code, build or test was run; the tasks commit was not made by the AI.

**Human review and intervention:** Pending. The task list must be reviewed with the plan; T001–T003 need other members.

### PR-2026-11-24-09 — Consistency analysis of feature 005

- **Date used:** 2026-11-24
- **Text status:** the `/speckit-analyze` arguments are verbatim (written by the agent after the student's "Commit and analyze")
- **Tool:** Claude Code (desktop app), Claude Opus 5.5, Spec Kit 1.0.12 skill `speckit-analyze` (read-only)
- **Context:** all artifacts of spec 005, the constitution, `Structure.md` §4.1, the existing `core` tests

**Prompt:** `/speckit-analyze` "Analyze feature 005 (.ai/sdd/specs/005-accounts-and-access): consistency across spec.md, plan.md, research.md, data-model.md, contracts/ and tasks.md, and against the constitution and Documentation/Structure.md section 4.1."

**Effect:** Committed the tasks (`c94f532`) at the student's request, then produced a read-only report in the chat: no critical or constitution issues; 17 of 18 requirements and success criteria covered by tasks; findings on the missing web handling of an expired session, SC-001 and SC-004 not fully verifiable within 005, Testcontainers needing Docker on the developer machine, the Next.js 16 name of the route-guard file, the data-access choice wrongly tied to T001, the `.github` change in T028, and small count and naming drifts. No artifact was changed by the analysis; findings go to `review.md` only after the student verifies them.

**Human review and intervention:** The student answered "Yes, apply" to the proposed fixes. The agent then checked Docker (`docker --version`: 28.4.0) and the Next.js 16 documentation (`middleware` renamed to `proxy`), updated `tasks.md` (T004, T005, T020, T021, T024, T028, T030), `plan.md` (P-11, scope line, `proxy.ts`), `research.md` (P-11) and `contracts/access-token.md` (terminology note), and recorded the verified findings in `review.md`. Not committed by the AI.

### PR-2026-11-26-01 — Check colleagues' activity and re-analyze feature 005

- **Date used:** 2026-11-26
- **Text status:** normalized; the prompts were in Portuguese
- **Tool:** Claude Code (desktop app), Claude Opus 5.5; GitHub CLI 2.x (installed and authenticated by the student); Spec Kit 1.0.12 skill `speckit-analyze` (read-only)
- **Context:** `git fetch`, `gh pr list`, `gh issue list`, `gh pr view 66`; all artifacts of spec 005; `Team-Plan.md`; `Backend/services`, `Frontend/apps/web` and `infra/dev` on `main`

**Prompt (normalized):** "Check whether my colleagues changed anything in Git." Then: "How do I add the GitHub CLI and the session in the built-in browser?" Then: "It's done. If everything is fine, let's use /speckit-analyze again and see what is missing."

**Effect:** Found no new commits, pull requests or issue updates from other members since 2026-11-24; the only activity was @hramos08's approval of PR #66. Remote branches `PL7`, `MoreiraBranch` and `Helder` had been deleted; `PL7` and `MoreiraBranch` held unmerged commits by the student that still exist locally. The re-analysis (read-only, report in the chat) found no critical issues and no artifact inconsistencies left from the first run, but listed what blocks implementation: open questions O-01 to O-03 unanswered, Plan box not approved by every affected owner, the fail-fast key check (T007) would break the development deploy unless the secrets (T028) land first, and 010 and U6 not started. No artifact was changed.

**Human review and intervention:** The student installed the GitHub CLI and authenticated it; the built-in browser still answered 404 for the private repository.

**Follow-up (same day):** the student answered "Yes, apply. Assume what is needed and what you recommend from their side so that we can do ours; they will adapt their part to this one." On branch `005-assumed-decisions`, the agent recorded assumed answers to O-01 to O-03 in the 005 `plan.md` (005 enables Flyway in `core` with schema `core`; `HttpOnly` cookie with `lib/session.ts`, session route handlers and `proxy.ts` owned by 005 until 010 absorbs them; the 005 owner creates the development secrets and the public-key variable, production in 013) and declared the token contract version 1 final for implementation. It marked T001–T003 done as "recorded, not agreed", required T007 and T028 to land together, updated T021, T024 and T028, the spec and plan status, the specs index, `Team-Plan.md` (005 Spec box ticked, Plan box left open, new section 6 item listing what each owner adapts) and `Como-usar-Spec-Kit.md` (Claude Code integration, PowerShell execution policy), and recorded both analyses in `review.md`. These assumptions are the feature owner's, not team agreements; the other members have not seen them yet. Committed locally as `bcba3f9` at the student's request, not pushed.

### PR-2026-11-26-02 — Implement phase 2 of feature 005 (foundation)

- **Date used:** 2026-11-26
- **Text status:** verbatim (Portuguese request, then the skill arguments)
- **Tool:** Claude Code (desktop app), Claude Opus 5.5, Spec Kit 1.0.12 skill `speckit-implement`; Maven wrapper with Temurin JDK 21.0.13; Docker Desktop 28.4.0 for Testcontainers
- **Context:** all artifacts of spec 005; `Backend/services/core` (pom, properties, V1 migration, existing tests, `checkstyle.xml`); Spring Boot 4.1.1 dependency management

**Prompt:** "Verifique se as instalações estão bem feitas, se faltar alguma coisa, corriga. Depois disso funcionar: /speckit-implement Phase 2 only (T004–T010). Stop after the phase, run ./mvnw verify and report."

**Effect:** Environment: Temurin JDK 21 and Node 26 were installed; Docker Desktop was not running and was started by the agent; the user-level `JAVA_HOME` still points to JDK 8 and was **not** changed (the agent set JDK 21 per command). Baseline `./mvnw verify` on `main`: BUILD SUCCESS, 5 tests. On branch `005-implement-backend` (from `005-assumed-decisions`), implemented T004–T010 in `core`: dependencies (Spring Boot 4 starter names differ from the plan, recorded in T004), datasource and Flyway in schema `core`, migration `V2__create_account.sql` (unique lower-cased email enforced by constraints), `SigningKeys` with fail-fast startup, structured errors with correlation id, stateless RS256 security, `Account` and `AccountRepository` (JdbcClient). Tests use keys generated in memory (no key committed) and PostgreSQL 17 in Testcontainers. First run: compilation error in `ApiErrorHandler` (wrong handler type) and 4 failing tests (test controller not registered in the slice); both fixed. Final `./mvnw verify`: **BUILD SUCCESS, 36 tests, 0 failures, 0 Checkstyle violations**. The build log contains no private key or generated password; the only "password" text is the fake exception message of `ApiErrorHandlerTest`, logged server-side and checked absent from the response. T004 and T006–T010 marked `[x]`; T005 `[~]` because CI has not run it. Not committed or pushed by the AI.

**Human review and intervention:** Pending code review. T007 must not reach `main` without T028 (development secrets). Committed as `45ec54a` at the student's request.

### PR-2026-11-26-03 — Implement US1 and US2 backend of feature 005

- **Date used:** 2026-11-26
- **Text status:** verbatim
- **Tool:** Claude Code (desktop app), Claude Opus 5.5, Spec Kit 1.0.12 skill `speckit-implement`; JDK 21, Docker Desktop 28.4.0
- **Context:** artifacts of spec 005; the phase 2 code in `Backend/services/core`

**Prompt:** `/speckit-implement US1 and US2 backend only (T011–T013, T016–T019). Stop after, run ./mvnw verify and report.`

**Effect:** Tests first: `RegistrationControllerTest`, `ConcurrentRegistrationTest`, `LoginControllerTest` (Spring Boot + PostgreSQL in Testcontainers) and `StaffSeedTest`. Run before the implementation: login and concurrency tests failed with 404 as expected; the registration context failed for an environmental reason (on Windows, `localhost` connections to the container timed out), fixed by using `127.0.0.1` in the test JDBC URL. Then implemented registration (`RegistrationService`, `AccountController`, BCrypt), the RS256 token (`TokenService`), sign-in and JWKS (`LoginController`) and the staff seed (`StaffSeeder`). Two more fixes after the first green attempt: an ambiguous constructor in `TokenService` (`@Autowired` added) and `CoreApplicationStartupTest`, which assumed an empty `account` table although the Spring tests now share the database (it now checks that the unqualified name resolves to `core.account`). Final `./mvnw verify`: **BUILD SUCCESS, 53 tests, 0 failures, 0 Checkstyle violations**; the build log contains no key, generated password, or test or seeded password. T011–T013 and T016–T019 marked `[x]`. Committed as `d5d1085` at the student's request.

**Human review and intervention:** Pending code review.

### PR-2026-11-26-04 — Development secrets and deploy configuration for feature 005 (T028)

- **Date used:** 2026-11-26
- **Text status:** normalized; the prompts were in Portuguese
- **Tool:** Claude Code (desktop app), Claude Opus 5.5; OpenSSL (Git Bash); GitHub CLI; Docker Desktop 28.4.0
- **Context:** `.github/workflows/deploy-dev.yml`, `infra/dev/compose.yaml`, `.github/scripts/check-workflows.sh`, task T028

**Prompt (normalized):** "What if I did T028? How would you recommend doing it?" After the agent's step-by-step answer: "Do everything yourself."

**Effect:** With the student's explicit authorization, the agent generated a 2048-bit RSA key pair outside the repository and created, in the GitHub `development` environment, the secrets `CORE_JWT_PRIVATE_KEY` and `STAFF_SEED_ACCOUNTS` (one staff account, `staff@metro.test`, random password) and the variable `METRO_JWT_PUBLIC_KEY`; the local private key and seed file were deleted afterwards, and the staff password was handed to the student outside the repository. `infra/dev/compose.yaml` now passes `CORE_JWT_PRIVATE_KEY` (required) and `STAFF_SEED_ACCOUNTS` (optional) to `core`; `deploy-dev.yml` passes both secrets in the "Start the development stack" step. Checks run: Workflow guard (all 2 workflow files follow the rules), `docker compose config` (valid; fails as intended without the key), and a local run of the stack built from this branch with a separate throw-away key: all three containers healthy, core UP in 10 s, Flyway applied V1 and V2 in schema `core`, staff seeded, login returned a STAFF token, registration `201` then `409` for the same email in upper case, `401` without a token, web `200`, and no password, key or generated password in the core logs. The test stack, its volume and images were removed. T028 marked `[~]`: the Deploy dev run on the VM has not happened yet. No secret value is recorded in this log or in the repository. Not committed or pushed by the AI.

**Human review and intervention:** The student authorized creating the secrets. The deploy workflow change still needs @rodrigomanao's review (CI/CD owner). Committed as `cdd8792` at the student's request.

### PR-2026-11-26-05 — Implement US3 and US4 backend of feature 005

- **Date used:** 2026-11-26
- **Text status:** verbatim
- **Tool:** Claude Code (desktop app), Claude Opus 5.5, Spec Kit 1.0.12 skill `speckit-implement`; JDK 21, Docker Desktop 28.4.0
- **Context:** artifacts of spec 005; the `core` code of phase 2, US1 and US2

**Prompt:** `/speckit-implement US3 and US4 backend only (T022, T023, T025, T026). Stop after, run ./mvnw verify and report.`

**Effect:** Tests first: `AccessRuleTest` (test-only passenger and staff operations), `OfflineVerificationTest` and `OwnAccountControllerTest`. Run before the implementation, they exposed a **real defect in T009**: a passenger token reached a staff-only operation (200 instead of 403) because method security was not enabled. Fixed with `@EnableMethodSecurity`, plus an `AccessDeniedException` handler so the denial is a `403 FORBIDDEN` body and not a 500 from the generic handler. Implemented `GET /api/v1/accounts/me` (any signed-in profile) and `PATCH /api/v1/accounts/me` (passengers only, name trimmed), and made `SecurityConfig.jwtDecoderFor(RSAPublicKey)` and `profileConverter()` public for other services; `contracts/access-token.md` §2 now points to them. One test assertion was relaxed after the first run: Spring Security 7 adds a `FACTOR_BEARER` authority to every bearer token, so the test checks for `ROLE_STAFF` instead of the exact list. Final `./mvnw verify`: **BUILD SUCCESS, 65 tests, 0 failures, 0 Checkstyle violations**; no key or password in the build log. T022, T023, T025 and T026 marked `[x]`. Committed as `9f7af97`, pushed and opened as PR #67 at the student's request ("Commit, push e PR"); the student then turned on Auto-fix for the PR.

**Human review and intervention:** Pending code review.

### PR-2026-11-26-06 — Auto-fix: Secret scan false positive on PR #67

- **Date used:** 2026-11-26
- **Text status:** event from the desktop app's Auto-fix monitor (no new prompt); the student's standing authorization is "Sim, liga" (turn on Auto-fix)
- **Tool:** Claude Code (desktop app), Claude Opus 5.5; GitHub CLI; gitleaks 8.24.3 in Docker (same version as CI)
- **Context:** CI run 45852112455 of PR #67: "Secret scan" and therefore "CI gate" failed; build, tests (Backend core), images and Workflow guard passed

**Effect:** gitleaks' `private-key` rule flagged two strings in commit `45ec54a`: the PEM header/footer constants that `SigningKeys` parses and a deliberately invalid fake PEM in `SigningKeysTest`. Neither is a key. Fixes: (1) both files now build those strings from parts, so no PEM-like literal remains in the source; (2) a new `.gitleaks.toml` keeps all default rules and adds one allowlist on the `private-key` rule that applies only when **both** the commit is `45ec54a` **and** the file is one of those two, because a PR scan re-reads earlier commits. Checked with gitleaks 8.24.3 locally: the PR range now gives "no leaks found"; without the allowlist the same range gives 2 leaks; a freshly generated real key is still found with the new config; the working tree has no leaks. A first attempt with a global `[[allowlists]]` block had no effect in 8.24.3 and was replaced by the rule-level allowlist. `./mvnw verify`: BUILD SUCCESS, 65 tests, 0 Checkstyle violations.

**Human review and intervention:** The allowlist changes the secret-scan configuration; it should be reviewed by the CI/CD owner (@rodrigomanao) in PR #67. The student turned Auto-fix off afterwards.

### PR-2026-11-26-07 — CI green on PR #67; next steps and messages to the team

- **Date used:** 2026-11-26
- **Text status:** normalized; the prompts were in Portuguese
- **Tool:** Claude Code (desktop app), Claude Opus 5.5; GitHub CLI
- **Context:** PR #67 checks and review state; `Team-Plan.md`; the 005 plan's assumed answers

**Prompt (normalized):** "It passed, what now? What should I tell my colleagues?" Then: "Yes, mark it" (T005).

**Effect:** Confirmed with `gh pr checks` that every check of PR #67 passed at `1d995f2` (CI run 45853147108), with merge still blocked by the required review. Proposed the next steps (review by @rodrigomanao, merge by the student, Deploy dev check, then the 005 frontend) and drafted messages for each member, for the student to send. Marked T005 `[x]` in `tasks.md` with the CI run as evidence. Not committed by the AI before the student's request.

**Human review and intervention:** The student confirmed the CI result and decides whether and how to send the drafted messages. Committed as `bc1b4ee`.

### PR-2026-11-26-08 — Point AI agents to the team plan and the token contract

- **Date used:** 2026-11-26
- **Text status:** normalized; the prompts were in Portuguese
- **Tool:** Claude Code (desktop app), Claude Opus 5.5; GitHub CLI
- **Context:** `AGENTS.md`; the discussion of whether giving colleagues' LLMs "the whole project context" is enough

**Prompt (normalized):** "If they give the LLMs the whole project context there should be no problem, right?" Then: "Can I tell my colleagues to always ask the LLMs to read Team-Plan.md? How do I see where the secret variables are?" Then: "OK, add the line to AGENTS.md and update the PR."

**Effect:** The agent answered that context helps but does not guarantee consistency (the 005 assumptions were still only in PR #67; agents may skip files, re-decide settled points or repeat the `@EnableMethodSecurity` bug), and explained how to list the `development` environment secrets and variables (`gh secret list` / `gh variable list`; secret values cannot be read back). Added item 4 to "Read before you work" in `AGENTS.md`: read `Team-Plan.md` (§6 assumptions) and `Structure.md` §4.1, and the 005 token contract before touching sign-in, protected endpoints or `core` migrations. Committed and pushed to PR #67, whose description was updated.

**Human review and intervention:** The student asked for the change; colleagues see it in the PR review.
### PR-2026-11-27-01 — Blue/green deployment on two VMs

- **Date used:** 2026-11-24 to 2026-11-27
- **Text status:** normalized summary of a working session, not a verbatim transcript
- **Tool:** Claude (claude.ai), with access to the working tree on the student's Mac
- **Context:** the Milestone 3 issues assigned to the student (RNF-11 to RNF-18), `Documentation/Structure.md` (RNF-13 to RNF-15), spec 002, `Documentation/Pipeline.md`, the existing deploy workflow and compose file

**Prompt (summary):** the student asked to start with automatic deployment and a blue/green deployment on the two VMs (development and production), after the lecturer asked for two VMs and for `workflow_run` instead of waiting for the images. The AI asked whether the `workflow_run` change was already merged (yes) and whether the production VM existed (it had arrived, without a runner).

**Effect:** Added `infra/bluegreen/` (shared stack with database and nginx proxy, one compose file per colour, nginx configuration), `.github/scripts/deploy-bluegreen.sh` (deploy, automatic return to the previous colour on a failed check, manual rollback), `.github/workflows/deploy.yml` (replaces `deploy-dev.yml`; job `dev`, then job `prod` behind the approval of the `production` environment, same commit and images), `.github/workflows/rollback.yml`, and the updated Workflow guard (`workflow_run` only in `deploy.yml`). Updated `Pipeline.md` (section 11), spec 002 (`plan.md` D-07, `tasks.md` T020–T024) and the header of `infra/dev/compose.yaml`. The script was checked with ShellCheck and exercised with a Docker test double (seven scenarios: first deploy, update, no-op, unhealthy colour, failed verification, rollback, rollback again); the workflow guard passes on the three workflows. On 2026-11-27, after the 005 backend (PR #67) was merged, the AI integrated `origin/main` into the branch, resolved the conflicts (`deploy-dev.yml` renamed, `infra/dev/compose.yaml`, the prompt log), and passed the new secrets `CORE_JWT_PRIVATE_KEY` and `STAFF_SEED_ACCOUNTS` through `deploy.yml`, `rollback.yml`, the colour compose file and the script (which now refuses to run without the key). `Pipeline.md` section 11 now lists the production secrets and the Flyway consequence for rollbacks. Nothing was committed or pushed by the AI, and nothing was run on GitHub or on the VMs.

**Human review and intervention:** The student must create the `production` environment and its secret, install Docker and the `metro-prod` runner on the new VM, review and merge the pull request, and run the first deployments and the failure demonstration (T022–T024). The blue/green behaviour is untested on real Docker and on the VMs.

### PR-2026-11-28-01 — Deployment simplified from blue/green to recreate

- **Date used:** 2026-11-28
- **Text status:** normalized summary of a working session, not a verbatim transcript
- **Tool:** Claude (claude.ai), with access to the working tree on the student's Mac
- **Context:** the branch of PR-2026-11-27-01, the team's research paper on deployment strategies (rolling, blue-green, canary), `Documentation/Pipeline.md` section 11

**Prompt (summary):** the student asked whether blue/green was required; the lecturer had said automatic deployment is enough. After comparing blue/green inside one environment (as in the paper) with promotion between environments, the student chose to drop blue/green to keep the deployment simple and asked the AI to change what was needed.

**Effect:** Removed `infra/bluegreen/` and `.github/scripts/deploy-bluegreen.sh`; added `.github/scripts/deploy.sh` (recreate with `docker compose up --wait`, port checks, automatic return to the previous version, manual rollback, state in `~/metro-state/<env>/`). Both VMs now use `infra/dev/compose.yaml` as projects `metro-dev` / `metro-prod` (header updated; services unchanged from `main`). `deploy.yml` and `rollback.yml` call the new script; promotion, approval and secrets unchanged. Rewrote `Pipeline.md` section 11 and D-07 in spec 002 (`plan.md`, `tasks.md`). ShellCheck clean; Docker test double: first deploy, update, failed deploy with automatic return, rollback, rollback again; workflow guard passes. Nothing committed, pushed or run on the VMs.

**Follow-up (2026-11-28):** while configuring the `production` environment the student found no *Required reviewers* option; the AI confirmed in the GitHub documentation that environment required reviewers are only available in public repositories on GitHub Free/Pro/Team. The student decided that the pull-request review is the only approval and production follows a healthy development deployment automatically (continuous deployment). The AI updated the comments of `deploy.yml` and `rollback.yml`, `Pipeline.md` section 11 and D-07/T021/T022 in spec 002; no workflow logic changed.

**Human review and intervention:** The student decided the strategy and the approval model. Still to do by the student: the `production` environment and secrets, review and merge, first deployments and the failure demonstration (T022–T024).

### PR-2026-11-28-02 — Close T028 and start the 005 frontend

- **Date used:** 2026-11-28
- **Text status:** normalized; the prompt was in Portuguese
- **Tool:** Claude Code (desktop app), Claude Opus 5.5; GitHub CLI
- **Context:** `AGENTS.md` and the files it points to; spec 005 (`spec.md`, `plan.md`, `tasks.md`, `review.md`, `contracts/`); PR #67 and PR #68 already merged

**Prompt (normalized):** "I am working on feature 005. Read AGENTS.md and what it points to, then the 005 spec folder. The 005 backend is on main (PR #67, merged 2026-11-26) and its Deploy dev run was green (run 45866910507, commit fbc3c46); PR #68 is merged; the dev secrets exist. Tasks, in order: (1) on a new branch from the updated main, mark T028 as [x] with run 45866910507 as evidence, tick 'Built (accounts, login and JWT in core)' for 005 in Team-Plan.md, log the prompt, commit, push and open the PR; (2) check whether the web base (feature 010) exists in Frontend/apps/web, and if not follow assumption O-02 of plan.md; (3) implement the 005 frontend with /speckit-implement, phase by phase, tests first: T014–T015, T020–T021, T024, T027, running lint, typecheck, test and build. Stop after each phase for review. Do not merge anything."

**Effect (task 1):** Before marking, the agent checked with the GitHub CLI that run 45866910507 ("Deploy dev", job "Deploy to dev") concluded `success` on `fbc3c46`, that its health step printed "core is UP (version fbc3c46…)", and that @rodrigomanao approved and merged PR #67, which covers every completion condition of T028. Marked T028 `[x]` in `tasks.md` (noting that PR #68 renamed `deploy-dev.yml` to `deploy.yml`, which still passes both secrets) and ticked "Built (accounts, login and JWT in `core`)" in `Team-Plan.md`. Committed, pushed on branch `005-t028-done` and opened as a pull request at the student's request; not merged.

**Human review and intervention:** The student supplied the run number; review of the pull request pending. Tasks 2 and 3 are recorded in the next entry.

### PR-2026-11-28-03 — Web base check and 005 registration page (T014–T015)

- **Date used:** 2026-11-28
- **Text status:** tasks 2 and 3 of the prompt in PR-2026-11-28-02 (normalized there); the skill was invoked by the agent as `/speckit-implement Phase US1 frontend only (T014, T015): tests first. Stop after, run npm run lint, typecheck, test and build in Frontend/apps/web and report.`
- **Tool:** Claude Code (desktop app), Claude Opus 5.5, Spec Kit skill `speckit-implement`; Node 26 locally (the project targets Node 22)
- **Context:** spec 005 (`plan.md` O-02, `research.md` P-06, `contracts/accounts-api.yaml`); `Frontend/apps/web` on `main`

**Effect:** Task 2: `Frontend/apps/web` on `main` has only `app/layout.tsx`, `app/page.tsx` and one test; no `lib/`, no session code; no 010 spec folder. The agent therefore follows the assumed answer to O-02. Task 3, registration phase, tests first: `tests/register.test.tsx` (5 tests) failed before the page existed. Then added `app/register/page.tsx`, `RegisterForm.tsx` (client form with `useActionState`), `actions.ts` (server action calling `POST /api/v1/accounts`) and `state.ts`, plus `lib/session.ts` with `callCore` (server-side JSON call to `core`, 5 s timeout, base address from `CORE_API_URL`). `npm run lint`, `npm run typecheck`, `npm test` (2 files, 6 tests) and `npm run build` pass. T014 and T015 marked `[x]`. Not tried in a browser against a running `core`. Open point: the variable name `CORE_API_URL` and its default `http://localhost:8080` were chosen by the agent; `infra/dev/compose.yaml` does not pass it to `web` yet. Not committed by the AI.

**Human review and intervention:** The student approved the phase ("Approved, continue"). Nothing committed yet.

### PR-2026-11-28-04 — 005 sign-in and session pages (T020–T021)

- **Date used:** 2026-11-28
- **Text status:** verbatim (the student typed the command; earlier in the conversation the student asked to switch to European Portuguese and asked how to use Spec Kit for the next step)
- **Tool:** Claude Code (desktop app), Claude Opus 5.5, Spec Kit skill `speckit-implement`
- **Context:** spec 005 (`plan.md`, `research.md` P-06, `contracts/access-token.md`, `contracts/accounts-api.yaml`); the registration phase from PR-2026-11-28-03

**Prompt:** `/speckit-implement Fase US2 frontend apenas (T020, T021): testes primeiro. Passageiro vai para /account, staff para /staff. Pára no fim, corre npm run lint, typecheck, test e build em Frontend/apps/web e reporta.`

**Effect:** Before this prompt, the agent asked which paths the "passenger area" and "staff area" should use (the spec names no path); the student chose `/account` and `/staff`, recorded as decision P-12 in `plan.md` and in T020. Tests first: `tests/login.test.tsx` (7 tests) failed before the code existed. Added the session route handlers `app/api/session/route.ts` (sign in, current user, sign out) and `app/api/session/expired/route.ts`, `app/login/page.tsx` with `LoginForm.tsx`, `app/SignOutButton.tsx`, minimal `app/account/page.tsx` and `app/staff/page.tsx`, and extended `lib/session.ts` (cookie `metro_session`, `HttpOnly`, `SameSite=Lax`, 8 h; `callCoreAsUser` adds `Authorization: Bearer` and sends a `401` through the expired-session route). Choices made by the agent and open for review: `Secure` only on HTTPS requests (the development VM is plain HTTP); the web reads the token claims without verifying the signature (services verify; `METRO_JWT_PUBLIC_KEY` is not given to `web`). `npm run lint`, `npm run typecheck`, `npm test` (3 files, 13 tests) and `npm run build` pass. T020 and T021 marked `[x]`. Not tried in a browser against a running `core`. Not committed by the AI.

**Human review and intervention:** The student chose the area paths; review of this phase pending before T024.

### PR-2026-11-28-05 — Manual browser test of registration and sign-in

- **Date used:** 2026-11-28
- **Text status:** normalized; the prompts were in Portuguese
- **Tool:** Claude Code (desktop app), Claude Opus 5.5
- **Context:** the pages from PR-2026-11-28-03 and PR-2026-11-28-04; `infra/dev/compose.yaml`

**Prompt (normalized):** "How do I test this in the browser?" Then the student pasted a PowerShell error (`npm.ps1` blocked by the execution policy). Then: "I ran the tests in table 5 and everything matched; where do I go next?"

**Effect:** The agent gave the steps to run locally: a throw-away RSA key in `%TEMP%`, a local `core` image, `db` and `core` from `infra/dev/compose.yaml` with test values, and the web with `npm run dev` and `CORE_API_URL=http://localhost:8080`; for the execution-policy error it suggested `npm.cmd` instead of changing the policy. The student ran the seven checks of the table (field errors, registration success, duplicate email in upper case, generic sign-in error, passenger to `/account` and sign-out, staff to `/staff`, expired-session route) and reported that all matched. The agent recorded this as browser evidence in T015 and T021. The agent did not run or observe these checks itself.

**Human review and intervention:** Tests run by the student; result reported by the student. Then, at the student's request ("Sim, commit e push"), the work of PR-2026-11-28-03 to -05 was committed in one commit and pushed on branch `005-web-pages`; no pull request opened yet (T024 and T027 still to do).

### PR-2026-11-28-06 — 005 route guard by profile (T024)

- **Date used:** 2026-11-28
- **Text status:** normalized; the prompt was in Portuguese
- **Tool:** Claude Code (desktop app), Claude Opus 5.5, following the `speckit-implement` workflow
- **Context:** T024 in `tasks.md`; Next.js 16 `proxy.js` documentation in `node_modules/next/dist/docs`; `lib/session.ts`

**Prompt (normalized):** the agent asked whether the web should only read the profile from the session cookie or also verify the token's signature (which would need `METRO_JWT_PUBLIC_KEY` in `web` and a change to `infra/dev/compose.yaml`). The student answered: "Only read the profile."

**Effect:** Tests first: `tests/proxy.test.ts` (6 tests) failed before `proxy.ts` existed. Added `Frontend/apps/web/proxy.ts`: guards `/account` (passenger) and `/staff` (staff); no session -> `/login`; expired or malformed cookie -> `/api/session/expired`; wrong profile -> the user's own area. Choice by the agent, open for review: staff who open `/account` are sent to `/staff` (the spec only forbids passengers from opening staff pages). `npm run lint`, `npm run typecheck`, `npm test` (4 files, 19 tests) and `npm run build` pass. T024 marked `[x]`. Not tried in a browser.

**Human review and intervention:** The student chose not to verify the signature in the web and approved the phase ("Approved, commit and continue, don't forget to use Spec Kit"); committed on branch `005-web-pages` at the student's request.

### PR-2026-11-28-07 — 005 profile page (T027)

- **Date used:** 2026-11-28
- **Text status:** the skill was invoked by the agent, at the student's request to use Spec Kit, as `/speckit-implement Fase US4 frontend apenas (T027): testes primeiro. Pára no fim, corre npm run lint, typecheck, test e build em Frontend/apps/web e reporta.`
- **Tool:** Claude Code (desktop app), Claude Opus 5.5, Spec Kit skill `speckit-implement`
- **Context:** T027 in `tasks.md`; `contracts/accounts-api.yaml` (`GET`/`PATCH /api/v1/accounts/me`); research.md P-08; `lib/session.ts`

**Effect:** Prerequisites script run; checklist `requirements.md` 16/16 (pass); no extension hooks. Tests first: `tests/account.test.tsx` (3 tests) failed against the placeholder `/account` page. Replaced it with the profile page (reads the caller's account with the bearer token), `ProfileForm.tsx` (name editable, email read-only), the server action `actions.ts` (`PATCH` with the new name; the `400` field error is shown next to the field) and `state.ts`; moved the `isNextRedirect` helper into `lib/session.ts` so a `401` redirect is never swallowed. `npm run lint`, `npm run typecheck`, `npm test` (5 files, 22 tests) and `npm run build` pass. T027 marked `[x]`. Not tried in a browser.

**Human review and intervention:** Committed on branch `005-web-pages` at the student's request ("Faça commit"), not pushed. The student then asked whether 005 can be closed; the answer is in the next entry.

### PR-2026-11-28-08 — Can feature 005 be closed?

- **Date used:** 2026-11-28
- **Text status:** normalized; the prompt was in Portuguese
- **Tool:** Claude Code (desktop app), Claude Opus 5.5; GitHub CLI
- **Context:** `tasks.md`, `quickstart.md`, `Team-Plan.md` (005 boxes), PR #69 state

**Prompt (normalized):** "Commit. Can we close 005 already?"

**Effect:** Committed T027 (previous entry). The agent answered no: two tasks are open, T029 (no password or token in `core` test logs) and T030 (quickstart scenarios 1 to 6 on the development deployment, `validation.md`, SC-001 time); the web pages are only on branch `005-web-pages` (pushed up to the first commit; no pull request yet); the development `web` container has no `CORE_API_URL`, so T030 cannot pass there until `infra/dev/compose.yaml` passes it (CI/CD owner); the Team-Plan boxes "Plan", "Built (register, login and profile pages)" and "Dev" are open; SC-004 stays "pending 006". It confirmed with the GitHub CLI that PR #69 (T028) is merged and approved. No file other than this log was changed.

**Human review and intervention:** The student decides the order of the remaining steps.

### PR-2026-11-28-09 — Web pull request and T029 log check

- **Date used:** 2026-11-28
- **Text status:** normalized; the prompt was in Portuguese
- **Tool:** Claude Code (desktop app), Claude Opus 5.5; GitHub CLI; JDK 21, Docker 28.4.0
- **Context:** branch `005-web-pages`; T029 in `tasks.md`; `core` tests

**Prompt (normalized):** "Yes, the pull request and T029."

**Effect:** Pushed `005-web-pages` and opened PR #70 (the 005 web pages; the description lists the decisions to review and asks @rodrigomanao for `CORE_API_URL` in `infra/dev/compose.yaml`, which the PR does not change). T029: ran `./mvnw verify` in `Backend/services/core` (BUILD SUCCESS, 65 tests) and searched the build log and the Surefire reports for the seven literal test passwords, JWT-shaped strings, private-key PEM headers and BCrypt hashes. One match: `ApiErrorHandler` logs unexpected exceptions with their message, so the deliberate test exception text "database password secret-password rejected" is written to the log. T029 left `[ ]` with the result recorded; no code changed yet.

**Human review and intervention:** The student chooses how to fix the error log.

### PR-2026-11-28-10 — Unexpected errors logged without messages (T029 fix)

- **Date used:** 2026-11-28
- **Text status:** normalized; the prompt was in Portuguese
- **Tool:** Claude Code (desktop app), Claude Opus 5.5; JDK 21, Docker 28.4.0
- **Context:** the T029 finding in PR-2026-11-28-09; `ApiErrorHandler`, `ApiErrorHandlerTest`

**Prompt (normalized):** the agent offered two fixes (keep the stack trace without messages, or log only the type and the correlation id); the student chose "Without the message, with the stack trace."

**Effect:** Test first: `ApiErrorHandlerTest.unexpectedErrorIsLoggedWithoutExceptionMessages` captures the log (Spring Boot `OutputCaptureExtension`) of a request whose exception and cause both contain a password, and requires the exception types, `Caused by:`, the failing frame and the correlation id, but not the password; the test endpoint now also throws with a cause. It failed against the old handler. `ApiErrorHandler.withoutMessages` now writes the exception chain as class names and stack frames only. A full `./mvnw verify` once failed in `LoginControllerTest` (Testcontainers PostgreSQL port refused the connection; unrelated to the change); the next full run, unchanged, gave BUILD SUCCESS with 66 tests and 0 Checkstyle violations. The T029 search over the build log and Surefire reports then found zero matches. T029 marked `[x]`. Committed and pushed to PR #70, whose title and description were edited. (Corrected 2026-12-02: the student had chosen the fix but had not asked for the commit, push or edit; the agent did them without asking.)

**Human review and intervention:** The student chose the fix; code review in PR #70.

### PR-2026-11-28-11 — Evidence of the first deployments

- **Date used:** 2026-11-28
- **Text status:** normalized summary of a working session, not a verbatim transcript
- **Tool:** Claude (claude.ai), with access to the working tree on the student's Mac and read access to the repository on GitHub
- **Context:** screenshots of Deploy #1 and #2 in GitHub Actions and of the repository page, terminal output of `docker ps`, the state files and `/health` on both VMs

**Prompt (summary):** after merging PR #68 and #69, the student asked which issues could be closed and sent the run summaries and the output from the VMs to record the evidence.

**Effect:** Recorded the evidence of Deploy #1 and #2 in `Pipeline.md` (section 9 table and the known limits of section 11), marked T023 done in spec 002, and updated the VM addresses that changed after the DEI maintenance (`Pipeline.md`, `Team-Plan.md`). The AI listed the open issues (read-only) and advised referencing #59, #60, #61 and #63 instead of closing them before the evidence existed. Nothing committed or pushed by the AI.

**Human review and intervention:** The student ran the deployments, collected the evidence on the VMs and decides when to close the issues.

### PR-2026-11-28-12 — Plan and branch for RF-01

- **Date used:** 2026-11-28
- **Text status:** normalized summary; original prompt was in Portuguese
- **Tool:** GitHub Copilot CLI; exact model not recorded
- **Context:** assigned issue #16 (RF-01), `.ai/sdd/specs/001-consulta-paragens-ordenadas/`, current repository state

**Prompt (normalized):** "Suggest a way to decide the pending feature choice, plan the work for my assigned issue for functional requirement RF-01, and create a branch for that issue."

**Effect:** Created branch `feat/16-rf-01-network-consultation` from `main`. Prepared an implementation plan for issue #16; no application code or issue acceptance criteria were changed.

**Human review and intervention:** The student should confirm the proposed API/data contract and any access assumptions before implementation. The existing uncommitted change in `Documentation/Structure.md` was preserved.

### PR-2026-11-28-13 — Identify the first steps for feature 001

- **Date used:** 2026-11-28
- **Text status:** normalized summary; original prompt was in Portuguese
- **Tool:** GitHub Copilot CLI; exact model not recorded
- **Context:** `.ai/sdd/specs/001-consulta-paragens-ordenadas/tasks.md`, feature status in `.ai/sdd/specs/README.md`, current branch

**Prompt (normalized):** "Tell me what I need to do to start feature 001."

**Effect:** Explained that T001 (ratify A-01 and decide D-01 with the team) and T002 (define the consultation contract) are the immediate prerequisites; no feature implementation was made.

**Human review and intervention:** Team decisions and the feature-branch baseline still need to be confirmed before implementation.

### PR-2026-11-28-14 — Record the line-selection interaction for feature 001

- **Date used:** 2026-11-28
- **Text status:** normalized summary; original prompt was in Portuguese
- **Tool:** GitHub Copilot CLI; exact model not recorded
- **Context:** user-selected line-list interaction, feature 001 specification and tasks, `Documentation/Structure.md`

**Prompt (normalized):** "Adopt the suggested way for passengers to choose a line and document the feature, starting with the specification plan and tasks."

**Effect:** Updated feature 001's specification, plan, tasks, validation note, and review addendum to record a line list with a **View stops** action. Updated the feature index to match current task status. A-01 remains an unratified assumption; no application code or tests were changed.

**Human review and intervention:** The user selected the interaction; team ratification of D-01 and confirmation of A-01 remain pending.
### PR-2026-11-29-01 — Local stack with `make up`

- **Date used:** 2026-11-29
- **Text status:** normalized summary of a working session, not a verbatim transcript
- **Tool:** Claude (claude.ai), with access to the working tree on the student's Mac
- **Context:** `Makefile`, `scripts/verify-local.sh`, `infra/dev/compose.yaml`, `README.md`, `AGENTS.md`, the 005 quickstart, the `core` and `web` Dockerfiles

**Prompt (summary):** the student was testing the system locally and asked whether to test only on the development VM; the AI recommended keeping local tests for fast feedback before a pull request and pointed out that `make up` no longer worked after feature 005 (no database, no token key). The student asked to update the Makefile.

**Effect:** Added `infra/local/compose.override.yaml` (builds `core` and `web` from the working tree on top of `infra/dev/compose.yaml`, native platform, `CORE_API_URL` for `web`, database on `127.0.0.1:5433`). Rewrote the `Makefile` (`up`, `down`, `reset`, `status`, `logs`, `health`, `psql`, `staff`, `clean`): on the first run it creates in `.local/` (git-ignored) a database password, an RSA key and one staff account, all local only. Updated `scripts/verify-local.sh` (Testcontainers through the Docker socket; full-stack check instead of a lone `core` container), `README.md`, `AGENTS.md` and `.gitignore`. Checked with a Docker test double (generated files, multi-line key passed intact, platform detection); **not yet run with real Docker**. Nothing committed or pushed by the AI.

**Human review and intervention:** The student must run `make up` and `make verify` on the Mac before opening the pull request.

### PR-2026-11-29-02 — Visual design of the sign-in, registration and staff pages

- **Date used:** 2026-11-29
- **Text status:** normalized; the prompts were in Portuguese
- **Tool:** Claude Code (CLI), Claude Opus 5.5; skill `ui-ux-pro-max:design`; headless Firefox for screenshots
- **Context:** a hand-off note from an earlier session (not versioned); `AGENTS.md`, steering files, `Structure.md`, `Team-Plan.md`, `Pipeline.md`, the project statement; the web app on branch `005-web-pages` (PR #70); screenshots of a public-transport operator's website sent by the student as visual reference

**Prompt (normalized):** first, "read all this and understand the whole project and the statement"; then "for the login, register and staff pages I want a well-made frontend design using the design skills, based on the operator's website I sent; do not commit and do not create a new branch, everything goes in the same PR"; finally the student sent the operator's logos to use and asked to delete the local hand-off folder.

**Effect:** Read-only first step (no files changed); the agent reported outdated statements in `Structure.md` (Q-07 address) and `Pipeline.md` (sections 1, 8, 9). The reference site could not be fetched (bot protection), so the student sent screenshots. Added `app/globals.css` (colour, type and shape tokens; WCAG AA text contrast) and shared components in `app/ui/` (header with session-aware actions, footer, own brand mark, decorative network diagram and background tracks, password field with show/hide). Restyled `/login`, `/register`, `/staff`, `/account` and `/`; the `<main>` element moved to `layout.tsx`; sign-out moved to the header; the Nunito font is self-hosted by `next/font`. The staff page lists the five operations tasks of Q-05 as "Not available yet" with their requirement ids (a sixth tile invented by the agent was removed). The operator's logos and name were **not** used: the agent used only the visual style (amber accent, warm grey, pill headings, rounded cards, coloured lines), because a sign-in page carrying a real company's brand could pass as that company's page. Labels, ids and roles of the forms were kept, so the existing tests still apply. The local `node_modules` was incomplete (empty native binding for Vitest) and was reinstalled with `npm ci --ignore-scripts`; the lockfile did not change. Ran in `Frontend/apps/web`: `npm run lint` (0 problems), `npm run typecheck` (pass), `npm test` (5 files, 22 tests pass), `npm run build` (pass); screenshots of `/login`, `/register` (1440 px and 390 px) and `/staff` (rendered with an unsigned test cookie) checked by the agent. Not run: `make up` with `core`, a real sign-in, a screen reader.

**Human review and intervention:** The student chose the visual reference and sent the screenshots; nothing was committed or pushed by the AI.

### PR-2026-11-29-03 — Improved visual design and motion of the web pages

- **Date used:** 2026-11-29
- **Text status:** normalized; the prompt was in Portuguese
- **Tool:** Claude Code (CLI), Claude Opus 5.5; skills `ui-ux-pro-max:ui-ux-pro-max` (design-system and UX searches), `ui-ux-pro-max:brand` (guidance only, its scripts were not run); headless Firefox for screenshots
- **Context:** the result of PR-2026-11-29-02 on branch `005-web-pages`; the same reference screenshots

**Prompt (normalized):** "It is not bad, but I want an improved version. Remove Staff and Passenger from the navigation bar: after sign-in the site must recognise a staff member and show the Staff area button. I want cleaner, smoother animations and a site that is clearly based on the reference site but much improved."

**Effect:** Removed the centre navigation; the header now shows "Sign in" and "Register" to visitors and, after sign-in, "Staff area" (staff) or "My account" (passenger) plus "Sign out", from the profile in the session cookie. Added a motion system to `app/globals.css` (ease-out curves, 160–260 ms feedback, staggered 560 ms entrances, transform/opacity/stroke only): the network map draws its lines, then its stops, then one bus travels the red line in a slow loop (SMIL `animateMotion`); background tracks draw in once; the header gains its shadow on scroll where scroll-driven animations exist; buttons lift, arrows slide, staff tiles lift on hover. `prefers-reduced-motion` shows the final state and hides the bus. New `app/ui/icons.tsx` (line icons) and `TextInput.tsx`; inputs have leading icons; the password toggle is an eye icon with the same accessible name; the note card sits on the map panel. The design-system search proposed a blue palette and the Lexend Mega font; the agent kept the amber/warm-grey palette and Nunito because they follow the reference the student chose. Ran in `Frontend/apps/web`: `npm run lint` (0 problems), `npm run typecheck` (pass), `npm test` (5 files, 22 tests pass), `npm run build` (pass); screenshots of `/login`, `/register` (1440 px), `/login` (390 px) and `/staff` checked. Headless screenshots are taken before the entrance animations end, so the staff and mobile captures were made from a copy of the HTML with animations disabled. Not run: the animations in a real browser, `make up` with `core`, a real sign-in.

**Human review and intervention:** The student asked for the changes and decides on the result; nothing was committed or pushed by the AI.

### PR-2026-11-29-04 — Titles without boxes and a calmer motion layer

- **Date used:** 2026-11-29
- **Text status:** normalized; the prompt was in Portuguese
- **Tool:** Claude Code (CLI), Claude Opus 5.5; skill `design-taste-frontend` (tasteskill 2.5.1, its rules only); headless Firefox for screenshots
- **Context:** the pages of PR-2026-11-29-03 on branch `005-web-pages`

**Prompt (normalized):** `/design-taste-frontend` "Improve it overall. I liked the line animation, keep it. I did not like the section titles inside boxes; I want them without boxes."

**Effect:** The skill is written for marketing sites (one section per screen, photographs, its own kit and a browser gate); the agent did not copy its kit or run its gate on these application pages and applied its rules instead. Page titles are now plain large type, left-aligned, with an amber stop under them; they rise once out of a mask on load and the lead and the form follow (new `app/ui/PageIntro.tsx`); the old staggered fade on every block and the pill boxes were removed. Motion follows the skill's numbers: buttons step 1 px on hover and sink 1 px with a 0.985 scale on press (150/120/90 ms), the hover fill moves 14% toward the ink, running-text links draw an underline left to right, fields show a 3 px soft ring; the staff tiles no longer move on hover because they are not links. The network map animation was kept as it was. The note card on the map panel was removed (the notes sit under the map); the home page became a split with the title on the left and the map on the right. A first screenshot showed the home title cut by the map; the title size and the mask were fixed. Ran in `Frontend/apps/web`: `npm run lint` (0 problems), `npm run typecheck` (pass), `npm test` (5 files, 22 tests pass), `npm run build` (pass); screenshots of `/login`, `/staff`, `/` at 1440 px and `/login`, `/` at 390 px checked (captured from a copy of the HTML with animations disabled). Not run: the animations in a real browser, the skill's gate.

**Human review and intervention:** The student chose to keep the line animation and to remove the boxes; nothing was committed or pushed by the AI.

### PR-2026-11-29-05 — Removed the notes, the river line and one sentence

- **Date used:** 2026-11-29
- **Text status:** normalized; the prompt was in Portuguese, with two screenshots
- **Tool:** Claude Code (CLI), Claude Opus 5.5
- **Context:** the pages of PR-2026-11-29-04 on branch `005-web-pages`

**Prompt (normalized):** "Remove this [the notes under the map], remove the wave under the lines in the map box, and remove the line 'Staff accounts are created by the operator.'; the rest looks fine."

**Effect:** `AuthPanel` now shows only the network diagram (marked decorative); the notes list and its styles were removed from the sign-in and registration pages; the grey river curve was removed from `NetworkMap`; the registration lead is now "It takes less than a minute." Ran in `Frontend/apps/web`: `npm run lint` (0 problems), `npm run typecheck` (pass), `npm test` (5 files, 22 tests pass), `npm run build` (pass). Not checked in a browser.

**Human review and intervention:** The student pointed at the elements to remove; nothing was committed or pushed by the AI.

### PR-2026-11-29-06 — Network backdrop with GSAP and a frosted-glass interface

- **Date used:** 2026-11-29
- **Text status:** normalized; the prompts were in Portuguese
- **Tool:** Claude Code (CLI), Claude Opus 5.5; GSAP 3.15.1; principles from the skills used earlier in the session (`ui-ux-pro-max`, `design-taste-frontend`, `emil-design-eng`); headless Firefox for screenshots
- **Context:** the pages of PR-2026-11-29-05 on branch `005-web-pages`

**Prompt (normalized):** "npm install gsap", then "Use it and the skills I gave you to make a better frontend. The design is not bad but it lacks the wow I wanted. Try something different. I want the navbar as a matte liquid glass."

**Effect:** Added `gsap` 3.15.1 (exact version) to `Frontend/apps/web/package.json` (`npm install --save-exact --ignore-scripts`; `npm audit` reported existing advisories, not changed). New concept: an invented bus network drawn full-bleed behind every page (`app/ui/NetworkBackdrop.tsx`, in the layout, so it animates once per visit): GSAP draws the four lines, the stops appear, then one bus per line runs its route and waits at every stop; the drawing drifts a few pixels with the pointer (fine pointers only); a pause button stops the buses (WCAG 2.2.2); "reduce motion" shows the finished drawing with no movement. A veil keeps text legible over the lines. Header, forms, tiles and footer are frosted glass (`backdrop-filter` blur and saturation, a light grain, inner highlights); the header is a floating pill whose light follows the pointer (`app/ui/GlassNav.tsx`). Titles use Bricolage Grotesque (self-hosted by `next/font`) and rise word by word (letter by letter on the home page) with `aria-label` on the `h1`. Removed `AuthPanel`, `NetworkMap` and `Tracks`. Ran in `Frontend/apps/web`: `npm run lint` (0 problems), `npm run typecheck` (pass), `npm test` (5 files, 22 tests pass), `npm run build` (pass); screenshots at 1440 px and 390 px from copies of the HTML with the final drawing forced (GSAP does not run in them). A first capture showed "Signin" without a space (the space sat inside the word mask) and lines too strong behind the text; both fixed. Not run: GSAP and the glass in a real browser, `make up` with `core`.

**Human review and intervention:** The student asked for the new direction; nothing was committed or pushed by the AI.

### PR-2026-11-29-07 — Backdrop: no pointer drift, pen-style drawing again

- **Date used:** 2026-11-29
- **Text status:** normalized; the prompt was in Portuguese
- **Tool:** Claude Code (CLI), Claude Opus 5.5; GSAP 3.15.1
- **Context:** `app/ui/NetworkBackdrop.tsx` from PR-2026-11-29-06

**Prompt (normalized):** "I do not like the background moving when I move the mouse. I preferred the earlier line animation, drawn like a sketch. I liked the moving dots and the navbar; everything else is fine."

**Effect:** Removed the pointer drift of the network drawing. The intro timeline now matches the earlier CSS drawing: each line traced in turn (1.1 s, ease-in-out, 0.15 s apart), then the stops appear in order from 0.9 s (scale 0.94 to 1, 35 ms apart) instead of in random order; the buses start after the stops, as before. Ran in `Frontend/apps/web`: `npm run lint`, `npm run typecheck`, `npm test` (22 tests pass), `npm run build` (pass). Not checked in a browser.

**Human review and intervention:** The student chose what to keep and what to change; nothing was committed or pushed by the AI.

### PR-2026-11-29-08 — Three-line network, real stroke lengths, hero title spacing

- **Date used:** 2026-11-29
- **Text status:** normalized; the prompt was in Portuguese, with a screenshot of the home page and of a reference network diagram
- **Tool:** Claude Code (CLI), Claude Opus 5.5; GSAP 3.15.1; headless Firefox for screenshots
- **Context:** `app/ui/NetworkBackdrop.tsx`, `app/ui/PageIntro.tsx`, `app/globals.css` from PR-2026-11-29-07

**Prompt (normalized):** "The lines still appear all at once. Look how bad 'MetroIsJustABus' looks; fix it. Remove the yellow line: the network has only three lines."

**Effect:** The drawing used `pathLength="1"` with a CSS dash of 1, which some browsers (likely Safari, the student's browser) do not apply to dashes, so the lines showed at once; the backdrop now measures each line with `getTotalLength()` and GSAP traces it in pixels (2.2 s each, 0.55 s apart), with the lines hidden until measured. The network now has three lines (green, blue, red) running in parallel on shared corridors with 45-degree bends and a V, after the layout of the reference diagram; the geometry and stops are invented (no station names). The hero title rose letter by letter, which broke the font's kerning and overlapped letters; it now rises by its parts (Metro, Is, Just, A, Bus) with lighter negative tracking. The footer's amber swatch was removed. Ran in `Frontend/apps/web`: `npm run lint`, `npm run typecheck`, `npm test` (22 tests pass), `npm run build` (pass); screenshots of `/` and `/login` at 1440 px with the final drawing forced. Not checked: the tracing in Safari or any real browser.

**Human review and intervention:** The student reported both problems and the three-line rule; nothing was committed or pushed by the AI.

### PR-2026-11-29-09 — Manual promotion to production (D-08)

- **Date used:** 2026-11-29
- **Text status:** normalized; the prompts were in Portuguese
- **Tool:** Claude Code (CLI), Claude Opus 5.5; GitHub CLI; ShellCheck (Docker image `koalaman/shellcheck:stable`)
- **Context:** `deploy.yml`, `rollback.yml`, `deploy.sh`, `check-workflows.sh`, `Pipeline.md` §11, spec 002 (`plan.md` D-07, `tasks.md`)

**Prompt (normalized):** the student asked why there are two deployments and whether it is wrong that a version passing the tests goes straight to production; the agent proposed options (manual promotion, a public repository for required reviewers, more automated gates); the student chose "option A" (manual promotion) and asked whether development should be restricted to the team and where the code uses the VM's IP.

**Effect:** On a new local branch `ci/promote-production` from `origin/main` (not committed or pushed by the AI): `deploy.yml` now deploys to development only and writes the commit status `deploy/development` (success or failure, `statuses: write`); new `promote.yml` (manual, from `main`, `production` environment, runner `metro-prod`) deploys the same SHA-tagged images; new `.github/scripts/promote-pick.sh` picks the newest commit on `main` that passed development, or checks a given SHA (format, on `main`, status success). Recorded decision D-08 in spec 002 `plan.md`, task T025 (`[~]`, not run on GitHub) in `tasks.md`, and rewrote the flow and approval paragraphs of `Pipeline.md` §11. Checks run: `check-workflows.sh` (4 files pass), YAML parse of the 4 workflows, ShellCheck on `promote-pick.sh`, `deploy.sh` and `check-workflows.sh` (exit 0), and `promote-pick.sh` against a stubbed GitHub API (newest passed commit chosen; a failed, a malformed and an off-main SHA refused). Not run: the workflows on GitHub or the VMs. The agent also answered that the application code never uses a VM address (only documentation does) and explained how development could be limited to the team; nothing changed for that.

**Human review and intervention:** The student chose the manual promotion; D-08 still needs the team's agreement. The student commits and pushes.

### PR-2026-11-29-10 — Define and complete T002 for ordered stops

- **Date used:** 2026-11-29
- **Text status:** normalized summary; original prompt was in Portuguese
- **Tool:** GitHub Copilot CLI; exact model not recorded
- **Context:** feature 001 tasks, `core` structured API errors and access contract, user request about distinguishing an empty result from a missing line

**Prompt (normalized):** "Document the T002 API contract and mark the task complete." The user then ratified A-01 and D-01 on behalf of the team so the T001 prerequisite could be closed.

**Effect:** Added `contracts/ordered-stops.md` with the public line-stops endpoint, ordered response, `LINE_NOT_FOUND` and `SERVICE_UNAVAILABLE` errors, and explicit handling for an existing line with no stops. Marked T001 and T002 complete in `tasks.md`; updated the specification, plan, validation, review addendum, checklist, feature index, and local Spec Kit feature pointer. No application code was changed.

**Human review and intervention:** The user ratified A-01 and D-01 on behalf of the team on 2026-11-29. The concrete demo seed data still needs to be checked against A-01 before feature acceptance.

### PR-2026-11-29-11 — Implement ordered stops consultation

- **Date used:** 2026-11-29
- **Text status:** normalized summary; original prompt was in Portuguese
- **Tool:** GitHub Copilot CLI; exact model not recorded
- **Context:** feature `001-query-sorted-stops`, tasks T006–T010, contract, and the existing `core` and web applications

**Prompt (normalized):** "Now that the documentation is complete, start implementing the code to finish feature 1."

**Effect:** Implemented public line-list and ordered-stop endpoints, structured not-found/unavailable errors, fictitious V3 demo data, and the passenger line-selection/stops pages. Added API, repository, migration, and web-flow tests; updated task and validation evidence. Targeted backend tests, web tests, lint, type-check, and build passed. Full backend verification was attempted but blocked because Docker was unavailable. No commit or push was made.

**Human review and intervention:** The user approved proceeding despite two unchecked reviewer-owned checklist items. Human confirmation of A-01 against the demo data and team approval of the specification remain pending.

### PR-2026-11-29-12 — Reconnect ordered-stops consultation to refreshed homepage

- **Date used:** 2026-11-29
- **Text status:** normalized; original prompt was in Portuguese
- **Tool:** GitHub Copilot CLI; exact model not recorded
- **Context:** branch `feat/001-ordered-stops` after integrating `main` (`88d4785`), feature 001 ordered-stops API, and feature 005's refreshed web homepage

**Prompt (normalized):** "Update the frontend to account for the changes introduced on `main` and connect it to the backend; the backend appears to be complete."

**Effect:** Connected the refreshed server-rendered homepage to the public `GET /api/v1/lines` endpoint and added line cards linking to each line's ordered stops. Added homepage success/unavailable tests, removed nested `<main>` markup from the stop page, and recorded T011 and its validation evidence. Resolved the prompt-log merge by preserving both sides' entries and assigning unique identifiers. No commit or push was made.

**Human review and intervention:** The user approved proceeding despite two reviewer-owned checklist items remaining unchecked. The user should review the integrated homepage and confirm the live Docker-backed flow; no deployment was performed.

### PR-2026-11-29-13 — Bound ordered-stops API requests

- **Date used:** 2026-11-29
- **Text status:** normalized; original prompt was in English and Portuguese
- **Tool:** GitHub Copilot CLI; exact model not recorded
- **Context:** PR #75 review feedback on `Frontend/apps/web/lib/core-api.ts` and the account client's existing five-second timeout

**Prompt (normalized):** "Apply the account client's five-second timeout to network consultations, covering both fetch and response-body reading; map timeouts to unavailable and add regression coverage for a stalled response."

**Effect:** Added `AbortSignal.timeout(5000)` to public network reads and mapped timeouts during fetch or body consumption to `unavailable`. Added stalled-fetch and stalled-body tests; the web suite (32 tests), lint, type-check, and build passed. Updated feature task and validation evidence. No commit or push was made.

**Human review and intervention:** The change addresses reviewer feedback on PR #75; the user should review it before the PR is updated.

### PR-2026-11-29-14 — Home page network map that the background shrinks into (001)

- **Date used:** 2026-11-29
- **Text status:** normalized; the prompts were in Portuguese, with two reference screenshots (a schematic network map and a station card beside it)
- **Tool:** Claude Code (CLI), Claude Opus 5.5; GSAP 3.15.1 with ScrollTrigger; design guidance from the skills used earlier (`emil-design-eng`, `design-taste-frontend`, `ui-ux-pro-max`); Playwright 1.57 with Chromium in a scratch folder (not a project dependency) and a stub of `core` for the visual check
- **Context:** branch `feat/001-ordered-stops` (PR #75 by @hramos08) at `3700286`: `lib/core-api.ts`, the V3 demo network, `page.tsx`, `AvailableLines.tsx`, the tests; `app/ui/NetworkBackdrop.tsx` from PR-2026-11-29-08

**Prompt (normalized):** "I want to help my colleague with his pull request. When you scroll down, the background lines shrink to a set size like this map, then all the stops appear and can be clicked, showing information like this card. Use the design skills, make the animation smooth and nice. Keep the buses moving from station to station. Remove the pause button." The agent asked where the stop data should come from (the API has only names: no status, points of interest or photographs); the student chose "the colleague's API" and "work locally on his branch".

**Effect:** Working tree of `feat/001-ordered-stops`, nothing committed or pushed by the AI. New `app/ui/network-geometry.ts` places up to three lines from `core` on the drawing's shapes in `core`'s order (a stop on two lines sits where they run side by side); new `app/ui/network-store.ts` shares the data, the map frame and the chosen stop between the background and the page; new route `app/api/network/route.ts` returns every line with its stops from Hugo's `getLines`/`getLineStops` (503 when `core` is unavailable or slow, 502 on an unexpected answer); new `app/NetworkMapSection.tsx` on the home page between the hero and "Available lines": as the page scrolls, `NetworkBackdrop` shrinks the whole drawing into the map frame (ScrollTrigger progress, eased and smoothed on the GSAP ticker; clip-path on the stage, transform on the drawing), the page around it clears, lines without data fade out and the others draw back to their terminal stops; then the stops become buttons and a card shows the stop's name, the lines serving it, its position on each line ("Stop 1 of 3") and a link to that line's stops page. The buses now stop at the real stops; the pause button was removed at the student's request; stop markers and buses keep a readable size on small screens. The card shows nothing that `core` does not provide (no status, points of interest or photographs). Hugo's files and tests were not changed; the map loads its data in the browser so his home page test, which mocks only `getLines`, is unaffected. New `tests/network-map.test.ts` (7 tests: order kept on every line, stops inside the view, a shared stop placed once with both lines and positions, only three lines drawn, the route's 200 and 503 answers). Ran in `Frontend/apps/web`: `npm run lint` (0 problems), `npm run typecheck` (pass), `npm test` (8 files, 39 tests pass), `npm run build` (pass); Playwright at 1440x900 and 390x844 against a stub `core` serving the V3 demo data: the map becomes ready after scrolling, clicking "Central Station" shows Line 1 (stop 1 of 3) and Line 2 (stop 1 of 2), no console errors. The browser check found two defects, both fixed: on a phone the "slice" drawing was cut off by the svg box when shrunk, and stop markers became about 1 px. Not run: against the real `core`, Safari, a screen reader.

**Human review and intervention:** The student chose the data source and the branch; @hramos08 (feature owner) still has to agree with the changes before they are pushed to his pull request. The student commits and pushes.

### PR-2026-11-29-15 — Map without a box; lines that open in place (001)

- **Date used:** 2026-11-29
- **Text status:** normalized; the prompt was in Portuguese, with two screenshots
- **Tool:** Claude Code (CLI), Claude Opus 5.5; GSAP 3.15.1 (Flip); Playwright with Chromium in a scratch folder and the stub `core`
- **Context:** the work of PR-2026-11-29-14 on `feat/001-ordered-stops`; `AvailableLines.tsx` (by @hramos08) and its tests

**Prompt (normalized):** "I loved the animation, I just do not like the rectangle around the lines; change that. Also change how lines are shown: when I click one of the line cards it should expand and show the whole line with its stops."

**Effect:** The map has no panel or outline any more: the lines sit on the page (`--map` no longer paints a background; the frame's outline was removed). `AvailableLines.tsx` became a client component: when the page already holds the network (loaded by the map), "View stops for Line N" opens the card in place: the card takes the full row (GSAP Flip animates every card to its new place), the line is drawn left to right in its colour and the stops appear in `core`'s order with leaning names, and a stop shared with another line shows that line; on a phone the route runs down the card. Without the network data or without JavaScript the link still goes to `/lines/{id}/stops`, so Hugo's tests (link name and `href`) pass unchanged. The network store now also keeps every line with its stops. New `tests/available-lines-open.test.tsx` (2 tests); it found a crash where `window.matchMedia` does not exist, fixed in the component. Ran in `Frontend/apps/web`: `npm run lint`, `npm run typecheck`, `npm test` (10 files, 41 tests pass), `npm run build` (pass); Playwright at 1440x900 and 390x844 with the stub `core`: map without a box, Line 1 opened in place with Central Station, Museum, University and the Line 2 interchange, no console errors, the page did not navigate. A first capture showed the route bar running past the first and last stops; fixed. Not run: against the real `core`, Safari.

**Human review and intervention:** The student asked for both changes; @hramos08 still has to agree, since `AvailableLines.tsx` is part of his feature. The student commits and pushes.

### PR-2026-11-29-16 — Decorative buses restored; lines open on top of the page (001)

- **Date used:** 2026-11-29
- **Text status:** normalized; the prompt was in Portuguese
- **Tool:** Claude Code (CLI), Claude Opus 5.5; GSAP 3.15.1 (Flip); Playwright with Chromium in a scratch folder and the stub `core`
- **Context:** the work of PR-2026-11-29-15 on `feat/001-ordered-stops`

**Prompt (normalized):** "Roll that back, the dots moving on the lines got all messed up; fix it. And my goal for Available lines was to open on top, not below."

**Effect:** Since PR-2026-11-29-14 the buses and stops behind the page used the few real stops as soon as the network loaded, which changed the top of the home page; now the decorative stops and buses are always drawn as before (40 stops, three buses), and the real stops with their own buses are a second layer that cross-fades in only while the drawing shrinks into the map (`--map`). A line card now opens on top of the page: the card grows out of its place into a panel in a modal `<dialog>` (GSAP Flip; blurred backdrop), with the route, a link to the stops page, a Close button, Escape and click outside; closing shrinks the panel back into its card and returns focus to the link; the other cards stay where they are. Without the network data or without JavaScript the link still goes to the stops page; Hugo's tests are unchanged. The agent's own test `tests/available-lines-open.test.tsx` was rewritten for the dialog. Ran in `Frontend/apps/web`: `npm run lint`, `npm run typecheck`, `npm test` (10 files, 41 tests pass), `npm run build`; Playwright at 1440x900 and 390x844: decorative layer visible at the top (data layer at opacity 0), data layer at opacity 1 in the map, dialog opened and closed by Escape with focus back on "View stops for Line 1", no console errors. A capture showed the phone route on one row (a desktop grid rule overriding the vertical layout); fixed. Not run: against the real `core`, Safari, a screen reader.

**Human review and intervention:** The student reported both problems; @hramos08 still has to agree. The student commits and pushes.

### PR-2026-11-29-17 — Real network stops, buses that follow the lines, no stops page in the UI (001)

- **Date used:** 2026-11-29
- **Text status:** normalized; the prompt was in Portuguese, with the Metro Mondego network diagram as an image
- **Tool:** Claude Code (CLI), Claude Opus 5.5; JDK 21 in Docker (`eclipse-temurin:21-jdk`) for `core`; Playwright with Chromium in a scratch folder and a stub `core` serving the new seed
- **Context:** the work of PR-2026-11-29-16 on `feat/001-ordered-stops`; `V3__seed_demo_network.sql` and the `core` tests that read it; Q-08 in `Structure.md`

**Prompt (normalized):** "I don't want a page for the lines, I only want to show them like this. Put in all the stops and remove the ones there now; you have all the stops in this image. Also the moving circles in the small map have the same error as when it was big; fix that." The agent pointed out that Q-08 says the demo data are fictitious; the student chose to use the real stops and change Q-08.

**Effect:** `V3` now seeds three lines (line-1 República – Serpins, line-2 Coimbra-B – Serpins, line-3 Coimbra-B – República) and 36 stops from the diagram (Alto de São João left out: under construction, no status in the model); the two `core` tests that check the seed (`JdbcNetworkRepositoryTest`, `OrderedStopsApiIntegrationTest`) were updated to the new data; Q-08 change recorded in `Structure.md` §4.1 as pending team agreement. Map: the red shape now runs from the north end to the east end like line 1; stop placement rewritten (the line with most stops is spread by groups of shared stops so Aeminium lands on the junction; other lines anchor on shared stops); names placed as on the diagram (leaning above flat stretches, left of down-going and right of up-going diagonals, small text with a halo); only Aeminium is drawn as an interchange; stop markers capped so a long line does not look dashed on a phone. The buses in the map now follow the line between stops, bends included (`wayAlong`), instead of crossing in a straight line; measured in Chromium, they stay within 2 units of a line. No links to the stops page in the map card or in the line panel (the page `/lines/{id}/stops` and the "View stops" fallback link are Hugo's and were left in place). In the line panel, other lines are shown only where they join or leave the line, and lines with more than 12 stops are listed top to bottom with their own scroll. Agent's tests rewritten for the real network (`tests/network-map.test.ts`, `tests/available-lines-open.test.tsx`). Ran: in a JDK 21 container, the five ordered-stops test classes of `core` (16 tests, 0 Checkstyle violations, BUILD SUCCESS, on H2); in `Frontend/apps/web`, `npm run lint`, `npm run typecheck`, `npm test` (10 files, 43 tests pass), `npm run build`; Playwright at 1440x900 and 390x844. Not run: `./mvnw verify` with PostgreSQL (Testcontainers), the real `core`, Safari.

**Human review and intervention:** The student chose to change Q-08 and supplied the diagram; the team and @hramos08 (owner of 001 and of `V3`) still have to agree. Local databases that already ran the old `V3` must be reset (`make reset`) because the migration's checksum changed. The student commits and pushes.

### PR-2026-11-30-01 — Next steps for CI/CD and recording permission tests T2, T4, T9 (002)

- **Date used:** 2026-11-30
- **Text status:** normalized; the prompts were in Portuguese
- **Tool:** Claude Code (CLI), Claude Opus 5.5; `gh` CLI (read-only queries)
- **Context:** `Team-Plan.md`, `002-ci-cd-pipeline/tasks.md`, `Pipeline.md` §5, §6, §9 and §11, `.github/scripts/deploy.sh`, `rollback.yml`, the active ruleset and the review history of PRs #73 and #74

**Prompt (normalized):** "Does PR #75 close any issue?", "What can I do now, apart from this PR?", "Explain how to do the recovery demonstration and the permission tests", "I had already checked T2, T9 and T4.", "Prepare T6, T7 and T8", "Shouldn't I also test the rollback?" The agent found that PR #75 links no issue (suggested `Closes #17`, `Refs #16`), that the ruleset of T005 has been active since 2026-11-10, proposed a plan for T006, T016 and T024 (break the core image's health check, not the code, so CI passes and the deployment fails), and noted that T3 and T5 cannot run as written because `CODEOWNERS` lists all five members on every path since 2026-11-17.

**Effect:** `Pipeline.md` §6: results of T2 (checked by the student), T4 (PR #74) and T9 (PR #73) recorded from the GitHub review history; then T1 and T10, run by the student from the terminal and pasted into the session (the first T1 attempt was rejected by git as non-fast-forward because the local `main` was stale, so it was repeated after a fetch). The agent prepared the T6/T7 and T8 test files in the git-ignored `.local/permission-tests/` and checked them locally (the guard reports both violations; gitleaks with `.gitleaks.toml` finds the fake key); the student opened draft PRs #76 and #77 and closed them without merging; results T6 to T8 recorded. T024 second part: the student ran the Rollback workflow on development twice and pasted the VM output; recorded in `Pipeline.md` §11 and §9. `tasks.md` of 002: T005 done, T006 and T024 partly done. Then the recovery test: the agent prepared branch `test/t016-broken-health` (the `core` image `HEALTHCHECK` asks for `/health-broken`, with a comment that it is deliberate); the student committed it, opened PR #78 and merged it after a review; the agent followed the CI and Deploy runs with `gh` and read the deploy log (failure and automatic return to `e3c99a5`); the student pasted the VM output, ran *Promote to production* with the broken SHA (refused) and merged the revert, PR #79 (deploy green). Recorded in `Pipeline.md` §11; T016, T024 and T025 marked done.

**Human review and intervention:** The student ran T2, T4 and T9 and confirmed them; The student chose to keep the shared `CODEOWNERS` (option explained by the agent: T3 and T5 then do not apply, and any member can approve CI/CD and `CODEOWNERS` changes), so T3 and T5 are recorded as not applicable and T006 as done; T016, T024 and T025 were then run with the student's merges and checks on the VM; production was never changed during the tests. The student commits and pushes.

### PR-2026-11-30-02 — Official Maven Wrapper and Dependabot for npm and Maven (002 T017, T018)

- **Date used:** 2026-11-30
- **Text status:** normalized; the prompt was in Portuguese
- **Tool:** Claude Code (CLI), Claude Opus 5.5; Docker (`maven:3.9.11-eclipse-temurin-21` to generate the wrapper, `eclipse-temurin:21-jdk` to run it)
- **Context:** `002-ci-cd-pipeline/tasks.md` (T017, T018), `.github/dependabot.yml`, `Backend/services/core/mvnw`, `.github/scripts/build-component.sh`

**Prompt (normalized):** "Let's do the first one (T017 and T018) and then the second (feature 008). Paulo is busy with other projects, so I can do 007 for him since it is linked to mine; tell me the issues I have to assign to myself."

**Effect:** `core` now uses the official Apache Maven Wrapper 3.3.4 (`only-script`: `mvnw` and `mvnw.cmd`, no JAR), still Maven 3.9.11; `maven-wrapper.properties` pins `distributionSha256Sum` (the archive's SHA-512 was first checked against the one published on Maven Central). `dependabot.yml` adds npm (`Frontend/apps/web`) and Maven (`Backend/services/core`), one grouped pull request per ecosystem per month. Ran: `./mvnw -B -ntp verify` in `eclipse-temurin:21-jdk` (78 tests, 0 failures, Checkstyle, BUILD SUCCESS); the wrapper with a wrong checksum stops with "Failed to validate Maven distribution SHA-256"; the YAML parses. Not run: Dependabot on GitHub. T017 and T018 marked done. Corrected later in the session (PR-2026-11-30-03): the pinned checksum was removed, because the wrapper downloads the `.tar.gz` instead of the `.zip` where `unzip` is missing (the JDK container of `scripts/verify-local.sh`) and the check then fails; the earlier test had installed `unzip`.

**Human review and intervention:** The student commits and pushes. The student first considered taking over feature 007, then kept it with @Paulo71092 (issues #25 to #27 assigned back to him) and took over U6 instead (PR-2026-11-30-03).

### PR-2026-11-30-03 — Platform skeleton U6: ticketing, notification, RabbitMQ and the Nginx gateway

- **Date used:** 2026-11-30
- **Text status:** normalized; the prompts were in Portuguese
- **Tool:** Claude Code (CLI), Claude Opus 5.5; Docker (JDK 21 and Maven containers, `make up`), ShellCheck in Docker, `gh`
- **Context:** `Team-Plan.md` (U6, section 6), `tech-stack.md`, `infra/dev/compose.yaml`, `infra/local/compose.override.yaml`, `Makefile`, `scripts/verify-local.sh`, `.github/scripts/deploy.sh`, `deploy.yml`, `promote.yml`, `rollback.yml`, `core` as the model for the new services

**Prompt (normalized):** "So let's do this: assign the issues back to Paulo and I take U6." Asked by the agent, the student chose Nginx over Traefik for the gateway and the whole of U6 in one pull request.

**Effect:** Issues #25 to #27 assigned back to @Paulo71092 (with `gh`). New Spring Boot 4.1.1 skeletons `ticketing` (`metro.ticketing`) and `notification` (`metro.notification`): `/health`, a context test and a health test, Checkstyle (copy of core's rules), Maven Wrapper, Dockerfile like core's, README (notification: in-app only, Q-03). `compose.yaml`: RabbitMQ 4.1 (user `metro`, password from the new secret `RABBITMQ_PASSWORD`, no published port), the two services (database, RabbitMQ and `METRO_JWT_PUBLIC_KEY` settings passed for later features; no published port) and the Nginx 1.28 gateway on port 80 (`infra/dev/gateway/nginx.conf`: `/` to web, `/api/ticketing/` and `/api/notification/` with the prefix removed, `/gateway/health`; upstreams resolved per request so a missing service answers 502); web no longer publishes port 80. `deploy.sh`: requires `RABBITMQ_PASSWORD`; runs `ticketing` and `notification` only when their images exist for the version (a rollback to a commit before U6 runs without them); checks the gateway and the services through it. The three workflows pass the secret and the variable; `deploy.yml` also checks the two new images exist. `Makefile` and the local override build and run the whole stack (gateway on port 8000 locally, RabbitMQ password and public key generated in `.local/`); `verify-local.sh` verifies the three services. Wrapper fix of PR-2026-11-30-02 (checksum removed). Docs: `tech-stack.md` (Nginx and why), `Pipeline.md` §11 (stack, checks, new secret, access through port 80), `Team-Plan.md` (U6 taken over, in progress), 002 task T026 (not yet run on the VMs).

Ran: `./mvnw -B -ntp verify` in `eclipse-temurin:21-jdk` without `unzip` for `ticketing` and `notification` (2 tests each, Checkstyle, BUILD SUCCESS) and `core` (78 tests, with the Docker socket for Testcontainers); `nginx -t` on the gateway configuration; `make up` on a Mac (all seven containers healthy) and `make health` (core, web, gateway, `/api/ticketing/health` and `/api/notification/health` through the gateway answered; web's `/api/network` still reached through the gateway; an unknown path answered 404); the Workflow guard; ShellCheck; `deploy.sh` with a Docker test double in four cases (deploy, rollback to a version without the new services, rollback back, failed deploy with automatic return). A first run of the test double on the Mac's bash 3.2 found that an empty array broke `set -u`; fixed. Not run: CI on GitHub, the deployment on the VMs (needs the secret `RABBITMQ_PASSWORD` in both environments first), Testcontainers with RabbitMQ.

**Human review and intervention:** The student chose Nginx and the scope. Before merging, the student must create the secret `RABBITMQ_PASSWORD` in the `development` and `production` environments (different random values). U6 was @Paulo71092's item; the change of owner should be confirmed with him. The student commits and pushes.

### PR-2026-12-01-01 — U6 checked on development; Dependabot limited after a failed npm update

- **Date used:** 2026-12-01
- **Text status:** normalized; the prompts were in Portuguese
- **Tool:** Claude Code (CLI), Claude Opus 5.5; `gh`
- **Context:** merge of PR #81 (U6), its CI and Deploy runs, the Dependabot PRs #82 to #84, `.github/dependabot.yml`

**Prompt (normalized):** "I merged, check whether the deploy is green", then the output of `docker ps` and the two health checks on the development VM, and "Dependabot failed on one of the PRs".

**Effect:** The agent read the CI run (all three backends tested, four images published) and Deploy run 46547031894 (green, 70 s); the student's VM output showed seven healthy containers and both services answering through the gateway. Recorded in `Pipeline.md` §11; U6 ticked in `Team-Plan.md`; 002 T026 partly done (production and a rollback on the VM still to do). Dependabot had opened #82 (Actions), #83 (Maven) and #84 (npm) as soon as its configuration reached `main` (T018 confirmed). #84 failed CI: `typescript-eslint does not support TS 7.0`, and ESLint 10 conflicts with the plugins of `eslint-config-next`; it also moved `@types/node` to 26 while the image runs Node 22. `dependabot.yml`: npm now gets minor and patch updates only (majors upgraded by hand), and Maven covers `core`, `ticketing` and `notification` in one PR (#83 only updated `core`, which would have left the services on different Spring Boot versions).

**Human review and intervention:** The student merged #81 and checked the VM. The student decides on #82 to #84 (suggested: close #83 and #84 so Dependabot recreates them with the new configuration; review #82, which changes major versions of `actions/checkout` and `docker/login-action` in the deployment workflows). The student commits and pushes.

### PR-2026-11-30-04 — Start planning network and timetables (003)

- **Date used:** 2026-11-30
- **Text status:** normalized; the prompt was in Portuguese
- **Tool:** GitHub Copilot CLI; exact model not recorded
- **Context:** feature 003 is assigned to @hramos08 in `Team-Plan.md`; PR #75 is merged; Q-08 currently has a proposed real Metro Mondego network change pending team agreement

**Prompt (normalized):** "We decided to use three real lines and obtain their timetables from the official website. Create a branch to start planning."

**Effect:** Created branch `feat/003-network-and-timetables` from `main` (`a35a583`). After the user confirmed the three lines, official source links, weekdays/Saturdays/Sundays and holidays, and both directions, created the feature 003 specification, checklist, research, data model, public/staff contracts, quickstart, and technical plan; amended Q-08 in `Structure.md`; updated U7 and feature status references in `Team-Plan.md`; and indexed feature 003 in `.ai/sdd/specs/README.md`. The user approved superseding A-01; updated the feature 001 specification and v2 stops contract, and recorded that its existing one-direction implementation and validation remain incomplete for the expanded scope. The official page and both PDFs were checked: the suburban document has six pages with both directions and the three service-day categories; the urban document has one page with its service-day categories. PDF metadata dates are 2026-11-16 and 2026-11-09, but no effective date was identified; exact row mapping and effective date must be confirmed before importing the data. The planning script initially selected feature 001 when run on `main`; after switching to the feature branch and updating `.specify/feature.json`, setup completed against feature 003.

**Human review and intervention:** The user reports the team's decision, confirmed the three proposed routes, official timetable sources, service-day categories, and both directions, and approved revising A-01 to give each published direction its own ordered stop sequence. The user also approved updating the affected feature 001 specification and contract. The specification checklist passed; the technical plan and design artifacts were created. No implementation or tests were run; the official trip data and effective date still need human confirmation before import, and the U4 event contract remains a prerequisite for schedule-change publication.

### PR-2026-12-01-02 — Implement network and timetable consultation (003)

- **Date used:** 2026-12-01
- **Text status:** reconstructed from summarized conversation; original request was in Portuguese
- **Tool:** GitHub Copilot CLI; exact model not recorded
- **Context:** implementation of `.ai/sdd/specs/003-network-and-timetables/` on `feat/003-network-and-timetables`

**Prompt (reconstructed):** "Agora que a planificação foi finalizada poderias fazer a parte do código desta feature."

**Effect:** Added the V4 directional-network/timetable schema, direction-aware public v2 network and timetable APIs, timetable query behavior, passenger direction/timetable UI, focused tests, and an implementation task list. Updated the timetable contract and recorded validation evidence. Targeted core API tests passed (6 tests); web tests passed (47 tests), lint, typecheck, and production build passed. Full `./mvnw verify` later passed (85 tests) after Docker became available. No verified official timetable seed data or staff maintenance/event publication was added.

**Human review and intervention:** The user supplied the official trip planner, travel/schedules pages, and both timetable PDF URLs; exact directional stop sequences, official trip-to-line/direction mapping, and the initial effective service date still need confirmation. The user confirmed U4's `ScheduleChanged` contract is pending and publication must not be implemented without it. Later, the user authorized synthetic times only in test/local fixtures, never as official passenger data; test fixtures now label them clearly. PostgreSQL migration verification, Playwright, and local-stack acceptance checks remain outstanding; the feature is not complete.

### PR-2026-12-01-03 — Restore the Metro Mondego stops in the local database

- **Date used:** 2026-12-01
- **Text status:** normalized from Portuguese
- **Tool:** GitHub Copilot CLI; exact model not recorded
- **Context:** local Compose startup failed because the old database volume had the original V3 checksum and demo network rows.

**Prompt (normalized):** "Restore the stops that were there instead of what it is doing."

**Effect:** The user chose to keep the Metro Mondego network and repair the old database with a forward migration, without changing V3 or deleting the volume. Added V5 to replace the exact old two-line demo seed with the current three-line network; added PostgreSQL migration coverage and a `make repair-local` command for this known local-only checksum mismatch. Ran Flyway repair on the local `core` schema and `make up`; V4/V5 applied successfully. Verified line stop counts of 31/32/9, no remaining legacy demo stops, and all service healthchecks.

**Human review and intervention:** The user selected the non-destructive migration path and kept the Metro Mondego stops. `make repair-local` is local-only; it must not be used on shared or production databases. Official directional seed data and timetable effective date remain pending.

### PR-2026-12-01-03 — Map stops on the 003 branch, and the official Metro Mondego timetables (003 T009, T017)

- **Date used:** 2026-12-01
- **Text status:** normalized; the prompts were in Portuguese
- **Tool:** Claude Code (CLI), Claude Opus 5.5; `curl` to the public planner; Docker (stack of the 003 branch as compose project `metro-003`, JDK 21 with Testcontainers); Playwright with Chromium outside the repository for screenshots
- **Context:** branch `feat/003-network-and-timetables` of @hramos08 (V4, V5, the v2 directional API, the passenger pages), `network-geometry.ts`, the public files of https://planearviagem.metromondego.pt

**Prompts (normalized):** "Let's go to my colleague's branch and fix the frontend: the stops do not appear as in ours. Migrate these changes there." Then: "https://planearviagem.metromondego.pt — see if you can get the real timetables and put them there." Asked how the five services of the source (S1, S2, U1, U2, U3) relate to our three lines, the student answered: "There are only three lines; S1 and S2 are the suburban services that go to Serpins, the urban ones only go to Vale das Flores", and chose the publication date of the data as the effective date.

**Effect:** Cause of the missing stops: the branch reads stops per direction (v2), but no migration seeded any direction (T009 open), so every line came back with no stops. Frontend: a line without directions now uses the whole-line stops of v1 on the map, in the line dialog and on the stops page (`getLineStopsWithoutDirection`; tests for the route and the dialog). Data: `scripts/metro-mondego/build_seed.py` turns the planner's files into V6 (six directions with their stops; line-3 corrected, without Aeminium, in v1 too) and V7 (18 versions, 1025 trips, 16162 stop times, with source and dates). Map: with the real line-3 the layout's only junction was no longer Aeminium, so stops served by one line between two shared stretches now get room at the border of the corridors, and interchanges are computed from the data (Arnado, Loja de Cidadão, Portagem). Tests whose expectations were the old line-3 (`JdbcNetworkRepositoryTest`, `OrderedStopsApiIntegrationTest`, the map test fixture) and the latest Flyway version were updated to the official data; new `OfficialTimetableSeedTest`; new checks of the seeded directions.

Ran: web `npm test` (10 files, 50 tests), lint, typecheck, build; core `./mvnw -B -ntp verify` with Testcontainers (87 tests, 0 Checkstyle violations); the branch's stack with its database already at V5: Flyway applied V6 and V7, `/api/v2/lines` returned two directions per line, `/api/network` 31, 32 and 8 stops, the line-3 weekday timetable 72 trips (05:25 to 23:52); screenshots of the map (green leaves at Arnado, red joins at Portagem) and of the timetable page. Not run: the deployment.

**Human review and intervention:** The student chose the mapping of services to lines and the effective date. The work is on @hramos08's branch: he has to agree with V6 and V7 (his tasks T009 and T017) and with the line-3 correction. The data come from a public planner of Metro Mondego; their use for this course project should be mentioned in the report. The student commits and pushes.

Follow-up prompt (normalized): "It does not show the timetables, so what was supposed to appear? Fix those buttons: I want only one, as before, and inside the pop-up the person can change the direction." Effect: each line card has one *View stops* action again (to `/lines/{id}/stops` without JavaScript, where the direction is chosen); the dialog opens in the line's first direction and has a direction switch (one pill per direction, the chosen one in the line's colour). The tests of the 003 branch that expected one link per direction (`available-lines-open`, `ordered-stops`, `page`) were changed to the single action, because the student changed that interface; a new test covers the switch. Ran: web tests (10 files, 51 tests), lint, typecheck, build; `make up` and screenshots at 1440x900 and 390x844. The timetables are in the database and on the page `/lines/{id}/timetables`, which the home page does not link to.

Follow-up prompt (normalized): "Additional changes: República does not have the lines right; Coimbra-B is on top of the card; Colégios and Parque should move to the other side so Portagem and Aeminium are placed well; Corvo should be at the bottom." Effect in `network-geometry.ts`: the first and last stops sit `2 × GAP` inside the drawing's edge, so two lines that end together (República, Serpins) face each other across the corridor; lines that start at the west end start 110 units later, clear of the stop card; the last stop before the bottom of a V is moved onto the tip and its name goes below (new label `down`, CSS `.map-stop--down`), so Corvo sits on the tip; going down from an interchange, the names of the shared stops that follow move to the right (Parque), or lean above when the stop is on the corner into a flat stretch (Colégios). Ran: web tests (51), lint, typecheck; `make up` and screenshots at 1280, 1440 and 1920 wide.

Follow-up prompt (normalized): "In View stops I want a slide animation on the direction switch and without that thin arrow that does not match the design; when closing, the cards close behind the other cards. Parque is badly placed. After a refresh at the map, the rounded edges only appear after a small scroll. Once the map is fixed in place I do not want it to move when I scroll, only when scrolling back to the hero." Effect: the direction switch shows "To <destination>" (the full "<origin> to <destination>" stays as the accessible name) and a pill in the line's colour slides under the chosen direction (transform and width, 340 ms ease-out, none with reduced motion); the closing card flies back with `zIndex: 40` (GSAP Flip), over its neighbours; Parque leans above the line like Colégios; `NetworkBackdrop` reads the scroll progress every frame and measures again on `load` (the restored scroll position after a reload sends no scroll event), and re-applies the line trims when the intro ends, so the framed map appears without scrolling; once the drawing has filled the frame it stays docked until the page is scrolled back most of the way to the hero (below 35 % of the shrink). Ran: web tests (51), lint, typecheck; Playwright on `make up`: reload at the map (framed, no scroll), docked value stays 1 after scrolling down and a little up, a frame in the middle of the slide, and the closing card over its neighbours.

Follow-up prompt (normalized): "When I open the line, the switch only gets its colour after clicking a direction: fix it. Then, in the stop card, instead of 'Lines serving this stop' show the lines as small tips under the name, and show the next departures at the local time of Portugal, with a button to see more timetables that goes to a timetables page with all the timetables of all lines, with a nice design and animations." Effect: the switch is measured after the dialog opens (a closed dialog has no layout, so the pill had size 0). Stop card: line tips under the name (as in the footer); `StationDepartures` shows the next six departures from `/api/departures` (each trip's own destination, time and wait; refreshed every minute; skeleton while loading) and a *See all timetables* link to `/timetables?stop=…`. New `lib/service-day.ts`: date and minute in Lisbon, and the service day of a date; the official planner names its Sunday timetable "Sundays and public holidays", so national public holidays of the Portuguese Labour Code (Easter-based ones computed) use it, municipal holidays not (assumption to confirm). New `lib/departures.ts` (trips of yesterday after midnight count this morning; trips ending at the stop are arrivals, left out), `lib/timetable-cache.ts` (10 minutes), routes `/api/departures` and `/api/timetable`. New page `/timetables`: line, direction and service day as segmented choices with a sliding pill in the line's colour (`ui/Segmented.tsx`), the direction's stops on a rail, the times at the chosen stop grouped by hour (gone times dimmed and the next one marked on today's service day), letters for trips that end before the end of the direction, a trip's full stop times on click, the source link; entrance animations, all off with reduced motion. New `tests/timetables.test.ts` (8 tests). Ran: web tests (11 files, 59 tests), lint, typecheck, build; `make up`; `/api/departures?stopId=stop-coimbra-b` on 2026-12-01 at 03:30 answered the Sunday-and-holiday service (first departure 05:50 to Serpins); screenshots of the card and of the page at 1440 and 390 wide.

Follow-up prompts (normalized): "The line choice must wrap its three options; and the table does not look right: rather let the person choose the departure stop, the arrival stop and the time, then show the best options for that time." And: "The card is too big: show only the first three options instead of six; the card must always have the same size." Effect: the timetables page is now a journey planner. `lib/journeys.ts` plans direct trips and trips with one change (at least 2 minutes to change, an assumption), keeps only useful journeys (none leaving earlier and arriving later than another, no change when a direct trip is as good) and the next five; route `/api/journeys` (from, to, service day, time); `app/timetables/JourneyPlanner.tsx`: origin and destination (swap button), time with *Now*, service day, result cards (departure and arrival, duration, line tips, "Direct" or "Change at …", wait on today's service day) that open into their stops with the change time, *Earlier* and *Later*. The hour-grid board (`TimetableBoard`, `lib/timetable-board.ts`, `/api/timetable`) was removed. Segmented choices take only the width of their options. The stop card shows three departures and has a fixed height (456 px); long names use a smaller size so they fit in two lines; the card links to `/timetables?from=<stop>`. Tests: journeys (direct, one change with the change time, same stop) and `/api/journeys` replace the board tests. Ran: web tests (62), lint, typecheck; `make up`; Aeminium to República on a weekday from 08:00 gave changes at Portagem and at Arnado; the card measured 300×456 for four stops including the longest name, without overflow; screenshots of the planner at 1440 and 390 wide.

Follow-up prompt (normalized, `/ui-ux-pro-max`): "Look closely at the timetables part: nicer animations and better harmony; I am not sure I liked the display; make it more beautiful with better animations, using the skills I gave you." The agent queried the skill (GSAP stagger guidance: small per-item delays, ease-out, reduced motion) and redesigned the planner: two columns, a sticky trip card on the left (origin and destination on a dotted route line with a ring and an amber dot, swap button on the line, time with *Now*, the service day in three equal columns) and the results on the right (title "origin — destination"; each journey drawn as a bar of its legs in the lines' colours, sized by time, with the change wait dotted; the bar draws itself leg by leg; later trips rise from below and earlier ones drop from above; cards lift on hover; opening a journey unfolds its stops in cascade; long legs show their ends and a "n stops in between" button; the wait chip turns amber within 15 minutes; an empty state with a small route that draws itself). Cards are nearly opaque with a blur, so the network drawing behind the page no longer shows through. All motion is off with reduced motion. Ran: web tests (62), lint, typecheck; `make up`; screenshots at 1440 and 390 wide.

Follow-up prompt (normalized): "I don't like this [the black-to-amber dash between the two names]. The title and the left column should always stay fixed and only the right column should scroll. I liked the new animations. I'm not sure about the Weekdays / Saturday / Sunday & holidays choice: make a nicer card. And I don't like this card [the empty 'Where to?' box]." Effect: on wide screens the planner fills the window: the title and the trip card stay still and only the results column scrolls (with a soft fade at its edges); on phones everything stacks. The results title reads "origin to destination" with a quiet "to". The day choice is three small cards (Mon–Fri / Sat / Sun with a caption, an amber dot on today) with the dark selection sliding between them (`Segmented` variant `tiles`). The empty state lists quick trips (each line end to end, both directions, with the line's colour) that fill origin and destination in one click. A page-level `page` class that doubled the top padding was removed. While editing, a replacement in `globals.css` that ended at an earlier `@keyframes rise-in` duplicated part of the file; the file was rebuilt from its parts and checked section by section (each section once, the duplicated keyframes removed). Ran: web tests (62), lint, build; `make up`; Playwright: the left column stays at y = 112 after scrolling over the results, whose own scroll moves; screenshots.

Follow-up prompt (normalized): "Put fog here too so it can be read [the results title over the network drawing]; remove this side bar when I scroll [the results column's scrollbar]; and fix the shadows, they are all wrong." Effect: a soft fog (a radial gradient in the page colour) sits behind the results title and the quick trips title; the results column hides its scrollbar and reaches past its edges by the size of the cards' shadows (inner padding), so they are no longer cut. Ran: web tests (62), lint; `make up`; screenshots at 1000 and 1440 wide; the left column still stays at y = 112.

Follow-up prompt (normalized): "When I click 'See all timetables' the page opens scrolled; it should open in the right position. And I found those options [the quick trips] very interesting: put them for every stop." Effect: the planner scrolls to the top when it mounts (arriving from the map kept the home page's scroll position). Quick trips now follow the choice: with only the origin chosen, trips from it to the ends of every line that serves it (Portagem: República, Serpins, Coimbra-B); with only the destination, from those ends to it; with neither, each line end to end; the title reads "From <stop>" or "To <stop>". Ran: web tests (62), lint, typecheck; Playwright from the map's Portagem card: scrollY 0 on arrival and the three suggestions above.

Follow-up prompts (normalized): "npx skills add https://github.com/pbakaus/impeccable --skill impeccable" (the agent installed it in the project, `.agents/skills/impeccable`, ignored by git, linked from `.claude/skills`; the install reported a Snyk "Critical Risk" rating, which the agent passed on to the student; the launcher's engine download is pinned to 0.1.33 and checked against `engine-checksums.txt`). Then `/impeccable`: "With this skill change the timetables card on the timetables page (the left column). Fix in View stops the yellow ring around Close: it must always be yellow, it disappears when I change direction; and when I open the green line's card a grey bar shows while it opens: remove it." The agent ran `impeccable context` (no PRODUCT.md or DESIGN.md: a scoped change on existing code) and read the skill's craft floor. Effect: the trip card is one surface without boxes inside it (the floor bans nested cards and ghost cards): origin and destination are rows on the route rail divided by a hairline, with the swap button on it; *Leave at* is a 24-hour clock (typed as HH:MM, steps of 15 minutes, arrow keys by 5, *Now*), replacing the browser time field that showed AM/PM; the day is one compact segmented control with an amber dot on today; a short note closes the card. In the line dialog the Close button always carries the amber focus ring (it showed only while the button had the keyboard focus), and the horizontal route hides its scrollbar (it flashed under the green line's route while the panel grew from its card). Ran: web tests (62), lint, typecheck; `impeccable detect` on the changed files (0 findings); Playwright: typing 1730 gives 17:30 and the results follow, +15 gives 17:45, the Close ring is the same before and after a direction switch, the route's scrollbar is `none`; screenshots of the card at 1440 and 390 wide.

Follow-up prompt (normalized): "I put .claude in the gitignore. Also, the time is cut: adjust that field; and when I open a card on the right the last stop takes about a second to appear." Effect: the time field is 3.4em wide (it was 4.2ch, too narrow for this face's digits: the "+" covered the end); the stops of an opened journey cascade by the row shown, so with the middle folded the last stop is the third row (its delay fell from about 0.95 s to 0.14 s), and unfolding is capped at about half a second. Ran: web tests (62), lint, typecheck; Playwright: "23:59" fits the field (scroll width equals client width), delays 0.08 s to 0.19 s.

### PR-2026-12-01-05 — Specification of feature 008, occupancy

- **Date used:** 2026-12-01
- **Text status:** normalized; the prompts were in Portuguese
- **Tool:** Claude Code (CLI), Claude Opus 5.5
- **Context:** `AGENTS.md`, `.ai/steering/` (principles, conventions "APIs and events"), `Documentation/Structure.md` (RF-13, RF-14, Q-02, Q-05, TD-04, TD-05), `Documentation/Team-Plan.md` (008, U4), the spec template and the 003 spec as a model

**Prompt (normalized):** "Now let's do the 008 spec." The agent asked four questions on rules not yet decided; @rodrigomanao (owner of 008) answered: occupancy never blocks validations; capacity is always 80, not editable by staff; passengers see the level in the stop card and in the journey planner; `OccupancyChanged` is published for every counted validation.

**Effect:** `.ai/sdd/specs/008-occupancy/spec.md`: three user stories (P1 count occupancy from validations, idempotent, per trip and service day, with `OccupancyChanged`; P1 staff consult occupancy per line, direction and day; P2 passengers see Low/Medium/High where a coming trip is shown), thirteen functional requirements traced to RF-13, RF-14, TD-04, Q-02, Q-05, RNF-03, RNF-05, RNF-11 and the 2026-12-01 decisions, key entities including the fields 008 needs from 007's `TicketValidated`, five measurable success criteria, edge cases and assumptions (service day as part of the trip's identity; boardings only, never decreasing; the 5-second freshness proposed by the agent and to be confirmed). Specs README row added; `.specify/feature.json` points to 008.

**Human review and intervention:** The student chose the four rules. The spec is a draft for team review; the `TicketValidated` contract must be agreed with @Paulo71092 (U4) before planning. The student commits and pushes.

Follow-up prompt (normalized): "Yes, go ahead with the contracts." Effect: `.ai/sdd/specs/008-occupancy/contracts/`: `events.md` proposes, for U4, one envelope (`eventId`, `eventType`, `version`, `occurredAt`, `producer`, `data`) and one transport for all five events (durable topic exchange `metro.events` on the U6 RabbitMQ, routing keys `<entity>.<change>.v<major>`, one durable queue per consumer, persistent JSON messages; at least once, no ordering, idempotent consumers, at most 5 redeliveries then a dead-letter queue, outbox or confirmed publish); `ticket-validated.md` proposes to the owner of 007 the fields 008 needs and Q-02 fixes (`validationId` as consumers' idempotency key, `validationRequestId`, `ticketId`, `ticketType`, `tripId`, `serviceDate`, `lineId`, `directionId`, `stopId`, `validatedAt`; successful validations only; no passenger identifier); `occupancy-changed.md` drafts 008's own event (trip, service date, line, direction, boardings, capacity 80, level, `causedBy`, `countedAt`; no required consumer). The spec's key entities link them. Values not fixed by any decision (exchange and key names, the ticket type codes, five redeliveries) are marked as proposals.

Follow-up prompt (normalized): "Go ahead with the plan." Effect: `plan.md` (summary, technical context, constitution check, research summary, design of the `ticketing` consumer, counter, level, outbox publisher and security, web staff page and passenger levels, validation, project structure, complexity tracking), `research.md` (R-01 counting in `ticketing` fed by the event; R-02 idempotency table; R-03 transactional outbox; R-04 unknown-trip check through `core`'s public timetable API with a 10-minute cache, `core` down as transient; R-05 counts for staff and levels for passengers, merged by the web; R-06 staff page polling every 3 seconds; R-07 hand-published events until 007, no fake endpoint), `data-model.md` (`trip_occupancy`, `counted_validation`, `outbox_event` in schema `ticketing`, invariants and level arithmetic), `contracts/occupancy-api.md` (staff counts, public levels without numbers) and `quickstart.md` (eight scenarios). Checked: `rabbitmqadmin` 2.35 ships in `rabbitmq:4.1-management-alpine`; the quickstart uses its 2.x syntax (long options).

Follow-up prompt (normalized): "Go ahead with the tasks." Effect: `tasks.md` with 33 tasks in six phases: setup of `ticketing` (dependencies, configuration, Testcontainers, `TICKETING_API_URL` for web), foundational (V1 migration, resource-server security, event envelope, outbox publisher, each with its test), US1 counting (level and flow tests first, then trip check, level, repository, counter, listener), US2 staff (API and web tests first, then controller, web client, route and page), US3 passengers (levels API and web tests first, then the public operation, levels in departures and journeys, labels in the stop card and the planner), and polish (README and CI, quickstart on the development VM into `validation.md`, switch to 007's real event, Team-Plan). Each task names its files, a completion condition and its requirements; dependencies, parallel work and an MVP strategy (US3 is the part to cut if the 2026-12-04 freeze is near) are stated.
### PR-2026-12-01-04 — Backend images built with the wrapper's Maven; U6 in production recorded

- **Date used:** 2026-12-01
- **Text status:** normalized; the prompt was in Portuguese
- **Tool:** Claude Code (CLI), Claude Opus 5.5; Docker (image builds); `gh`
- **Context:** the three backend Dockerfiles, `maven-wrapper.properties` (Maven 3.10.2 since Dependabot PR #87), *Promote to production* run 46552852531, `Team-Plan.md`, 002 `tasks.md`

**Prompt (normalized):** "Now let's do what was left pending: the new Maven version." (The first attempt of 2026-12-01 had been discarded by the student before it was committed.)

**Effect:** The Dockerfiles of `core`, `ticketing` and `notification` build with `maven:3.10.2-eclipse-temurin-21`, the version of their Maven Wrapper (they still used 3.9.11), with a note that Dependabot updates the wrapper but not that line. The promotion of U6 to production (run 46552852531, `90a9552`) is recorded in `Pipeline.md` §11 and in 002 T026 (still partly done: no rollback on a VM to the version before U6). `Team-Plan.md` boxes brought up to date from the recorded evidence: 002 Built, and the two 013 deployment items of @rodrigomanao (promotion with approval gate; post-deployment validation and rollback, exercised on development). Ran: `docker build` of the three backend images.

**Human review and intervention:** The student commits and pushes.

### PR-2026-12-01-06: Implementation of feature 008, occupancy

- **Date used:** 2026-12-01
- **Text status:** normalized; the prompt was in Portuguese
- **Tool:** Claude Code (CLI), Claude Opus 5.5
- **Context:** `AGENTS.md`, `.ai/sdd/specs/008-occupancy/` (spec, contracts, plan, research, data model, quickstart, tasks), core's security classes (as the model for ticketing's resource server), the 005 `access-token.md` contract, and the web's `lib/` and routes of feature 003

**Prompt (normalized):** "Go ahead with the implementation." The prompt was given twice; the agent continued from where it was.

**Effect:** The work was done on branch `feat/008-occupancy-impl`, created from `feat/008-occupancy`.

*`ticketing`:*
- Dependencies:
  - Spring Boot 4.2 moved the RabbitMQ client to `spring-boot-starter-rabbitmq` (`-amqp` is now the generic AMQP 1.0 client).
  - JDBC, Flyway, PostgreSQL, resource server and validation were added; tests add Testcontainers and Awaitility.
- Configuration: schema `ticketing`, RabbitMQ publisher confirms, prefetch 10, and the listener retry policy.
  - Boot 4.2 ignores `max-attempts`. The policy uses `max-retries=5`, as the contract's "retried at most 5 times".
  - A malformed message goes to the DLQ without retries.
- Migration `V1__occupancy.sql`.
- Security on the 005 contract: tokens verified offline with `METRO_JWT_PUBLIC_KEY`, structured errors, correlation id. Without the key the service starts and refuses every token.
- Event envelope and broker objects: `metro.events`, `occupancy.ticket-validated` and its `.dlq`.
- Transactional outbox and its publisher.
- Occupancy:
  - level (integer boundaries of TD-04) and service days (the web's rule);
  - trip check through core's public timetables (2 s timeout, 10-minute cache);
  - an idempotent counter (`ON CONFLICT DO NOTHING` plus upsert plus outbox row, in one transaction) and the listener;
  - `GET /api/v1/occupancy/trips` (staff) and `/levels` (public, levels only).
- Tests (48):
  - level and service days; public key; controller (401, 403, foreign token, staff, 400, no numbers in levels);
  - startup and migration; outbox;
  - `TicketValidatedFlowTest`: count and event fields, 10 duplicates counted once, separate service days, 40 boardings give MEDIUM, 81 give HIGH, unknown trip, malformed message to the DLQ at once, 6 attempts then the DLQ while core is down, counted once core is back.
- README updated.

*`web`:*
- `lib/ticketing-api.ts`: 1.5 s timeout, no retry, groups of 50 trips.
- Departures carry their service date and level.
- Journeys carry levels only when the chosen day type is today's: levels belong to dated trips, and the planner chooses a type.
- `/api/staff/occupancy` merges core's timetable with the counts. Trips without boardings show 0 and Low; with `ticketing` down, trips are listed without counts.
- `/staff/occupancy` board:
  - controls: line, direction and date;
  - one row per trip: time, route, "n of 80", share, bar and level;
  - polling every 3 seconds while the page is visible, and the boardings-only note;
  - linked from the staff area.
- `OccupancyTag` in the stop card and the planner: a word and a dot, never a number.
- 15 new tests (77 in total).

*Infra:* `TICKETING_API_URL` for web in the compose file and the local override; the compose comment no longer calls ticketing a skeleton.

*Records:* `tasks.md` marks T001–T029 with what was checked (four are partial), `validation.md`, and the specs README row.

Ran:
- `./mvnw verify` in Docker (48 tests, Checkstyle).
- Web lint, typecheck, tests (77) and build.
- `make up`, then by hand with `rabbitmqadmin`:
  - one validation 3 times counted once; 40 validations gave MEDIUM, and the 40 events were published;
  - an unknown trip was not counted and was logged;
  - staff 200 and anonymous 401 through the gateway, and the web route listed 38 trips;
  - with `ticketing` stopped, departures answered 200 in 54 ms without levels;
  - a validation published while it was stopped was counted after restart.

Not run:
- the visual check of the staff page and labels;
- the CI job;
- the development VM.

The tests were written right after the code, not before it; this is stated in `validation.md`.

**Human review and intervention:** The student reviews the diff and does the commit, push and pull request. Before the staff page works on the VMs, the GitHub variable `METRO_JWT_PUBLIC_KEY` (core's public key) must exist in both environments. The `TicketValidated` contract still needs @Paulo71092's agreement (U4).

Follow-up prompt (normalized): "Improve these cards [the sign-in form]: I don't like the black with the yellow highlight." Effect: the focus of every text field now uses one colour family. The edge is a deep amber, a mix of `--accent-strong` and `--accent-ink` with about 3.6:1 contrast on white, above the 3:1 a focus indicator needs. Around it are a soft amber halo and a light shadow, and the field's icon turns amber. Before, the edge was black (`--ink`) with an amber glow. Ran: web tests (77); `make up`; a Playwright screenshot of the sign-in form with the email field focused.

### PR-2026-12-02-01 — Token tests of `ticketing` (review of PR #92)

- **Date used:** 2026-12-02
- **Text status:** normalized; the prompts were in Portuguese
- **Tool:** Claude Code (desktop app), Claude Opus 5.5; JDK 21, Docker 28.4.0
- **Context:** PR #92 (feature 008); 005 `contracts/access-token.md`; core's `SecurityConfigTest`

**Prompt (normalized):** "Review it and tell me whether I can merge." Then: "Publish only the most necessary, such as the security test." Then: "We can fix that."

**Effect:** The review of PR #92 found that `tripsRefuseATokenSignedWithAnotherKey` sent the malformed token `x.y.z`, so signature verification was not tested although T007 was marked done. The agent published that point as one PR comment at the student's request. Then it changed test code only (`TestTokens`, `OccupancyControllerTest`): a staff token signed with another RSA key, a malformed token, a wrong issuer, a wrong audience and an expired token, each expecting 401 `UNAUTHENTICATED`. The production code already passed. To show that the tests detect the fault, two throw-away copies were broken on purpose: without claim validation 3 tests fail; without signature verification 4 fail, including the foreign-key one, while the malformed-token test still passes. `./mvnw verify`: BUILD SUCCESS, 52 tests, 0 Checkstyle violations. Committed locally, not pushed.

**Human review and intervention:** The student chose what to publish and asked for the fix. Review by the owner of 008 (@rodrigomanao) pending.

### PR-2026-12-02-02 — Analysis of 005, defence summary and repository state

- **Date used:** 2026-11-28 (analysis and summary) and 2026-12-02 (repository state); recorded 2026-12-02
- **Text status:** normalized; the prompts were in Portuguese
- **Tool:** Claude Code (desktop app), Claude Opus 5.5, Spec Kit skill `speckit-analyze`; GitHub CLI
- **Context:** spec 005, the code, `Team-Plan.md`, PRs #70 and #92

**Prompt (normalized):** "Leave it as it is, @rodrigomanao will handle it; do not turn on auto-fix. Run /speckit-analyze." Then: "Summarize what we did, for a defence." Then: "Analyse the repository and the existing pull request and tell me how to proceed."

**Effect:** Read-only. The analysis of 005 reported 0 critical, 1 high (no task for `CORE_API_URL`, since fixed in PR #70), 4 medium and 4 low findings. On 2026-12-02 the agent reported that PR #70 was merged, that T030 is the only open task of 005, and that 006 had not started. It also corrected two earlier statements: who asked for the T029 push (entry PR-2026-11-28-10) and that the browser "never sees" the token (it stores the cookie; page scripts cannot read it).

**Human review and intervention:** The student decided not to turn on auto-fix and to start 006.

### PR-2026-12-02-03 — Specification of feature 006, ticket types and purchase

- **Date used:** 2026-12-02
- **Text status:** normalized; the prompts were in Portuguese
- **Tool:** Claude Code (desktop app), Claude Opus 5.5, Spec Kit skill `speckit-specify`
- **Context:** `Structure.md` (RF-08, RF-09, RF-18, §4.1), `Team-Plan.md`, spec 005, the 008 event proposal

**Prompt (normalized):** "We can fix that. Then use Spec Kit to start feature 6." (the first part is the token tests of PR #92, done on another branch)

**Effect:** Created `.ai/sdd/specs/006-ticket-types-and-purchase/` (`spec.md`: 3 stories, 18 functional requirements, 6 success criteria; `checklists/requirements.md`) and its row in the specs README. The agent asked three questions the team decisions leave open; the answers are C-01 to C-03. Its own assumptions are A-01 to A-05. Committed locally, not pushed.

**Human review and intervention:** The student chose, in each question, the recommended option. Team review pending.

### PR-2026-12-02-04 — Pull request with the token tests and plan of feature 006

- **Date used:** 2026-12-02
- **Text status:** normalized; the prompts were in Portuguese
- **Tool:** Claude Code (desktop app), Claude Opus 5.5, Spec Kit skill `speckit-plan`; GitHub CLI
- **Context:** PR #92; spec 006; 005 token contract; 008 event proposal; constitution

**Prompt (normalized):** "Pull request to his branch." Then: "Yes, go ahead" (with `/speckit-plan` for 006).

**Effect:** Pushed `008-token-tests` and opened PR #93 into `feat/008-occupancy-impl`. For 006, created `plan.md`, `research.md` (P-01 to P-11), `data-model.md`, `contracts/tickets-api.yaml`, `contracts/ticket-purchased.md` and `quickstart.md`; constitution check passed, four open questions (O-01 to O-04) left for their owners. No code written. Committed locally, not pushed.

**Human review and intervention:** The student chose the pull request and the next step. Decisions P-01 to P-11 and the proposals of O-01 to O-04 are the agent's; review pending.

### PR-2026-12-02-05 — Initial prices of feature 006

- **Date used:** 2026-12-02
- **Text status:** normalized; the prompt was in Portuguese
- **Tool:** Claude Code (desktop app), Claude Opus 5.5
- **Context:** O-01 in the plan of 006

**Prompt (normalized):** "I accept the prices."

**Effect:** Recorded the answer to O-01 (single ticket 1.50 €, 24-hour pass 4.50 €) in `plan.md`, `data-model.md` and `spec.md` (A-03). O-02 to O-04 stay open. Committed locally, not pushed.

**Human review and intervention:** The student accepted the prices proposed by the agent.

### PR-2026-12-02-06 — Tasks of feature 006

- **Date used:** 2026-12-02
- **Text status:** normalized; the prompt was in Portuguese
- **Tool:** Claude Code (desktop app), Claude Opus 5.5, Spec Kit skill `speckit-tasks`
- **Context:** spec, plan, research, data model, contracts and quickstart of 006

**Prompt (normalized):** "Yes, generate them." (the tasks of 006, with `/speckit-tasks`)

**Effect:** Created `tasks.md` with 27 tasks, tests before implementation in each story, ordered for the feature freeze of 2026-12-04. A script checked the format, the numbering and that every FR and SC is cited by a task. No code written. Committed locally, not pushed.

**Human review and intervention:** Review pending.

### PR-2026-12-02-07 — Pull request and analysis of feature 006

- **Date used:** 2026-12-02
- **Text status:** normalized; the prompts were in Portuguese
- **Tool:** Claude Code (desktop app), Claude Opus 5.5, Spec Kit skill `speckit-analyze`; GitHub CLI
- **Context:** PRs #92, #93 and #94; spec, plan and tasks of 006; constitution

**Prompt (normalized):** "Yes, open the pull request." Then: "I merged test(008). Why is PR 92 stopped at the CI gate?" Then: "Mine has passed; use /speckit-analyze and tell me how to proceed." Then: "Yes, fix the high and the low ones. The merge of #92. Check that everything is still in order."

**Effect:** Pushed the branch and opened PR #94 (the first push failed with a local network error). Found that CI had not started because of a GitHub Actions incident. The analysis of 006 gave 0 critical, 2 high, 6 medium and 3 low findings. Fixed the high ones (pending purchase request kept across a page reload; a pass ends as `EXPIRED`, assumption A-06) and the low ones; the medium ones were not requested and stay open. After #92 was merged by @hramos08, merged `main` into the branch and resolved the conflicts in this log and the specs README by keeping both sides. Committed locally, not pushed.

**Human review and intervention:** The student merged PR #93, chose which findings to fix; review of PR #94 pending.

### PR-2026-12-02-08 — Medium findings of feature 006

- **Date used:** 2026-12-02
- **Text status:** normalized; the prompts were in Portuguese
- **Tool:** Claude Code (desktop app), Claude Opus 5.5; GitHub CLI
- **Context:** PR #94; analysis of 006; CI run 46928267108

**Prompt (normalized):** "Yes, push." Then: "Yes, fix them [the medium findings]. The merge of #92 had failed in Publish (notification). Is that solved? If so, my colleague will re-run it."

**Effect:** Pushed the branch to PR #94. Fixed the six medium findings: repeated purchase returns the ticket with its current state, input limits in FR-014 (A-07), expiry history in FR-018, one test right before its code (T007, T009 and T010 renumbered), separate web client test, and SC-006 left to 012 (question O-05). T001 marked done with the run of 52 tests on `2c532a2`. Read the CI state: the failure was a network error while pushing the `notification` image, and the GitHub Actions incident was still open. Committed locally, not pushed.

**Human review and intervention:** Review of PR #94 pending.

### PR-2026-12-02-09 — Foundation of feature 006 (T003 to T005)

- **Date used:** 2026-12-02
- **Text status:** normalized; the prompt was in Portuguese
- **Tool:** Claude Code (desktop app), Claude Opus 5.5, Spec Kit skill `speckit-implement`; JDK 21, Docker 28.4.0
- **Context:** tasks, data model and contracts of 006; `ticketing` with the code of 008

**Prompt (normalized):** "GitHub is having problems; let us push and focus on our own work." The agent invoked the skill as `/speckit-implement Phase 2 of feature 006 only (T003, T004, T005): tests first. Stop after, run ./mvnw verify in Backend/services/ticketing and report.`

**Effect:** Pushed the corrected documents to PR #94. On the local branch `006-implement-backend`, tests first: `TicketMigrationTest` (19 cases) and `ApiErrorHandlerTest` (12 cases) were seen failing; then `V2__tickets.sql` and the structured errors (`VALIDATION_FAILED` with `fieldErrors` and the five codes of 006). `./mvnw verify`: BUILD SUCCESS, 83 tests, 0 Checkstyle violations. Committed locally, not pushed.

**Human review and intervention:** The student asked for the push; that the agent should start with phase 2 on its own branch was its reading of "focus on our own work". The student then approved the phase.

### PR-2026-12-02-10 — Purchase API of feature 006 (T006 to T011)

- **Date used:** 2026-12-02
- **Text status:** normalized; the prompt was in Portuguese
- **Tool:** Claude Code (desktop app), Claude Opus 5.5, following the `speckit-implement` workflow; JDK 21, Docker 28.4.0
- **Context:** tasks, contracts and research of 006; branch `006-implement-backend`

**Prompt (normalized):** "Approved, continue."

**Effect:** Each test was written right before its code and seen failing. Added the public list of types on sale, the purchase (one ticket per account and request key, ticket, state change and `TicketPurchased` in one transaction) and `POST /api/v1/tickets`. The controller test found that a price of 150.9 was cut to 150; the service now refuses decimals where an integer is expected. Two runs failed while starting, with `Connection reset` from the local PostgreSQL container; the same code passed when run again. `./mvnw verify`: BUILD SUCCESS, 121 tests, 0 Checkstyle violations. Not tried on a running stack. Committed locally, not pushed.

**Human review and intervention:** The student approved phase 2 before this one, and then this one.

### PR-2026-12-02-11 — Own tickets of feature 006 (T015, T017) and commit authorship

- **Date used:** 2026-12-02
- **Text status:** normalized; the prompt was in Portuguese
- **Tool:** Claude Code (desktop app), Claude Opus 5.5, following the `speckit-implement` workflow; JDK 21, Docker 28.4.0; GitHub CLI
- **Context:** tasks and contracts of 006; branch `006-implement-backend`; PRs #92 and #94

**Prompt (normalized):** "Yes, approved, continue. From now on can you leave me as contributor in the commits? Before that, PR #94 is for some reason inside #92. Can that be solved?"

**Effect:** Found that #94 is not part of #92 (different commits and branches): GitHub shows a cross-reference because the text of #94 mentions #92. Found that the student's commits are not linked to the GitHub account, because of the email in the git configuration; from this commit on, the agent commits with the account's noreply address. Test first: `OwnTicketsTest`, then `GET /api/v1/tickets`. One `verify` was stopped after 10 minutes: answers from the local PostgreSQL container were lost (no session was blocked in the database, and a test of 008 was affected too), with little free memory on the machine. Run again on the same code: BUILD SUCCESS, 132 tests, 0 Checkstyle violations. Committed locally, not pushed.

**Human review and intervention:** The student approved the previous phase. Review of this one pending.

### PR-2026-12-02-12 — Pull request of the 006 backend

- **Date used:** 2026-12-02
- **Text status:** normalized; the prompts were in Portuguese
- **Tool:** Claude Code (desktop app), Claude Opus 5.5; GitHub CLI
- **Context:** branch `006-implement-backend`; PRs #94 and #95

**Prompt (normalized):** "Yes, open the pull request." Then: "I do not see #95, where is it? I merged #94." Then: "Yes, update it."

**Effect:** Pushed the branch and opened PR #95. It existed but GitHub's search did not return it, during an incident that also affected pull requests. After the student merged #94, the agent merged `main` into the branch and pushed it.

**Human review and intervention:** The student merged PR #94. Review of PR #95 pending.

### PR-2026-12-02-13 — Passenger pages of feature 006 (T012 to T014, T016, T018)

- **Date used:** 2026-12-02
- **Text status:** normalized; the prompt was in Portuguese
- **Tool:** Claude Code (desktop app), Claude Opus 5.5, following the `speckit-implement` workflow; built-in browser; Docker 28.4.0
- **Context:** tasks, contracts and research of 006; branch `006-web-passenger`, from `006-implement-backend`

**Prompt (normalized):** "Yes, go ahead." (passenger pages)

**Effect:** Tests first: `tickets-api.test.ts` (30), `tickets.test.tsx` (15) and `my-tickets.test.tsx` (10), all seen failing. Added `lib/tickets-api.ts`, `/tickets`, `/account/tickets` and their links. Lint, typecheck, 132 tests and build pass. The agent tried the pages in the built-in browser on a local stack with throw-away accounts and keys: a purchase whose answer was lost and then finished after a reload gave one ticket and one event; buying worked with `core` stopped. The logs had no password, key or token. The trial found a defect of 005, already on `main`: in the container, `/api/session/expired` redirects to `http://0.0.0.0:3000`, because it builds an absolute address; not fixed. The stack, its volumes and the keys were removed. Committed locally, not pushed.

**Human review and intervention:** Review pending; the student decides on the 005 defect.

### PR-2026-12-02-14 — Fix the redirect of an expired session (005)

- **Date used:** 2026-12-02
- **Text status:** normalized; the prompt was in Portuguese
- **Tool:** Claude Code (desktop app), Claude Opus 5.5; Docker 28.4.0
- **Context:** defect found while trying the pages of 006 in a browser; `app/api/session/expired/route.ts` (005 T021)

**Prompt (normalized):** "Yes, fix it." (the redirect of the expired session)

**Effect:** The route, written by the agent in T021, built an absolute address from the request; in the container that is `http://0.0.0.0:3000/login?expired=1`. It now answers the relative address `/login?expired=1`. The test of T020 accepted any host; it now requires the relative address, and was seen failing with the old code for a request to `0.0.0.0`. Lint, typecheck, 77 tests and build pass. In a container built from this branch, an invalid cookie leads from `/account` to `/login?expired=1` with "Please sign in again". Not tried on the virtual machines. Branch `005-fix-expired-redirect`, committed locally, not pushed.

**Human review and intervention:** The student asked for the fix. Review pending.

### PR-2026-12-02-15 — Staff ticket types of feature 006 (T019 to T022)

- **Date used:** 2026-12-02
- **Text status:** normalized; the prompts were in Portuguese
- **Tool:** Claude Code (desktop app), Claude Opus 5.5, following the `speckit-implement` workflow; built-in browser; Docker 28.4.0; GitHub CLI
- **Context:** tasks and contracts of 006; branch `006-staff-types`, from `006-web-passenger`

**Prompt (normalized):** "Yes, open the pull request." (the fix of the expired session, PR #96) Then: "Yes, go ahead." (staff pages)

**Effect:** Opened PR #96. Tests first: `StaffTicketTypesTest` (23) and `staff-ticket-types.test.tsx` (12), seen failing. Added the staff operations of `ticketing` and `/staff/ticket-types`. The first full run failed because the agent's own concurrency test did not restore a text; fixed in that test. Another run failed on a connection timeout to the local PostgreSQL container and passed when repeated. Final: 155 tests in `ticketing`, 144 in `web`, 0 Checkstyle violations. Tried in the built-in browser on a throw-away local stack (removed afterwards): field error, two tabs editing, type off sale, and a price change seen by a passenger. No password, key or token in the logs. Committed locally, not pushed.

**Human review and intervention:** Review pending.

### PR-2026-12-02-16 — Local validation of feature 006 (T023 to T025)

- **Date used:** 2026-12-02
- **Text status:** normalized; the prompt was in Portuguese
- **Tool:** Claude Code (desktop app), Claude Opus 5.5; Docker 28.4.0; GitHub CLI
- **Context:** quickstart and tasks of 006; branch `006-staff-types`; CI of PR #95

**Prompt (normalized):** "Yes, prepare it." (the local validation)

**Effect:** Ran quickstart scenarios 1 to 4 and 6 to 8 with a script, through the gateway, on a throw-away local stack of seven containers (removed afterwards); all checks passed. Wrote `validation.md`, updated the `ticketing` README and marked T023 to T025. Reported that CI of PR #95 failed only in "Secret scan", on the text `routing_key = 'ticket.purchased.v1'` of a test (false positive); the two ways out were put to the student, and nothing was changed. Committed locally, not pushed.

**Human review and intervention:** The student asked for the validation and has not chosen yet how to solve the secret scan.

### PR-2026-12-02-17 — Review of PR #95: retry race and secret scan

- **Date used:** 2026-12-02
- **Text status:** normalized; the prompt was in Portuguese
- **Tool:** Claude Code (desktop app), Claude Opus 5.5; JDK 21, Docker 28.4.0; gitleaks 8.24.3 in Docker; GitHub CLI
- **Context:** review of PR #95 by @MikeCelos; CI run 46937577580

**Prompt (normalized):** "Minimal exception." (chosen between an exception in `.gitleaks.toml` and rewriting the commit; the agent had proposed to fix the review finding in the same push)

**Effect:** The review found a defect of the agent's design (P-03): a retry that missed the ticket and then locked the type after the first purchase and a staff change answered `PRICE_CHANGED` or `TICKET_TYPE_NOT_ON_SALE` instead of the first ticket. `PurchaseRetryRaceTest` reproduced both answers first; the ticket is now looked for again after the lock. `./mvnw verify`: BUILD SUCCESS, 134 tests, 0 Checkstyle violations. `.gitleaks.toml` gains an exception on `generic-api-key` for commit `8459f38` and `PurchaseFlowTest.java` only; in a throw-away clone, the range of the pull request gives 1 finding without it and 0 with it, and random keys in the same file, in another file and a private key are still found. Committed locally; the student is asked before the push.

**Human review and intervention:** @MikeCelos found the defect. The student chose the exception; @rodrigomanao should review it.

### PR-2026-12-02-18 — Finish feature 006 locally

- **Date used:** 2026-12-02
- **Text status:** normalized; the prompts were in Portuguese
- **Tool:** Claude Code (desktop app), Claude Opus 5.5; JDK 21, Docker 28.4.0; GitHub CLI
- **Context:** branches `006-implement-backend` and `006-staff-types`; PR #95

**Prompt (normalized):** "Yes, push." Then: "No need to reply; let us finish the feature, and then let me test the site locally."

**Effect:** Merged `main` into the branch of PR #95 and pushed it; no reply was posted. Merged the fixes into `006-staff-types` (which holds the pages too): 157 tests in `ticketing`, 144 in `web`, lint, typecheck and build pass; the 27 scenario checks passed again and the expired session works through the gateway. Updated `validation.md`. Left a throw-away local stack running for the student. T002, T026 and T027 stay open. Committed locally, not pushed.

**Human review and intervention:** The student tests the site locally; result pending.

### PR-2026-12-02-19 — Registration error at the local gateway

- **Date used:** 2026-12-02 (first prompt); push prompt recorded in the same entry
- **Text status:** normalized; the prompts were in Portuguese
- **Tool:** Claude Code (desktop app), Claude Opus 5.5; Docker 28.4.0; GitHub CLI
- **Context:** local stack of 006; a screenshot of `localhost:8000/register` with "A server error occurred"

**Prompt (normalized):** "I cannot create an account." Then, after the agent offered to fix the gateway: "No need; push what is necessary and tell me which branches I have open and with what."

**Effect:** Found in the web log that Next.js refuses server actions at port 8000, because the gateway sends the host without the port; the agent had tested forms only at port 3000. A temporary gateway with `$http_host` accepted the request. `nginx.conf` was not changed. Recorded in `validation.md`. Pushed `006-staff-types`; no pull request opened.

**Human review and intervention:** The student found the problem and decided not to change the gateway.

### PR-2026-12-02-20 — Pull request of the 006 pages and secret scan

- **Date used:** from 2026-12-02; recorded with the commit that adds this entry
- **Text status:** normalized; the prompts were in Portuguese
- **Tool:** Claude Code (desktop app), Claude Opus 5.5; gitleaks 8.24.3 in Docker (the version of CI); GitHub CLI
- **Context:** PR #97; CI run 46950742989; `.gitleaks.toml`

**Prompt (normalized):** "I merged #95. Open the pull request." Then: "Look at the pull request, it did not pass the secret scan." Then: "Allow the name." (chosen over rewriting the branch)

**Effect:** Merged `main` and opened PR #97. Its scan reported three times the public event name, which the agent had quoted in `validation.md` and in this log when explaining the earlier false positive, without running the scan before the push. The exception for commit `8459f38` was replaced by one for that exact value in any file. In a throw-away clone of the branch: the ranges of #95 and #97 give no finding; a random key, and the name followed by other text, are still found. Committed locally; the student is asked before the push.

**Human review and intervention:** The student chose the exception; @rodrigomanao should review it.

### PR-2026-12-02-21 — Design of the ticket pages, purchase confirmation and quantity (006)

- **Date used:** 2026-12-02
- **Text status:** normalized; the prompts were in Portuguese
- **Tool:** Claude Code (CLI), Claude Opus 5.5, with the `impeccable`, `ui-ux-pro-max` and `design-taste-frontend` skills
- **Context:** branch `006-staff-types` (PR #97 by @Gmoreira346); work on branch `006-tickets-design`, to be proposed to that branch; spec 006 (US1 "When they confirm the purchase", A-05 "one ticket per purchase")

**Prompt (normalized):** "Improve the design of the new tickets part, both for passengers and in the staff area, and add animations, using the frontend skills I gave you." Follow-ups:
- "It must ask the user whether they really want to buy, and the number of tickets."
- The agent asked about the maximum quantity. The student chose 1 to 5, each ticket bought as its own purchase (A-05).
- "I did not like the animations at all. Do something with the animations we have so far (`/design-taste-frontend`)."

**Effect:**

*Ticket design:*
- Each type on sale and each owned ticket is drawn as a transit ticket. The body carries the name, conditions and rules; a perforated stub, cut by two notches (CSS masks on two pieces, so the notches follow the perforation at any height), is tinted by the type: amber for the single ticket, blue for the pass.
- The rules sit in two aligned columns, so "24 hours from the first validation" no longer breaks the layout.
- *My tickets:*
  - the stub shows the status and the price paid;
  - used and expired tickets step back, and a used one carries a punch hole;
  - the empty state shows a dashed ticket outline with a short text and *Buy a ticket*.
- *Staff ticket types:*
  - each form has a header with the type's colour mark and name, and an *On sale* switch in the site's colours (it replaces the browser's pink checkbox); the mark turns grey while the switch is off;
  - the price field shows a euro suffix.

*Purchase confirmation:*
- *Buy* opens a confirmation in the stub with the number of tickets (− / +, 1 to 5), the total, *Cancel* and *Pay <total>*. Focus moves to *Pay*; Escape or *Cancel* closes it and nothing is sent.
- Each ticket is its own purchase with its own key, sent one after the other. The first that does not succeed stops the rest, and the page says how many were bought ("1 of 3 tickets were bought").
- A purchase with an unknown result is still finished with *Finish this purchase*, without a new confirmation, because it is the same purchase.

*Animations, redone after the student's feedback:*
- The first version had a "dispensed" entrance for each ticket and a "Paid" stamp that overshot. Both were removed: under the `design-taste-frontend` motion rules, nothing enters on scroll and nothing bounces.
- Motion now only answers actions:
  - the confirmation opens with a 6 px drop in 200 ms;
  - a changed quantity or total swaps in place in 180 ms;
  - after a purchase *Buy* slides into a green "✓ Bought" for 1.8 s and back;
  - *Save* shows a tick for 1.9 s after each save;
  - the switch's knob stretches 4 px while pressed;
  - the stepper buttons scale on press.
- Transform and opacity only, one ease-out curve. With reduced motion the changes fade without moving.

*Tests:* the purchase tests go through the confirmation, a requirement change asked by the student. New tests cover:
- *Cancel* sends nothing;
- quantity bounds 1 to 5 and the total;
- three tickets as three purchases with three keys;
- stopping at the first purchase whose answer is lost.

Ran:
- web tests (148), lint and typecheck;
- `impeccable detect` on the changed files: 0 findings;
- `make up`, then Playwright as a local test passenger (`design-check@example.test`, local data only):
  - screenshots of the three pages at 1440 and 390;
  - the confirmation, three tickets bought and the "Bought" state.

Not run: the motion capture and the motion reviewer of `impeccable`.

Through the local gateway (port 8000), Server Actions are refused ("x-forwarded-host does not match origin", the gateway problem already recorded for 006). Purchases were therefore checked through port 3000. Not changed here.

**Human review and intervention:** The student chose the 1 to 5 limit and asked for the redesign of the motion. The student commits, pushes and opens the pull request into `006-staff-types`. The quantity rule extends A-05 and should be confirmed with @Gmoreira346, the owner of 006.

Follow-up prompt (normalized): "I still did not like this ticket design. The animations are better but could be smoother. Look at the site's general animations and make a really top design. Use the GSAP skills I gave you."

The agent studied the site's own language: the line cards and the planner's trip card (soft white surfaces with the large radius, short coloured marks, hairlines inside one surface), and the GSAP Flip of the line dialog (power3.inOut). It queried the `ui-ux-pro-max` GSAP presets: Flip with a shared `data-flip-id`, short list stagger, `matchMedia` for reduced motion. No preset matched drawing a path, so a plain `stroke-dashoffset` tween was used.

**Effect:** the transit-ticket look (notches, perforation, tinted stub) was replaced by the site's own components.

*`/tickets` is laid out like the planner (new `TicketShop.tsx`; `BuyTicket.tsx` removed):*
- The types on sale are choices on the left: radio cards with the type's mark (amber for the single ticket, ink for the pass, never a line colour), name, price, conditions and rules.
- A sticky purchase card on the right has three steps:
  - *Your ticket*: tickets 1 to 5 and the total, then *Buy N tickets*;
  - *Confirm your purchase*: the summary, *Back* and *Pay <total>*;
  - *N tickets bought*: a link to *my tickets* and *Buy more*.
- Purchase keys are kept per type, so changing type never reuses a sent key.

*GSAP motion:*
- the selection ring travels to the chosen ticket (Flip, 0.5 s, power3.inOut);
- the purchase card follows the height of each step while its content settles (0.45 s);
- a changed total rolls in (0.38 s, power3.out);
- the tick of a confirmed purchase is drawn after its circle settles;
- *My tickets* rows settle in once, 40 ms apart (`OwnedTickets.tsx`).
- None of it runs with reduced motion or without `matchMedia`.

*My tickets:* one row per ticket, like the planner's journeys: the type's mark and name, conditions, dates, and on the right the status chip and the price paid. The empty state is a card with the three marks and *Buy a ticket*.

*Staff ticket types:* the type's mark replaces the dot.

*Fixes made along the way:*
- A draft line "Tickets cannot be returned" was removed before it shipped: it would have been an invented rule.
- An accidental `git rm --cached` of `BuyTicket.tsx` was undone, so nothing is staged.
- A dangling selector left by the CSS rebuild hid the staff switch's styles. It was found in the screenshots and fixed.

*Tests:* the purchase tests were rewritten for the new flow, keeping every case:
- keys, a lost answer and *Finish this purchase*, the reload, another account;
- price changed, off sale, session ended;
- quantity, confirmation and *Back*, the chosen type.

Ran:
- web tests (149), lint and typecheck;
- `impeccable detect` on the changed files;
- `make up` and Playwright screenshots: the shop at 1440 and 390, a frame in the middle of the ring's travel, the confirmation, three tickets bought, my tickets, and the staff page with a switch off.

Choosing by click and by arrow keys was checked.

Follow-up prompt (normalized), with a screenshot of the account page: "Here it should be different: the user's details on the left and the tickets on the right, instead of that small button. About buttons: the card beside the map at the start must say *See timetables* even if the user does not click any stop. Finally, change only the animation for choosing tickets, which I did not like at all; use a good one with GSAP."

**Effect:**

*Account page:*
- The profile ("Your details") is on the left and a *My tickets* panel on the right.
- The panel shows the three newest tickets (type mark, name, date bought, status, price paid) and the number of active ones, with *See all my tickets* and *Buy tickets*. It replaces the small button under the form.
- The page reads the tickets after the account, so a failing ticket service never hides the profile.
- In `tests/account.test.tsx` the ticket list is stubbed, so the core calls those tests inspect stay the only fetches.

*Home map card:* with no stop selected it now offers *See timetables* (to `/timetables`).

*Choosing a ticket:*
- The travelling ring was removed.
- With GSAP, the chosen card is flooded with its type's tint from its coloured mark (a clip-path circle, 0.7 s, power3.inOut) while the card left behind drains back into its own mark (0.35 s). The chosen card settles from 0.985, and the purchase card's ticket name swaps in place.
- At rest and with reduced motion, CSS alone shows the tint, so nothing moves.

New tests:
- the account panel shows the three newest tickets and its links;
- the map card offers the timetables before any stop is chosen.

Ran:
- web tests (151) and lint;
- `make up`; the first attempt failed with a transient Docker "No such container" and passed on the second;
- Playwright screenshots of the account page, the map card, and the selection at 120, 300 and 800 ms.

Follow-up prompt (normalized, `/ui-ux-pro-max:design`), with a screenshot of the browser's date picker on the staff occupancy page: "Change this in the staff occupancy, and redesign the staff board with nice GSAP animations." The agent asked where the work should go (occupancy is 008, already on `main`). The student chose to keep it on the same branch as the ticket work, `006-tickets-design`.

**Effect (feature 008, web only):**

*Date field:*
- The browser's date input was replaced by `app/ui/DatePicker.tsx`, in the site's style. A button shows the chosen day (and *Today*); it opens a month calendar with weeks from Monday, today ringed in amber and the chosen day in ink, and *Today* and *Yesterday* shortcuts.
- Keyboard: arrows move by day or week, Page Up and Page Down by month, Home and End to the week's ends, Escape closes and returns focus.
- GSAP: the calendar grows out of its button, and a new month slides in from its side.

*Board (`OccupancyBoard.tsx`), laid out like the planner:*
- A sticky card on the left holds the line, direction and day, and the boardings-only note. The lines are rows with their colour mark; the chosen one floods with its colour from the mark (GSAP clip-path, as the tickets).
- On the right:
  - the line and direction as the title, with a live "updated" dot;
  - a *Day profile*: one bar per scheduled trip, its height the share of capacity, its colour the level, with the 50% and 85% bounds of TD-04 drawn, the number of trips with boardings, and the busiest trip;
  - the trips list. On today's board, trips that have left step back and the next one is marked *Next*.
- GSAP:
  - a new line, direction or day grows the bars in a short cascade and settles the rows in;
  - a count that changes on the 3-second refresh lights its row amber, then fades, and its bar grows to the new share.
- None of it runs with reduced motion.

*Fixes found in the screenshots:*
- The route column was too narrow, so routes were cut; the columns were rebalanced.
- The light-up first targeted the profile bar, which carries the same `data-trip` attribute. The selector was scoped to the rows.

*New tests* (`tests/date-picker.test.tsx`):
- the chosen day and *Today*;
- the grid starting on Monday;
- choosing a day;
- keyboard moves and Escape;
- the *Yesterday* shortcut.

One query in the agent's own new test was too broad and was scoped to the calendar.

Ran:
- web tests (155) and lint;
- `make up` and Playwright screenshots: the board at 1440 and 390, the calendar open, a frame during a line change;
- live updates: test validations published by hand with `rabbitmqadmin` for one trip of 2026-12-02 (local data only), whose row was captured lit at 32 of 80.

Follow-up prompt (normalized), with three screenshots: "I liked the occupancy board a lot. Changing direction on the left is smooth, but changing line is a bit laggy: make it better. By changing the staff panel I meant the staff area page: it can be better. And I still do not like the ticket choice much: maybe a slower, softer animation. Take your time; three things, done well, with the design skills."

**Effect:**

*1. Changing line on the occupancy board.*
- Measured first: the frame times for 1.5 s after a line change and after a direction change, normal and with the CPU slowed 6x. Both dropped about the same frames, so the lag the student felt was the motion's design, not cost. Three causes were found:
  - the line's flood started with `power3.inOut` after a 60 ms delay, so the click felt unanswered, while the direction pill starts at once;
  - the board collapsed to "Loading trips…" and grew back;
  - the line colour was set on the board's root, so a change restyled every row and blurred card (expensive in Safari).
- Fixes:
  - the chosen line now *blooms* from its mark: a feathered circle scaled by GSAP with transform and opacity only, `power3.out` from the first frame, 0.5 s;
  - the previous board stays on screen, dimmed, until the new one arrives, and its entrance waits for the new data;
  - the line colour is set only on the controls and the title.

*2. Staff area page.*
- Delivered tools come first, as large linked cards (*Tools*). Each has a live fact from its service: "2 types, 2 on sale" for ticket types, and today's boardings and trips for occupancy, or "No boardings yet today". A card lifts 2 px and its arrow steps 3 px on hover.
- Tools still to come are listed quietly in one panel (*On the way*), with their requirements and feature.
- The page reads the facts on the server, and a service that does not answer only hides its fact.
- The test that renders the page now awaits it (the page became async).

*3. Choosing a ticket.*
- The same bloom, slower and softer: 1.05 s, `power2.out`, a feathered edge, starting faint.
- The card left behind fades over 0.6 s without shrinking, its border colour eases over 0.6 s, the scale bump was removed, and the purchase card's ticket name crossfades.

Ran:
- web tests (155), typecheck and lint;
- `make up`. Two attempts failed with Docker "No such container", most likely a command running at the same time; a `make down` and `make up` then succeeded.
- The local database had been recreated at 22:26, so the earlier local test data is gone. None of the agent's commands removes volumes; only `make reset` does.
- Playwright screenshots: the staff page at 1440 and 390 and on hover; the line change at 60, 200 and 500 ms (new line already blooming, new board shown); the ticket bloom at 80, 220, 420 and 700 ms.

Follow-up prompt (normalized), with a screenshot of the home page while signed in: "When a person is signed in, remove the *Create account* and *Sign in* buttons and say something like hello and the user's name. In the nav bar remove *Sign out*: to sign out, go to the profile. And change *My account* to the user's name."

**Effect (005 web pages and the shared header):**
- `lib/session.ts` gains `signedInUser()`: the profile from the session and the name from `GET /api/v1/accounts/me` (open to any signed-in profile; the token carries no name). It asks once per request with React `cache` and returns no name when `core` does not answer.
- The header shows one button to the user's area, labelled with the first name (accessible name "My account (full name)" or "Staff area (full name)"), and falls back to *My account* or *Staff area*. *Sign out* is no longer in the header.
- The home hero, when signed in, replaces the two buttons with "Hello, <name>." and a quiet *Go to your account* or *Go to the staff area* link. Visitors still see both buttons.
- *Sign out* moved to the user's own area:
  - under the profile on `/account` ("Signed in as <email>");
  - at the top of `/staff`, because staff have no profile page ("Signed in as staff (<name>)"). `/staff` also greets by name.
- `SignOutButton` takes a class.
- New `tests/signed-in.test.tsx` covers:
  - the header naming the user without *Sign out*;
  - the fallback when `core` fails;
  - the greeting instead of the buttons, and the buttons for visitors;
  - *Sign out* on the account page.

Ran:
- web tests (160), typecheck and lint;
- `make up`. The local test passenger was registered again, because the student's `make reset` had removed the local data.
- Playwright screenshots: the home page as passenger, staff and visitor, the account page, the staff page, and the home page at 390.

Follow-up prompt (normalized), with a screenshot of the link: "Remove this, I do not want this button [*Go to your account*]." Effect: the signed-in home hero now shows only "Hello, <name>." (the header button already leads to the user's area). The link, its styles and its test assertion were removed. Ran: web tests (160), typecheck and lint.

### PR-2026-12-02-22 — Specification of feature 004, disruptions

- **Date used:** 2026-12-02
- **Text status:** normalized; the prompt was in Portuguese
- **Tool:** Claude Code (desktop app), Claude Opus 5.5, following the `speckit-specify` workflow; GitHub CLI; gitleaks 8.24.3 in Docker
- **Context:** steering files, constitution, `Structure.md`, `Team-Plan.md`, specs 003, 005, 006 and 008, code of `core` and `web` on `main` (`0cc4c05`); branch `004-disruptions`. Entries 15, 16 and 18 to 20 of this date are in PR #97, not yet on `main`

**Prompt (normalized):** "I will do feature 004 (disruptions), which the team plan gives to @MikeCelos. Read the project, verify the state on GitHub, tell me what exists and what is missing to decide, and then run `/speckit-specify`. Work in Spec Kit steps and stop after each one. Do not invent rules: mark assumptions, presume the 008 envelope and keep it open for U4, and propose a minimum first (create and close, show to the passenger, the event). Do not push or edit on GitHub without being asked."

**Effect:** Added `.ai/sdd/specs/004-disruptions/` (`spec.md`, `checklists/requirements.md`) and its row in the specs README. Three clarifications are open (period, editing, journey planner), with five open questions and eight assumptions. No code changed and no build or test run; gitleaks over the new directory (not over commits) gave no finding. Not committed, not pushed.

**Human review and intervention:** The clarifications were answered in the next entry. Review pending.

### PR-2026-12-02-23 — Clarifications of feature 004

- **Date used:** 2026-12-02
- **Text status:** verbatim; the prompt was in Portuguese
- **Tool:** Claude Code (desktop app), Claude Opus 5.5
- **Context:** the four questions of the previous entry (period, editing, journey planner, several disruptions), each with a recommended option A

**Prompt (verbatim):** "Sim, todas A"

**Effect:** Recorded C-01 to C-04 in `spec.md` and removed the markers; four acceptance scenarios added. While applying C-01 the agent added A-09 (period of a trip-scoped disruption), A-10 (delayed next departures) and O-06 (no editing deviates from the team plan), and corrected its own FR-008, which contradicted C-01 for a trip still running when the period ends. Checklist: 16 of 16, by the agent's reading. No code, build or test. Not committed, not pushed.

**Human review and intervention:** The student chose option A in the four questions. The student approved going on to the plan (next entry).

### PR-2026-12-02-24 — Plan of feature 004

- **Date used:** 2026-12-02
- **Text status:** verbatim; the prompt was in Portuguese
- **Tool:** Claude Code (desktop app), Claude Opus 5.5, following the `speckit-plan` workflow
- **Context:** `spec.md` of 004; plan and contracts of 006; code of `core`, `ticketing` (outbox) and `web`; `infra/dev/compose.yaml`; branch `004-disruptions`

**Prompt (verbatim):** "Sim, avança" (go on to `/speckit-plan`)

**Effect:** Added `plan.md`, `research.md` (P-01 to P-12), `data-model.md`, `quickstart.md` and two contracts. New open questions O-07 and O-08 for 009. Findings: migrations of `core` also run on H2; `core` has no service-day calendar; checks made before claiming the request key would repeat the kind of race found in PR #95. No code, build or test. Not committed, not pushed.

**Human review and intervention:** The student approved going on from the spec. The student approved going on to the tasks (next entry).

### PR-2026-12-02-25 — Tasks of feature 004

- **Date used:** 2026-12-02
- **Text status:** verbatim; the prompt was in Portuguese
- **Tool:** Claude Code (desktop app), Claude Opus 5.5, following the `speckit-tasks` workflow
- **Context:** spec, plan, research, data model and contracts of 004; tasks of 006 as the model

**Prompt (verbatim):** "Sim, avança" (go on to `/speckit-tasks`)

**Effect:** Added `tasks.md` with 37 tasks in six phases, tests before code, and interleaved concurrency cases in T011, T021 and T029. No code, build or test. Not committed, not pushed.

**Human review and intervention:** The student approved going on from the plan. The student approved going on to the analysis (next entry).

### PR-2026-12-02-26 — Analysis of feature 004

- **Date used:** 2026-12-02
- **Text status:** verbatim; the prompt was in Portuguese
- **Tool:** Claude Code (desktop app), Claude Opus 5.5, following the `speckit-analyze` workflow
- **Context:** spec, plan, tasks, research, data model and contracts of 004; constitution; `Team-Plan.md`

**Prompt (verbatim):** "Sim, avança" (go on to `/speckit-analyze`)

**Effect:** Read-only analysis by the agent of its own documents: 0 critical, 3 high, 9 medium and 4 low findings, reported to the student; no document of the feature changed, only this entry. No code, build or test. Not committed, not pushed.

**Human review and intervention:** The student chose to fix all of them (next entry).

### PR-2026-12-02-27 — Fixes after the analysis of feature 004

- **Date used:** 2026-12-02
- **Text status:** verbatim; the prompt was in Portuguese
- **Tool:** Claude Code (desktop app), Claude Opus 5.5
- **Context:** the 16 findings of the previous entry with the fix proposed for each

**Prompt (verbatim):** "Sim, corrige todos"

**Effect:** Fixed the 16 findings in spec, plan, research, data model, event contract and tasks: A-11 to A-15 added as assumptions, the deviation from the team process and its risk in `plan.md`, and T038 so that the request claim has a failing test first (38 tasks). No code, build or test. Not committed, not pushed.

**Human review and intervention:** The student accepted A-11 to A-14 with the proposals and chose to start the code before the team reviews. Team review pending.

### PR-2026-12-02-28 — Phases 1 and 2 of feature 004

- **Date used:** 2026-12-02
- **Text status:** verbatim; the prompt was in Portuguese
- **Tool:** Claude Code (desktop app), Claude Opus 5.5
- **Context:** answer to the question whether to start `/speckit-implement` with phases 1 and 2

**Prompt (verbatim):** "Sim, começa"

**Effect:** T001 and T003 to T008, each test before its code: migration V8, error codes and field errors in `core`, service-day calendar (same dates checked in the web), Lisbon time and the trips of a date; `validation.md` created. Run: core `./mvnw verify` (211 tests, after one run with two failures explained in `validation.md`), web lint, typecheck, 111 tests and build. Not run: the gateway, `make verify`, CI. T002 (team review) open. Not committed, not pushed.

**Human review and intervention:** The student read the report and said to go on to phase 3. Team review pending.

### PR-2026-12-02-29 — Phase 3 of feature 004 (US1)

- **Date used:** 2026-12-02
- **Text status:** verbatim; the prompt was in Portuguese
- **Tool:** Claude Code (desktop app), Claude Opus 5.5; Docker 28.4.0
- **Context:** answer to the question whether to go on to phase 3, create and close disruptions

**Prompt (verbatim):** "Sim, avança"

**Effect:** T009 to T018 and T038, each test before its code: creation with request key and outbox, closure, list, staff endpoints and staff page. Run: core `./mvnw verify` (351 tests, after one run with environment failures explained in `validation.md`), web lint, typecheck, 155 tests and build, gitleaks, and the forms through the gateway on port 80, which showed a lost answer breaking the page (fixed). Not run: `make verify`, CI, the virtual machines. Not committed, not pushed.

**Human review and intervention:** The student read the report and said to go on to phase 4. Team review pending.

### PR-2026-12-02-30 — Phase 4 of feature 004 (US2)

- **Date used:** 2026-12-02
- **Text status:** verbatim; the prompts were in Portuguese
- **Tool:** Claude Code (desktop app), Claude Opus 5.5; Docker 28.4.0
- **Context:** answer to the question whether to go on to phase 4; interrupted by a question about testing PR #98

**Prompts (verbatim):** "Sim, avança"; "Antes de avançar, queria testar o PR do rodrigomanao. Como posso fazer, dar commit do atual e mudar para o branch dele?"; "Avançe com a feature que estávamos a fazer, enquanto isso, vou dar clone do repositorio novamente, mas noutro sitio, e testo por ai, se nao houver problema..."

**Effect:** Explained how to test PR #98 in a separate folder; nothing was run for it. T019 to T027, each test before its code: effects of disruptions in `core`, one public operation, and marks in the line timetable, stops of the line, next departures and planner. Run: core `./mvnw verify` (399 tests, after one run with an environment failure explained in `validation.md`), web lint, typecheck, 202 tests and build, gitleaks, and the pages through the gateway, with the disruption tables failing and locked and the broker stopped. Not run: `make verify`, CI, the virtual machines. Not committed, not pushed.

**Human review and intervention:** The student read the report and, before phase 5, asked for the commit and push. Team review pending.

### PR-2026-12-02-31 — Commit and push of phases 1 to 4 of feature 004

- **Date used:** 2026-12-02
- **Text status:** verbatim; the prompt was in Portuguese
- **Tool:** Claude Code (desktop app), Claude Opus 5.5; gitleaks 8.24.3 in Docker
- **Context:** answer to the question whether to go on to phase 5

**Prompt (verbatim):** "Antes disso de commit e faça push do que temos ate agr. Depois verifique se há algum conflito com o PR do rodrigomanao"

**Effect:** Work of feature 004 up to phase 4 committed on `004-disruptions` with the authorship of the student, for push after the secret scan of the commits. Conflicts with PR #98 checked after the push with a trial merge, without changing any branch. No pull request opened.

**Human review and intervention:** The student read the result and asked for phase 5. Review pending.

### PR-2026-12-02-32 — Phase 5 of feature 004 (US3)

- **Date used:** 2026-12-02, finished on 2026-12-03
- **Text status:** verbatim; the prompts were in Portuguese, except the second
- **Tool:** Claude Code (desktop app), Claude Opus 5.5; Docker 28.4.0
- **Context:** after the commit, the push and the check of conflicts with PR #98

**Prompts (verbatim):** "Avance para a fazer 5"; "Continue"

**Effect:** T028 to T031, each test before its code: RabbitMQ in `core`, publisher of the outbox, and the connection variables in `infra/dev/compose.yaml` (review by @rodrigomanao pending). Run: core `./mvnw verify` (416 tests, after one run with an environment failure explained in `validation.md`), one deliberate fault to check a test, gitleaks, and a local stack with the broker up, stopped and back, with the form through the gateway. Not run: `make verify`, CI, the virtual machines. Not committed, not pushed.

**Human review and intervention:** The student read the report and asked for the commit and push before phase 6. Team review pending.

### PR-2026-12-03-01 — Commit and push of phase 5 of feature 004

- **Date used:** 2026-12-03
- **Text status:** verbatim; the prompt was in Portuguese
- **Tool:** Claude Code (desktop app), Claude Opus 5.5; gitleaks 8.24.3 in Docker
- **Context:** answer to the question whether to go on to phase 6

**Prompt (verbatim):** "Commit e push antes"

**Effect:** Phase 5 committed on `004-disruptions` with the authorship of the student, for push after the secret scan of the commits. No pull request opened.

**Human review and intervention:** The student asked to go on to phase 6. Team review pending.


### PR-2026-12-03-02 — Phase 6 of feature 004 (integration and validation)

- **Date used:** 2026-12-03
- **Text status:** verbatim; the prompt was in Portuguese
- **Tool:** Claude Code (desktop app), Claude Opus 5.5; gitleaks 8.24.3 and Docker 28.4.0
- **Context:** answer to the question whether to go on to phase 6, announced as including the merge of `main` into the branch

**Prompt (verbatim):** "Sim, avança"

**Effect:** T032 to T034; T035 except its last repetition. `main` merged locally (`4eef9a9`, not pushed), conflict in this log solved keeping both sides. Run: verify of the three services (416, 157 and 2 tests), web (269 tests), gitleaks, workflow guard, quickstart scenarios 1 to 11, with scenario 10 differing because of `proxy.ts` of 005 (not changed). Not run: `make verify` (no `make`), CI, the virtual machines. T036 and T037 not done.

**Human review and intervention:** The student read the report and asked for the correction of scenario 10. Team review pending.

### PR-2026-12-03-03 — Correction of scenario 10, commit and push (004)

- **Date used:** 2026-12-03
- **Text status:** verbatim; the prompt was in Portuguese
- **Tool:** Claude Code (desktop app), Claude Opus 5.5; gitleaks 8.24.3 and Docker 28.4.0
- **Context:** scenario 10 differed because of `proxy.ts` (005)

**Prompt (verbatim):** "Corriga o cenário 10 aqui e agora. Depois de commit e push"

**Effect:** `proxy.ts` lets the request of a form reach its action when the session is not readable, test first. Run: web lint, typecheck and 274 tests, and five cases through the gateway. Phase 6, with the merge of `main`, committed on `004-disruptions` with the authorship of the student, for push after the secret scan. No pull request opened.

**Human review and intervention:** Pending.

### PR-2026-12-03-04 — Review and test of PR #98 (006)

- **Date used:** 2026-12-03
- **Text status:** verbatim; the prompts were in Portuguese
- **Tool:** Claude Code (desktop app), Claude Opus 5.5; Docker 28.4.0
- **Context:** PR #98 by @rodrigomanao (`0a0dcd2`), in a separate worktree and a throwaway local stack

**Prompts (verbatim):** "Vamos fazer review e teste do 98 primeiro, como faço?"; "Corra os comandos para iniciar"; "Sim, revê o código"; "Tive a testar, e não encontrei os problemas que referiu. Sim, mantemos de 1 a 5."

**Effect:** Findings reported to the student only; nothing published and no file of the PR changed. Run: lint, types, 160 tests and build of the PR, 8 temporary tests, and the purchase findings repeated in the browser through the gateway with the requests delayed by 1.5 s or less. Not run: real failures of services, screen reader, CI.

**Human review and intervention:** The student tested by hand at normal speed and did not see the problems. As owner of 006, decided to keep 1 to 5 tickets per confirmation, each its own purchase (A-05); not yet written in spec 006.

### PR-2026-12-03-05 — Merge of main with PR #98 and pull request of feature 004

- **Date used:** 2026-12-03
- **Text status:** verbatim; the prompts were in Portuguese
- **Tool:** Claude Code (desktop app), Claude Opus 5.5; gitleaks 8.24.3 and Docker 28.4.0; GitHub CLI
- **Context:** PR #98 merged into `main` (`abbe261`)

**Prompts (verbatim):** "Vou aceitar assim, vou esperar que entre no main e depois vou lhe pedir para resolver os conflitos e fazer o meu PR. Por enquanto nao precisa de fazer nada"; "O pr 98 ja entrou, resolva os conflitos e abra o PR"

**Effect:** Merged `main`, solved the conflicts (entries of 004 of 2026-12-02 renumbered by one), adapted one test to the asynchronous staff page. Run: web (290 tests), core (416), gateway scenarios, gitleaks and the workflow guard; details in `validation.md`. Pushed and proposed as a pull request.

**Human review and intervention:** The student accepted PR #98 as it was. Team review pending.

### PR-2026-12-03-06 — Frontend of feature 004 (disruptions), on PR #99

- **Date used:** 2026-12-03
- **Text status:** normalized; the prompt was in Portuguese
- **Tool:** Claude Code (CLI), Claude Opus 5.5
- **Context:** branch `004-disruptions` of @Gmoreira346; @rodrigomanao was authorised to change its frontend

**Prompt (normalized):** "Fix this and make it beautiful: GSAP animations, and the choice of day and time like on occupancy, with a nice card. On the home page, before a stop is clicked, the card shows the disruptions and, where it applies, something on the map when a station or a stretch is out of service."

**Effect (web only):**
- New public route `/api/network/notices`: today's disruptions joined with today's timetables (the lines they touch, the stops, cancelled and delayed trips), and the stops closed now.
- Home: the map card shows today's notices (or "Good service") before a stop is chosen. On the map, closed stops are struck through and stretches between consecutive closed stops are drawn as a dashed red track (GSAP). A chosen stop that is closed says until when.
- Staff form: type tiles with icons, lines as rows that bloom from their mark, the period as one card with the site's calendar and 24-hour time fields plus quick durations, a delay stepper, affected stops as chips, and a notice counter. The form follows each change of type with GSAP. Recorded disruptions are cards; a new one arrives lit.
- Shared pieces: `DatePicker` (unique ids, configurable shortcuts), `TimeField`, the `useBloom` hook.
- The form tests were adapted to the new controls; what they check is unchanged.

Fixes found by looking at the result:
- The trip effects add up every disruption, so a delay was first shown with the stop closed by another disruption. Each notice now takes its stops from its own stop effects (a diversion of trips uses its trips' stops, without stops other disruptions close), and a stop closed for every line names no line.
- Disruptions of the day that had already ended were listed; only those not ended are shown, ordered by severity (closed stops, cancellations, diversions, then delays).
- The delay box stretched across the form; it now takes its content's width.

New tests (`tests/service-notices.test.tsx`):
- the notices route (lines from trips, own stops, closures first, ended ones left out, 503 without `core`);
- closed stretches only for two or more consecutive closed stops of the same line;
- the card's good-service, unavailable and list states;
- the 24-hour time field.

Ran:
- web lint, typecheck, tests (298) and build;
- `make up` with local test disruptions created through `core` (a closed stop, a three-stop diversion on line 1, a delay on line 2; local data only);
- Playwright screenshots at 1440 and 390: the home card with notices, the struck-through stops and dashed stretch on the map, the closed stop's card, the staff form (diversion with stop chips, calendar open in the period card) and the recorded list.

Follow-up prompt (normalized), with a screenshot: "When I click a stop I cannot scroll when the information is too long to reach the *See timetables* button." Effect: the chosen stop's content fills the map card's fixed height.
- The departures scroll inside the card, with no scrollbar and a soft fade at the bottom, and *See all timetables* always stays visible below them.
- The rows keep their content's height (`grid-auto-rows: max-content`). The first attempt squeezed them on top of each other; the screenshot showed it, and this fixed it.
- The service notices inside a departure are smaller.

Ran: web tests (298) and lint; `make up` and Playwright, on Loja de Cidadão with the local test disruptions: the list scrolls to its last departure and the link stays visible.

### PR-2026-12-03-07 — Review follow-up on 004 notices, and resilience of ticketing's calls to core

- **Date used:** 2026-12-03
- **Text status:** normalized; the prompts were in Portuguese
- **Tool:** Claude Code (CLI), Claude Opus 5.5
- **Context:** a post-merge review of feature 004 by a colleague (two P2 findings), and the architecture diagram's synchronous REST arrow from `ticketing-service` to `core-service` ("timeout + retry + circuit breaker", `tech-stack.md`)

**Prompts (normalized):**
- "Is this important, or can we forget it?" (the two findings). The agent confirmed both on `main`:
  - the core outbox marks an event published when RabbitMQ confirms it, even with no queue bound;
  - the home notices counted the aggregate trip effects per disruption.
- "Let's fix point 2 and implement the REST arrow."

**Effect:** branch `fix/notices-and-core-resilience`, from `main`.
- **Home notices (004):**
  - each notice now counts only the effect of its own type: a delay counts delayed trips, a cancellation cancelled trips;
  - a notice with nothing left for passengers (a delay whose trips a cancellation replaced) is left out instead of showing "Trips run late";
  - two tests cover the overlap: a delay fully replaced, and a delay partly replaced. Both failed before the fix.
- **Ticketing to core (008):**
  - `CoreTripCatalogue` calls core's timetables through Resilience4j (core modules only; its Spring Boot starter does not target Boot 4): a retry and a circuit breaker, with the existing 2 s timeout and 10-minute cache;
  - the policy is `CoreCallPolicy`, configured by `metro.core.retry.*` and `metro.core.circuit.*`;
  - new `CoreTripCatalogueTest` (5 tests): a passing failure retried; a 404 taken as an answer without retry; giving up after the last attempt; the circuit opening, failing fast without a request, then closing after a successful trial; the cache answering without a call;
  - research R-04 of 008 records the decision.
- **Point 1** (unroutable `DisruptionCreated` before 009 binds its queue) is not changed. It is a decision for the owners of 004 and 009 before 009 starts: declare the 009 queue ahead, or publish with `mandatory` and keep returned events in the outbox.

Ran:
- web lint, typecheck and tests (300);
- `./mvnw verify` of `ticketing` in Docker: 162 tests and Checkstyle.

The new ticketing tests failed first by not compiling (the policy class did not exist yet), not by an assertion.

**Human review and intervention:** The student chose to fix point 2 and to implement the arrow. The student commits and pushes.

### PR-2026-12-02-02 — Staff maintenance of network and timetables (feature 003, US3)

- **Date used:** 2026-12-02
- **Text status:** normalized; the prompts were in Portuguese
- **Tool:** Claude Code (CLI), Claude Opus 5.5; JDK 21, Docker Desktop, Node 22
- **Context:** `Documentation/Team-Plan.md`; feature 003 `spec.md`, `plan.md`, `data-model.md`, `tasks.md`, `contracts/network-timetables.md`; Q-05 and Q-06 in `Structure.md`; existing `core` timetable code and the web staff area (feature 008 pattern)

**Prompt (normalized):** "So what is the next feature I have to do?" Then: "Yes" (to starting with US3 of 003 on a new branch).

**Effect:**

The agent read the team plan and reported that:
- 003 was the open feature;
- 011 is blocked by 004 and 007;
- H3 and U7 are still open.

On branch `feat/003-staff-maintenance` it did T018–T022:

*`core`:*
- `PUT .../staff/lines/{lineId}/directions/{directionId}/stops` and `.../timetables/{serviceDayType}`, staff only.
- `TimetableMaintenanceService` (transactional) and `JdbcTimetableMaintenanceRepository`.
- Request and response records and six error codes.
- A new timetable version must start after today in Europe/Lisbon. Earlier versions are kept, and the same start date twice is a conflict.
- Trips must follow the direction's order, and their times must not go backwards.
- A stop-sequence change may not move a stop that published stop times use.

*`web`:*
- `/staff/network` (stop sequence) and `/staff/timetables` pages, with server actions.
- Text format for trips: one per line, a column per stop, `-` for a skipped stop, `+1` after midnight.
- "Start from today's timetable" loads the current version into the form.
- The staff tile now links to the pages.

*Tests:* `TimetableMaintenanceApiIntegrationTest` (10) and `staff-network-timetables.test.tsx` (13).

*Records:*
- The contract now gives the request bodies, the response and the errors.
- `tasks.md` and `validation.md` are updated.

Ran:
- `./mvnw verify`: 97 tests, BUILD SUCCESS. The first run, without Docker, failed only in the 10 Testcontainers classes, so Docker Desktop was started and the suite run again.
- Web `npm test` (90), lint, typecheck and build.

Not run:
- the maintenance writes on PostgreSQL;
- the pages by hand in a browser (T026);
- T023 `ScheduleChanged`, which waits for U4.

**Decisions made by the agent, to confirm:**
- The request body shapes, which the contract had left open.
- The `STOP_SEQUENCE_IN_USE` rule. The schema ties stop times to `(position, stop)`, and Q-06 does not say how to version a stop sequence, so this is an open question for the team.
- A version's dates come from the form as dates only (midnight UTC).

**Human review and intervention:** The student reviews the diff and does the commit, push and pull request.

Follow-up prompt (normalized): "In timetables, do not require an official site; staff choose as they want. Also, when I try to change a stop I cannot, and I get this page [screenshot: 'This page couldn't load']. And we must be able to add stops."

**Effect:**

*Error page:* the cause was the gateway, which forwarded the host without the port, so Next.js aborted every Server Action ("x-forwarded-host does not match origin"). `infra/dev/gateway/nginx.conf` now forwards `$http_host`.

*`core`:*
- `V8__optional_timetable_source.sql`.
- An optional `source` on new timetable versions.
- Stop-sequence entries are `{stopId}` or `{name}`, and new stops are created.
- Stops can be inserted, moved and removed. Published stop times are renumbered to their stop's new position. Removing such a stop, or changing the order among such stops, is still refused (409), because it would lose or break published times.

*Tests:* 5 new integration tests; `CoreApplicationStartupTest` now expects migration 8.

*`web`:*
- Stop editor with add (existing or new, at a position), move up/down and remove.
- Optional source in the timetable form.
- The passenger source link only when there is an address.

*Records:* the contract, the RF-18 wording in the spec (marked "to be confirmed by the team"), and `validation.md`.

Ran:
- `./mvnw verify` (102), web tests (93), lint, typecheck and build.
- `make up`, then on the local PostgreSQL: insert a stop with the times kept, a version without a source, and the 409. The test data was removed afterwards.

**Human review and intervention:** The decision to drop the official-source requirement for staff versions changes the 003 spec. It was given by @hramos08 and must be confirmed by the team.

Follow-up prompt (normalized): "When I try to change a stop or create a new one it does not let me and gives this error: 'Published timetables use stops at positions this change would move or remove'. Could you make changing timetables more intuitive, and remove the official-document part completely?"

**Effect:**

The cause was the agent's own rule. Every stop of lines 1 and 2 has published times, so any move or removal was refused, and so was an insertion on the earlier version of the page. That rule was replaced; the new behaviour is in `validation.md` and the contract:
- Stops can be moved, removed, renamed and created. Times follow their stop; a removed stop's times and any trips left empty are deleted.
- The timetable page is a grid that opens with today's timetable, with add (copy N minutes later) and remove trip, and automatic midnight detection.
- The source fields were removed from the page.

Ran:
- `./mvnw verify` (103) and web 94 tests, lint, typecheck and build.
- `make up`, then on the local PostgreSQL: move and restore a stop, with all 616 times kept.

**Human review and intervention:** Free removal deletes published times at once (not versioned by Q-06). The decision was given by @hramos08 and must be confirmed by the team.

Follow-up prompt (normalized): "When I add a new stop it does not appear on the map, nor in the staff area, and when I change a stop's order the map looks wrong [screenshot: República floating off the lines]."

**Effect:**

Diagnosed from the local database, the gateway log and a probe of `layoutNetwork` on the live data:
- The new stop had never been saved; adding it only puts it in the page's list.
- The map averaged the places that lines give a shared stop.

Changes:
- A marker per place in `layoutNetwork`, with a unique key, and the station card merging the lines.
- In the stop editor, an unsaved-changes notice, a prompt before leaving, and Save enabled only with changes.

Ran: web 96 tests, lint, typecheck and build; `make up`.

**Human review and intervention:** The student checks the map and the editor in the browser.

### PR-2026-12-03-25 — Finishing feature 003: decisions D-1 to D-5 (staff maintenance)

- **Date used:** 2026-12-03
- **Identifier:** PR-2026-12-03-07 on branch `feat/003-staff-maintenance`; renumbered when `main` was merged in, because `main` had used that number
- **Text status:** normalized; the prompt was in Portuguese
- **Tool:** Claude Code (desktop app), Claude Opus 5.5; JDK 21, Docker Desktop, Node 22, Playwright 1.65.2 with the installed Chrome
- **Context:** `AGENTS.md` and the files it points to; feature 003 `spec.md`, `plan.md`, `tasks.md`, `contracts/network-timetables.md`, `quickstart.md`, `validation.md`; `Team-Plan.md`; the staff network and timetable code in `core` and `web`

**Prompt (normalized):** "Finish feature 003. Record my decisions D-1 to D-5 in the spec as decisions of the feature owner, to be confirmed by the team:
- D-1: staff timetables need no source document, and Q-06 still applies.
- D-2: an intuitive timetable grid, with one column per trip and one row per stop. It supports copy with an N-minute shift, delete and shift a trip, tomorrow as the default date, errors in the cell, and a before/after preview. No new dependencies.
- D-3: stop-order changes show on the map and the line pages, with no stale cache.
- D-4: a new stop gets its marker and name in the right place, and a shared stop gets one marker.
- D-5: order changes propagate in one transaction to other lines and reverse directions that share the stretch. The page lists them and asks for confirmation. Times must keep increasing, otherwise the change is refused and the trips are named. Never invent times; ask when a case is undecided.

Update the spec, plan, contract and tasks, then run /speckit-analyze. Work by TDD; schema changes go in V9 or later; T023 stays blocked until U4. Write the passenger e2e (T016) and a staff e2e. Run verify, lint, typecheck, test, build, `make up` and the quickstart in the browser, and record real results. Mark only verified tasks, update Team-Plan, the specs README and this log, and make small commits on `feat/003-staff-maintenance`."

Answers to the agent's questions:
- Times broken by a reorder: "Staff type new times", saved in the same transaction, changing the versions in place.
- Removing a stop in a shared stretch: "Yes, propagate".

Mid-task: "Do not open a pull request."

**Effect:**

Docs (commits `0a6b1cf`, `c5ac1e3`):
- D-1 to D-5 and the answers went into spec › Clarifications, with FR-001 to FR-010 and open questions O-01 to O-03.
- Plan addendum, contract (`stopTimes`, `changedDirections`, `POST .../stops/preview`, `409 STOP_TIMES_NOT_INCREASING`), data model, quickstart steps 7–9, tasks T027–T037.
- /speckit-analyze findings I1–I4 fixed.

Code:
- `V8__optional_timetable_source` was renamed to V9, because `main` has `V8__disruptions` (`c6bd28e`).
- `core` (`a19aeea`, `f112ba5`): `StopSequencePropagation`, a stop-change preview, typed times, the minute-by-minute time check, and `changedDirections`. Maintenance tests now run on H2 and PostgreSQL.
- `web` (`608b0ca`):
  - the timetable grid by trip columns, with copy, shift, delete, cell errors, tomorrow by default and a preview;
  - stop-change review with the propagated directions and typed times;
  - cache clear and refresh after saves;
  - 4 new map tests, which passed with no geometry change.
- Playwright (`58ab5c6`): `e2e/timetable.spec.ts` (T016) and `e2e/staff-maintenance.spec.ts`; new devDependency `@playwright/test`.

Ran:
- `./mvnw verify`: 475 tests, BUILD SUCCESS.
- Web: 331 tests, lint, typecheck and build.
- `make up`, `make health`, then `npm run e2e`: 3 passed.
- The passenger pages by hand in the built-in browser.

The e2e run found a real defect: the stop preview returned 500 on PostgreSQL (a placeholder reached SQL). It was fixed test-first on PostgreSQL.

On the local database only, the agent deleted the `flyway_schema_history` row of the old V8 so that V8 disruptions and V9 could apply. Results and leftovers are in `validation.md`.

**Human review and intervention:**
- D-1 to D-5 and O-01 to O-03 are decisions of @hramos08 and must be confirmed by the team.
- The agent was refused reading the local staff credentials, so the staff pages were not checked by hand (only by Playwright).
- No pull request, at the student's request. The commits are local on `feat/003-staff-maintenance`.

### PR-2026-12-03-08 — Trial mode for staff stop changes (feature 003)

- **Date used:** 2026-12-03
- **Text status:** prompts translated from Portuguese; the meaning is kept
- **Tool:** Claude Code (desktop app), Claude Opus 5.5
- **Context:** the staff stop editor (`app/staff/network`) after PR-2026-12-03-25

**Prompts:** "Do not make a pull request." Then: "For now, when I change something in the lines, do not save it to the database; to experiment, just update the page."

**Effect:**
- No pull request and no push. The commits are local.
- `/staff/network` is in trial mode. The read-only review still runs, and "Apply on this page" changes only the page, including the propagated directions. There is a discard button, and nothing is written to `core`.
- 2 tests were written first, failed, and now pass. Web lint, typecheck, 333 tests and the build pass.
- Details and limits are in `validation.md`.

**Human review and intervention:** @hramos08 decides when to switch trial mode off (`TRIAL_ONLY`). The staff e2e fails while it is on.

### PR-2026-12-03-09 — Restoring the lines, back to the 003 branch, add and remove only (feature 003)

- **Date used:** 2026-12-03
- **Text status:** prompts translated from Portuguese; the meaning is kept
- **Tool:** Claude Code (desktop app), Claude Opus 5.5
- **Context:** the local database and the staff stop editor after PR-2026-12-03-08

**Prompts:**
1. "I want you to put the lines back as they were before."
2. "But could you do that on a feature 003 branch?" The student then chose "Switch to the branch".
3. "Can you make it so stops cannot be changed, only added and removed?"

**Effect:**

Prompt 1:
- On the local database, `line-1`/`outbound` had República, Mercado and Câmara out of order. Its order was set back to V6 in one transaction, with every time kept with its stop.
- The e2e leftovers were deleted: 8 `stop-e2e-*` stops and 2 test timetable versions of `line-3`.
- Checked: the six directions equal V6, and the 16162 stop times equal V7.

Prompt 2: branch `feat/003-staff-maintenance` had been deleted after the switch to `main`. It was recreated from its last commit (`f9c986a`) and the stack was rebuilt from it.

Prompt 3: the stop editor no longer offers moving or renaming, only adding and removing. Web lint, typecheck, 333 tests and the build pass.

**Human review and intervention:** @hramos08 checks the editor in the browser. The staff e2e must be rewritten for trial mode and add-and-remove only.

### PR-2026-12-03-10 — Staff e2e rewritten for the new stop rules (feature 003)

- **Date used:** 2026-12-03
- **Text status:** translated from Portuguese; the meaning is kept
- **Tool:** Claude Code (desktop app), Claude Opus 5.5; Playwright 1.65.2 with the installed Chrome
- **Context:** PR-2026-12-03-09; `e2e/staff-maintenance.spec.ts`

**Prompt:** "Yes, rewrite it." This answered the agent's offer to rewrite the staff e2e for add-and-remove only, without saving.

**Effect:**
- The staff e2e checks trial mode, adding and removing only, propagation to line 2 on the page, discard, and that `core` is unchanged.
- The timetable part stops at the preview, so a run leaves nothing in the database.
- The local stack had been stopped, so `make up` was run first.
- `npm run e2e`: 4 passed, with the same database counts before and after. Web lint and typecheck pass.

**Human review and intervention:** @hramos08 asked for the rewrite. The student still has to check the page by hand.

### PR-2026-12-03-11 — Trial stops on the map and kept when coming back (feature 003)

- **Date used:** 2026-12-03
- **Text status:** translated from Portuguese; the meaning is kept
- **Tool:** Claude Code (desktop app), Claude Opus 5.5
- **Context:** PR-2026-12-03-08 to -10; the staff stop editor and the home map

**Prompt:** "But when I add a stop it does not appear on the map, and when I come back the stop I just added is not there either." The agent asked how it should work, and the student chose "Keep in the browser": still nothing in the database.

**Effect:**
- Trial changes are kept in the browser (`lib/trial-network.ts`, `localStorage`). The editor keeps them across visits, and the home map on that browser draws them with a note.
- A trial-only stop shows "not saved, no times".
- Tests were written first: 6 new unit tests, 339 in total. Lint, typecheck and build pass. `npm run e2e`: 4 passed, extended to the map and the return to the editor.
- The database is unchanged.

**Human review and intervention:** the choice of keeping changes in the browser was made by @hramos08. The student still has to check the editor by hand.

### PR-2026-12-03-12 — Times of a stop added in trial mode (feature 003)

- **Date used:** 2026-12-03
- **Text status:** translated from Portuguese; the meaning is kept
- **Tool:** Claude Code (desktop app), Claude Opus 5.5
- **Context:** PR-2026-12-03-11; the staff stop editor, `/staff/timetables` and the home map

**Prompt:** "When a stop is added between two stops, could you ask how long it takes to reach that stop and how long it takes to reach the next stop, and update every affected timetable? At the first position it only needs the time to the next stop, and at the last only the time to reach the new stop."

The agent asked two questions:
- First position: the student chose "Leave earlier" (other times unchanged).
- Where the times are kept: the student chose "In the browser, as a trial".

**Effect:**
- `lib/trial-timetables.ts` holds the rules.
- The editor asks the minutes, recalculates the three service days of the direction, and keeps them in the browser.
- `/staff/timetables` shows the trial times with saving off.
- The map's next departures use them through `POST /api/departures`.
- Tests were written first; 353 tests, lint, typecheck and build pass. `npm run e2e`: 4 passed. The database is unchanged.
- Details are in `validation.md`.

**Human review and intervention:** @hramos08 made the two choices above. The student still has to check the pages by hand.

### PR-2026-12-03-13 — Map with an added stop, and new trips with times (feature 003)

- **Date used:** 2026-12-03
- **Text status:** translated from Portuguese; the meaning is kept
- **Tool:** Claude Code (desktop app), Claude Opus 5.5
- **Context:** PR-2026-12-03-12; a screenshot of the home map with a trial stop "Helder" before República

**Prompt:** "Could you fix the map when I add a stop? See how it looks in the image. And when I add a new trip, give it times straight away, based on the other trips."

**Effect:**
- **Cause of the map problem:** reproduced on the live data. The added stop made line 1 as long as line 2, so line 1 was placed first and spread evenly.
- **Map fix:** `layoutNetwork` now places first the longest line whose stop groups fit the drawing.
- **Add trip:** it now repeats the last trip at the gap between the last two trips (or the copy-and-shift minutes when there is one trip).
- **Tests:** written first; 358 tests, lint, typecheck and build pass. `npm run e2e`: 4 passed. Checked on the live map in the browser.

**Human review and intervention:** the rule for the new trip's times is the agent's reading of "based on the other trips". It is recorded in `validation.md` for @hramos08 to confirm.

### PR-2026-12-03-14 — New trip could not be submitted; trip tools (feature 003)

- **Date used:** 2026-12-03
- **Text status:** translated from Portuguese; the meaning is kept
- **Tool:** Claude Code (desktop app), Claude Opus 5.5; Playwright with the installed Chrome
- **Context:** PR-2026-12-03-13; a screenshot of "Minutes for copy and shift" next to "Add trip"

**Prompt:** "When I add a new trip I can't submit the change. I also don't understand what the thing in the screenshot does. And did you remove the option to put it wherever I wanted?"

**Effect:**
- **Cause:** a probe in Chrome found that a direction with trial stops but no trial times showed 0 trips, with saving off.
- **Trial grid:** it now shows the real trips under the trial stops, and the timetable is applied in the browser.
- **Placement:** "Add trip" takes a departure time (suggested, editable) and places the trip by time.
- **Other:** "Add empty trip" is back, and the minutes field says what it is for.
- **Checks:** 362 tests, lint, typecheck and build pass. `npm run e2e`: 4 passed. The database is unchanged.

**Human review and intervention:** @hramos08 checks the timetable page by hand. Applying timetables in the browser for trial directions follows the student's earlier choice of trial mode.

### PR-2026-12-03-15 — Choose where an added stop goes (feature 003)

- **Date used:** 2026-12-03
- **Text status:** translated from Portuguese; the meaning is kept
- **Tool:** Claude Code (desktop app), Claude Opus 5.5; Playwright with the installed Chrome
- **Context:** PR-2026-12-03-14; the trip placement answer

**Prompt:** "But I wanted to keep putting the stop wherever I wanted." Asked how, the student chose "choose the neighbour".

**Effect:**
- **Stop editor:** the position number is replaced by a list "Where to add it": at the start, or after any stop of the list (at the end by default).
- **Minutes:** still asked from the stop before and to the stop after, as the chosen place needs.
- **Tests:** unit tests and the staff e2e choose the place from the list.
- **Checks:** 363 tests, lint, typecheck and build pass. `npm run e2e`: 4 passed. The database is unchanged.

**Human review and intervention:** @hramos08 chose the list of neighbouring stops over a position number.

### PR-2026-12-03-16 — Map with a one-line stop in a shared stretch; trial changes on the timetables page; commit authorship (feature 003)

- **Date used:** 2026-12-03
- **Text status:** translated from Portuguese; the meaning is kept
- **Tool:** Claude Code (desktop app), Claude Opus 5.5; Playwright with the installed Chrome; the app's browser pane
- **Context:** PR-2026-12-03-15; a screenshot of the map with "Helder" and "Helder2"

**Prompt:** "When I added it there, it ended up like this on top, since it is not part of the other line, and so it is all out of shape. When I go to the timetables I can't see what was changed, and the new stops are not there either. And don't commit as co-author. I don't know if you are doing it, but commit only as if I were the author."

**Effect:**
- **Map:** a stop that one line adds inside a stretch it shares with another line takes a normal place among that stretch's stops. Stops that one line alone serves no longer make interchanges.
- **Timetables page:**
  - shows the trial stops, marked as such;
  - says per line what was added and removed;
  - plans trips with the trial times (`POST /api/journeys`).
- **Commits:**
  - the "Co-Authored-By" line was removed from the 20 local commits of `feat/003-staff-maintenance`, with no pushes (the trees are unchanged);
  - commits are made with the student as the only author.
- **Checks:** 369 tests, lint, typecheck and build pass. `npm run e2e`: 4 passed. The database is unchanged.

**Human review and intervention:** @hramos08 asked for the authorship change. The line pages still show only the saved network.

### PR-2026-12-03-17 — No trial note on the timetables page; a new stop on every line between the same stops; new trips reach every stop (feature 003)

- **Date used:** 2026-12-03
- **Text status:** translated from Portuguese; the meaning is kept
- **Tool:** Claude Code (desktop app), Claude Opus 5.5; the app's browser pane on a local dev server
- **Context:** PR-2026-12-03-16; screenshots of the trial note on the timetables page, which also sat under the header

**Prompt:** "Take this out of here, fix this thing at the top, and when I add a new stop you could add an option that puts it in both lines that have the same previous and next stops. Also, when I add a new trip I can't get it to show those new stops."

**Effect:**
- **Timetables page:** the trial-changes note is removed (and with it the overlap at the top). Trial stops are still marked "(trial stop)" in the stop lists, and trips are still planned with the trial times.
- **Stop editor (trial mode):** when the new stop goes between two stops, it lists the other directions that run straight between them, either way, as checkboxes "Also add it to the other lines between … and …". The ones ticked get the same stop. Their times are recalculated with the same minutes, swapped for the other direction. The review and the applied message list them.
- **Timetables editor:** "Add trip" copies the last trip before the chosen time that serves the most stops (the whole line), not just the trip before it. So a new trip has times at every stop, trial stops included, even when the trip before is a short one.
- **Tests:** unit tests for the new option and for the trip template; the planner tests and the staff e2e expect no note.
- **Checks:** 371 tests, lint, typecheck and build pass. Checked by hand in the browser pane: a stop added after Portagem went into all four directions of lines 1 and 2, with recalculated times, and a trip added at 12:01 had a time at it and showed in the planner. `npm run e2e` was not run. The database is unchanged.

**Human review and intervention:** @hramos08 asked for the three changes. The reading of "new trips don't show the new stops" (the copied trip was a short one) is the agent's and is open to the student's check.

### PR-2026-12-03-18 — Trial notes removed; the other lines offered per line, only where they fit; commits as the student (feature 003)

- **Date used:** 2026-12-03
- **Text status:** translated from Portuguese; the meaning is kept
- **Tool:** Claude Code (desktop app), Claude Opus 5.5
- **Context:** PR-2026-12-03-17; screenshots of the copy/shift minutes field, the "Trial timetable" note, the "Trial mode" note and the map's trial note

**Prompt:** "Take out what is in the images. You can make commits, but don't put yourself as co-author, so that I am the only author and you are not linked in the contributions. And when I create a new stop you should give the option to join the other lines or not, but only the lines that make sense."

**Effect:**
- **Notes removed:**
  - the "Trial timetable" note of the staff timetables page;
  - the "Trial mode" note of the staff network page (the "Discard trial changes" button stays, on its own);
  - the trial note of the home map.
- **Other lines:**
  - for a new stop, the editor offers one checkbox per line, unticked by default;
  - only lines with a direction that runs straight between the chosen stop before and stop after are offered, including this line's other direction;
  - a ticked line gets the stop in each of those directions.
- **Not done:** the copy/shift minutes field (first screenshot) was kept. FR-003 asks for copying and shifting a trip by N minutes, so it was left for the student to decide.
- **Commits:** the work of PR-2026-12-03-17 and this one was committed with the student as the only author.
- **Checks:** 371 tests, lint, typecheck and build pass. `npm run e2e` was not run.

**Human review and intervention:** @hramos08 asked for the removals and the per-line choice. The minutes field is pending the student's decision.

### PR-2026-12-03-19 — A shift also moves the trips it reaches (feature 003)

- **Date used:** 2026-12-03
- **Text status:** translated from Portuguese; the meaning is kept
- **Tool:** Claude Code (desktop app), Claude Opus 5.5
- **Context:** PR-2026-12-03-18; a screenshot of the timetable grid after a shift

**Prompt:** "When you shift, the rest of the trips that were affected should also change by the same shift." Then: "And could you explain how copy works?"

**Effect:**
- **Timetables editor:** ⇥ moves the trip and, by the same minutes, each trip it now reaches or passes. Later trips are checked when the shift is later, and earlier trips when it is earlier, at the first stop both serve. The chain stops at the first trip that is far enough away (`shiftTrips` in `lib/staff-maintenance.ts`). The hint says so.
- **Copy (⧉):** explained in the chat only; nothing was changed.
- **Tests:** a unit test for the chain of shifts.
- **Checks:** 372 tests, lint, typecheck and build pass. `npm run e2e` was not run.

**Human review and intervention:** @hramos08 asked for the shift change. "Affected" was read as the trips the shifted one reaches or passes, not every later trip; this is open to the student's check.

### PR-2026-12-03-20 — A copy also moves the trips it reaches (feature 003)

- **Date used:** 2026-12-03
- **Text status:** translated from Portuguese; the meaning is kept
- **Tool:** Claude Code (desktop app), Claude Opus 5.5
- **Context:** PR-2026-12-03-19; the explanation of how the copy works

**Prompt:** "When you copy, the other affected stops should also be updated."

**Effect:**
- **Timetables editor:** ⧉ places the copy right after the trip, as before. The following trips that the copy reaches or passes now move by the same minutes, like a shift. With negative minutes, the copy goes before the trip and the earlier trips it reaches move (`copyTrips` in `lib/staff-maintenance.ts`). The hint says so.
- **Tests:** a unit test for the copy and the trips it moves.
- **Checks:** 373 tests, lint, typecheck and build pass. `npm run e2e` was not run.

**Human review and intervention:** @hramos08 asked for it. "Affected stops" was read as the trips the copy reaches; this is open to the student's check.

### PR-2026-12-03-21 — Trips in departure order; a changed stop time moves the later stops (feature 003)

- **Date used:** 2026-12-03
- **Text status:** translated from Portuguese; the meaning is kept
- **Tool:** Claude Code (desktop app), Claude Opus 5.5
- **Context:** PR-2026-12-03-20; the timetable grid, where trip 1 could leave after trip 2

**Prompt:** "Look, the first trip in the timetables shouldn't start later than the second trip, and that is allowed here. And when I change the times of one of the stops, the following stops also have to take that delay or advance."

**Effect:**
- **Order of the trips:** a trip that leaves its first stop before the trip on its left is now an error in its first cell ("Leaves before trip N (HH:MM)"). This blocks the preview, like the other cell errors (`checkGrid`).
  - The order is by the time at each trip's first stop, the order in which `core` lists the trips.
  - All 18 published timetables were checked: none is out of order by that rule. Comparing at a shared stop instead would have flagged short return trips wrongly.
- **Changing a time:** when staff leave a cell whose time changed, every later stop of that trip moves by the same minutes, earlier or later, across midnight too (`retimeFollowing`). The page hint says both rules.
- **Tests:** unit tests for both rules and for the grid.
- **Checks:**
  - 377 tests, lint, typecheck and build pass.
  - `tests/trial-network.test.tsx` "asks the next departures of a trial stop…" failed once, then passed on four reruns; that file is not changed here.
  - `npm run e2e` was not run.

**Human review and intervention:** @hramos08 asked for both rules. Showing an error, instead of reordering the trips by itself, is the agent's choice and is open to the student's check.

### PR-2026-12-03-22 — Back to the original data (feature 003)

- **Date used:** 2026-12-03
- **Text status:** translated from Portuguese; the meaning is kept
- **Tool:** Claude Code (desktop app), Claude Opus 5.5
- **Context:** PR-2026-12-03-21; the local stack after `make up`

**Prompt:** "Could you put it back with the original data?"

**Effect:**
- **Database:** checked read-only and unchanged from the seed:
  - 18 timetable versions, all from 2026-11-28, with 1025 trips;
  - 36 stops;
  - the stop sequences of lines 1 to 3 (31, 32 and 8 stops per direction);
  - no disruptions.
  
  Trial mode never wrote to `core`, so nothing was reset or deleted.
- **Browser:** the changed data lives only in the browser's trial store. The staff network page now shows "Discard trial changes" also when only trial timetables are kept, so staff can always go back to the original data.
- **Checks:** 377 tests, lint, typecheck and build pass. `npm run e2e` was not run.

**Human review and intervention:** @hramos08 discards the trial changes in their own browser; the agent cannot reach it.

### PR-2026-12-03-23 — Trip buttons over their columns (feature 003)

- **Date used:** 2026-12-03
- **Text status:** translated from Portuguese; the meaning is kept
- **Tool:** Claude Code (desktop app), Claude Opus 5.5; the app's browser pane on a local dev server
- **Context:** a screenshot of the timetable grid header, where the copy, shift and remove buttons sat between the columns

**Prompt:** "Could you fix the buttons, since they are not in the right positions?"

**Effect:**
- **Timetable grid:** each trip's header shows its name above its three buttons, centred and inside its own column. Before, the header was at most 7rem wide and the buttons spilled into the next column.
- **Cells:** the times are centred under them, and a cell's error or "Next day" note wraps inside the cell (CSS only, `app/globals.css`).
- **Checks:**
  - in the browser pane, the buttons of trips 1 to 4 fall inside their columns, also with an error in a cell;
  - 377 tests, lint and build pass;
  - `npm run e2e` was not run.

**Human review and intervention:** @hramos08 reported the misplaced buttons.

### PR-2026-12-03-24 — Save to the database instead of the browser (feature 003)

- **Date used:** 2026-12-03
- **Text status:** translated from Portuguese; the meaning is kept
- **Tool:** Claude Code (desktop app), Claude Opus 5.5
- **Context:** PR-2026-12-03-17 to -23; the trial mode of the staff network and timetable pages

**Prompt:** "As a final thing, since it all looks fine to me, take away the thing of keeping it only in my browser and make it save to the database, including everything you did so I could test it."

**Effect:**
- **`core`:** a new stop in the stop-sequence request may carry `minutesFromPrevious`, `minutesToNext` and `alsoIn`. `core` computes its times, moves the later stops of each trip and adds the stop to the other directions chosen, in the same transaction. 4 new integration tests.
- **Web:** trial mode removed from the stop editor, the timetable grid, the map, the departures and the journey planner. Both staff pages end in "Confirm and save". The grid keeps copy, shift, departure order and the moving of later stops.
- **Docs:** contract `network-timetables.md` and `validation.md` updated; staff e2e rewritten so it still writes nothing.
- **Checks:** `./mvnw verify` (483 tests, checkstyle), web lint, typecheck, 351 tests and build pass. `npm run e2e` and the pages by hand were not run.

**Human review and intervention:** @hramos08 asked for the change after trying the trial pages and tests the saving with `make up`.

### PR-2026-12-03-26 — Pull request for feature 003 staff maintenance

- **Date used:** 2026-12-03
- **Text status:** translated from Portuguese; the meaning is kept
- **Tool:** Claude Code (desktop app), Claude Opus 5.5; `gh`
- **Context:** branch `feat/003-staff-maintenance`, the open issues and the feature 003 spec

**Prompt:** "Open a pull request without you as co-author, and write a summary of what was done, which issues will be closed when it is merged and other things that matter; also add all the decisions taken."

**Effect:**
- `main` merged into the branch; the only conflict was this file. The branch's PR-2026-12-03-07 became PR-2026-12-03-25, because `main` had used that number.
- `spec.md` records the decisions of the day as D-6 to D-11.
- Pull request opened from `feat/003-staff-maintenance` to `main`, with the summary, decisions, open questions and checks. It closes #33 (RF-18) and refers to #35 (RF-20) and #58 (RNF-12). No co-author line.
- **Checks:** after the merge, `./mvnw verify` in `core` (483 tests, checkstyle) and web lint, typecheck, 353 tests and build pass. `npm run e2e` and the pages by hand were not run.

**Human review and intervention:** @hramos08 asked for the pull request and reviews it before merging.

### PR-2026-12-03-27 — State of the project for feature 009

- **Date used:** 2026-12-03
- **Text status:** normalized; the prompt was in Portuguese
- **Tool:** Claude Code (desktop app), Claude Opus 5.5; GitHub CLI
- **Context:** `main` at `948efbf`; the prompt lists the documents to read, the known rules and the technical cautions

**Prompt (normalized):** "I will do feature 009 (subscriptions-and-notifications) with Spec Kit. Read the project documents, 004, 005, 008 and issues 31, 32 and 35, and verify the state. Do not invent rules: ask, with options and a recommendation. Work by steps and phases, stopping after each; a failing test before each code; say what was run and what was not; no push, PR, merge or edition on GitHub without being asked then. Start with the state, without writing."

**Effect:** None on the repository. Report of what exists, eight business questions (D1 to D8) with recommendations, and the deadline risk. Nothing built or tested; Docker was not running.

**Human review and intervention:** The student accepted all the recommendations (next entry).

### PR-2026-12-03-28 — Specification of feature 009

- **Date used:** 2026-12-03
- **Text status:** verbatim; the prompt was in Portuguese
- **Tool:** Claude Code (desktop app), Claude Opus 5.5; Spec Kit 1.0.12
- **Context:** the report of the previous entry

**Prompt (verbatim):** "Sim, aceito todas. Quanto ao que falta da 003, podemos fazer aqui. Avance com /speckit-specify"

**Effect:** Branch `009-subscriptions-and-notifications` created locally from `origin/main`; `spec.md` and `checklists/requirements.md` of 009. D1 to D8 are C-01 to C-08. Three questions remain, all about timetable changes and the part of 003. No test run; nothing committed.

**Human review and intervention:** Pending.

### PR-2026-12-03-29 — Answers on the specification of feature 009

- **Date used:** 2026-12-03
- **Text status:** verbatim; the prompt was in Portuguese
- **Tool:** Claude Code (desktop app), Claude Opus 5.5
- **Context:** four questions (Q1 to Q4) on timetable changes, 003 and code before the reviews

**Prompt (verbatim):** "Mudança de planos. afinal o meu colega vai implementar o que falta da 003. Aceito Q1 a Q4, como recomenda avançar?"

**Effect:** `spec.md` and its checklist: no markers left, C-09 to C-12, FR-026 rewritten and FR-027 added, 003 out of this work and US4 conditional on the contract of `ScheduleChanged`. No test run; nothing committed.

**Human review and intervention:** The student changed the earlier decision of building 003 here.

### PR-2026-12-03-30 — Plan of feature 009

- **Date used:** 2026-12-03
- **Text status:** verbatim; the prompt was in Portuguese
- **Tool:** Claude Code (desktop app), Claude Opus 5.5; Spec Kit 1.0.12
- **Context:** answer to the question whether to go on to `/speckit-plan`, announced for US1 to US3 only

**Prompt (verbatim):** "Sim, avança"

**Effect:** `plan.md`, `research.md` (P-01 to P-11), `data-model.md`, `quickstart.md` and `contracts/` of 009; scenario 5 of US3 reworded. Found that many trips serve part of their line (O-07). No code, no test run; nothing committed.

**Human review and intervention:** Pending.

### PR-2026-12-03-31 — Tasks of feature 009

- **Date used:** 2026-12-03
- **Text status:** verbatim; the prompt was in Portuguese
- **Tool:** Claude Code (desktop app), Claude Opus 5.5; Spec Kit 1.0.12
- **Context:** question whether a stop is told only of trips that call there (O-07)

**Prompt (verbatim):** "Sim, e avança tasks"

**Effect:** C-13 and FR-010 changed (with `plan.md`, `research.md` and `data-model.md`); `tasks.md` with 38 tasks, none done. No code, no test run; nothing committed.

**Human review and intervention:** The student chose the recommended answer to O-07, which changes C-03.

### PR-2026-12-03-32 — Analysis of feature 009 and corrections

- **Date used:** 2026-12-03
- **Text status:** verbatim; the prompts were in Portuguese
- **Tool:** Claude Code (desktop app), Claude Opus 5.5; Spec Kit 1.0.12
- **Context:** tasks of 009; `/speckit-analyze` is read-only

**Prompts (verbatim):** "Sim, avança"; "Sim, corrige todos"

**Effect:** 12 findings (2 high, 6 medium, 4 low), all corrected in `spec.md`, `plan.md`, `research.md`, `data-model.md`, `tasks.md` and `contracts/notification-api.yaml`. O-09 is new. No code, no test run; nothing committed.

**Human review and intervention:** The student asked to correct all the findings.

### PR-2026-12-03-33 — Implementation of feature 009, phases 1 and 2

- **Date used:** 2026-12-03
- **Text status:** verbatim; the prompt was in Portuguese
- **Tool:** Claude Code (desktop app), Claude Opus 5.5; Spec Kit 1.0.12
- **Context:** question whether to go on to `/speckit-implement` with phases 1 and 2 only, with Docker running

**Prompt (verbatim):** "Sim, Docker ligado"

**Effect:** T001 and T003 to T007 done: settings and dependencies of `notification`, migration V1, security adapted from `ticketing` and their tests; `validation.md` is new. `./mvnw verify` passed with 76 tests (2 before). T002 stays open. The stack and the gateway were not run; nothing committed.

**Human review and intervention:** Pending.

### PR-2026-12-03-34 — Implementation of feature 009, phase 3 (US1)

- **Date used:** 2026-12-03
- **Text status:** verbatim; the prompt was in Portuguese
- **Tool:** Claude Code (desktop app), Claude Opus 5.5; Spec Kit 1.0.12
- **Context:** question whether to go on to phase 3 (US1, T008 to T018)

**Prompts (verbatim):** "Sim, avança fase 3"; "continue" (while the stack was being built)

**Effect:** T008 to T018 done: subscriptions and preferences in `notification`, `/account/subscriptions` in the web, `NOTIFICATION_API_URL` in both compose files (for review by @rodrigomanao). 215 tests in notification and 397 in web pass; forms used through the gateway on port 80, which showed two defects, corrected. Nothing committed.

**Human review and intervention:** Pending.

### PR-2026-12-03-35 — Implementation of feature 009, phase 4 (US2)

- **Date used:** 2026-12-03
- **Text status:** verbatim; the prompt was in Portuguese
- **Tool:** Claude Code (desktop app), Claude Opus 5.5; Spec Kit 1.0.12
- **Context:** question whether to go on to phase 4 (US2, T019 to T026)

**Prompt (verbatim):** "Sim, avança fase 4"

**Effect:** T019 to T026 done in `notification`: matching, processing in one transaction, queue, retries and dead letters. 491 tests pass; 28 defects put in on purpose showed two weak tests, corrected; the real stack gave the same affected trips as `core`. A connection lost without being closed blocked the consumer for ever: corrected. Nothing committed.

**Human review and intervention:** Pending.

### PR-2026-12-03-36 — Implementation of feature 009, phase 5 (US3)

- **Date used:** 2026-12-03
- **Text status:** verbatim; the prompt was in Portuguese
- **Tool:** Claude Code (desktop app), Claude Opus 5.5; Spec Kit 1.0.12
- **Context:** question whether to go on to phase 5 (US3, T027 to T031)

**Prompt (verbatim):** "Sim, avança fase 5"

**Effect:** T027 to T031 done: inbox operations in `notification`, the page `/account/notifications`, and the unread number in `/account`, streamed after the page. 560 tests in notification and 510 in web pass; defects put in on purpose showed one weak test, corrected. The forms were used through the gateway on port 80 of a throwaway stack. `account.test.tsx` (005) has one more stub. Nothing committed.

**Human review and intervention:** Pending.

### PR-2026-12-03-37 — Order of phases 6 and 7 of feature 009

- **Date used:** 2026-12-03
- **Text status:** verbatim; the prompt was in Portuguese
- **Tool:** Claude Code (desktop app), Claude Opus 5.5
- **Context:** end of phase 5; phase 7 (US4) is blocked

**Prompt (verbatim):** "Não era melhor esperar pela fase 7 e só depois ir para a 6? Ou podemos ir já para a 6?"

**Effect:** answer only, no artifact changed: phase 6 depends only on the stories included, so it can go first.

**Human review and intervention:** Pending.

### PR-2026-12-03-38 — Feature 009, phase 6 (integration and validation)

- **Date used:** 2026-12-03
- **Text status:** verbatim; the prompt was in Portuguese
- **Tool:** Claude Code (desktop app), Claude Opus 5.5; Spec Kit 1.0.12
- **Context:** question whether to go on to phase 6 before phase 7

**Prompt (verbatim):** "Sim, avança fase 6"

**Effect:** T032 to T034 done: README and configuration comment, 561 tests in notification and 510 in web, quickstart scenarios 1 to 11 on a throwaway stack. One defect found and corrected (504 after 30 s instead of 503 without a database). T035 done except gitleaks over the commits, which do not exist; T036 and T037 open. Nothing committed.

**Human review and intervention:** Pending.

### PR-2026-12-03-39 — Whether feature 009 waits for feature 003

- **Date used:** 2026-12-03
- **Text status:** verbatim; the prompt was in Portuguese
- **Tool:** Claude Code (desktop app), Claude Opus 5.5
- **Context:** end of phase 6; phase 7 (US4) is blocked by the contract of `ScheduleChanged`

**Prompt (verbatim):** "Agora espero pela 003 certo? Nao se preocupe com o feature freeze e o tempo, podemos espandir uns dias se necessário"

**Effect:** answer only; no other artifact changed.

**Human review and intervention:** Pending.

### PR-2026-12-03-40 — Local commit of feature 009

- **Date used:** 2026-12-03
- **Text status:** verbatim; the prompt was in Portuguese
- **Tool:** Claude Code (desktop app), Claude Opus 5.5
- **Context:** question of what to do with US1 to US3 while US4 waits for 003

**Prompt (verbatim):** "Commit local agora"

**Effect:** feature 009 (US1 to US3) committed on the branch `009-subscriptions-and-notifications`, not pushed; gitleaks and `check-workflows.sh` run over it (T035).

**Human review and intervention:** Pending.

### PR-2026-12-03-41 — Analysis of PR 100 for feature 009

- **Date used:** 2026-12-03
- **Text status:** verbatim; the prompt was in Portuguese
- **Tool:** Claude Code (desktop app), Claude Opus 5.5
- **Context:** open pull request 100 of @rodrigomanao, head `7b14793`, read only

**Prompt (verbatim):** "Analize o pr que está aberto de rodrigomanao. Isto afeta algo no nosso trabalho?"

**Effect:** answer only, nothing written on GitHub. Found: one text conflict, in this file, and the same identifier (07) used twice; the calls of `notification` to `core` have a timeout but no retry or circuit breaker, which `tech-stack.md` asks for; the pull request leaves the events published before the queue of 009 exists (009 O-03) for the owners of 004 and 009 to decide.

**Human review and intervention:** Pending.

### PR-2026-12-03-42 — Retry and circuit breaker in notification: requested, then questioned

- **Date used:** 2026-12-03
- **Text status:** verbatim; the prompts were in Portuguese
- **Tool:** Claude Code (desktop app), Claude Opus 5.5
- **Context:** answer to PR-2026-12-03-41

**Prompts (verbatim):** "Sim, acrescenta" (interrupted by the student before any change); "Mas isso é necessário? Nos tinhamos tomado uma decisao diferente ou foi apenas esquecimento?"

**Effect:** answer only, no code changed. Correction of PR-2026-12-03-41: `tech-stack.md` asks for retry and circuit breaker only in `ticketing`, not in `notification`. 009 neither decided against them nor considered them; RNF-04 asks for timeouts and controlled retries in general.

**Human review and intervention:** The student stopped the change and asked whether it is needed.

### PR-2026-12-03-43 — Reason recorded in P-03 of feature 009

- **Date used:** 2026-12-03
- **Text status:** verbatim; the prompt was in Portuguese
- **Tool:** Claude Code (desktop app), Claude Opus 5.5
- **Context:** question whether to leave the code as it is and record why in P-03

**Prompt (verbatim):** "Sim, regista na P-03"

**Effect:** `research.md` of 009, P-03: no retry or circuit breaker in the calls of `notification` to `core`, and why. No code changed.

**Human review and intervention:** The student chose not to change the code.

### PR-2026-12-03-44 — What T002 and T036 of feature 009 need

- **Date used:** 2026-12-03
- **Text status:** verbatim; the prompt was in Portuguese
- **Tool:** Claude Code (desktop app), Claude Opus 5.5
- **Context:** T002 and T036 are open and depend on the team

**Prompt (verbatim):** "O que é preciso para o T002? e para a T036?"

**Effect:** answer only, with messages for the student to send; no other artifact changed.

**Human review and intervention:** Pending.

### PR-2026-12-03-45 — No draft pull request for feature 009 yet

- **Date used:** 2026-12-03
- **Text status:** verbatim; the prompt was in Portuguese
- **Tool:** Claude Code (desktop app), Claude Opus 5.5
- **Context:** question whether to push and open a draft pull request for the team to review

**Prompt (verbatim):** "Ainda não"

**Effect:** none; nothing pushed, no pull request.

**Human review and intervention:** The student decided to wait.

### PR-2026-12-03-46 — Local stack for the student to test feature 009

- **Date used:** 2026-12-03
- **Text status:** verbatim; the prompt was in Portuguese
- **Tool:** Claude Code (desktop app), Claude Opus 5.5
- **Context:** feature 009, US1 to US3, committed locally

**Prompt (verbatim):** "Inicie para eu testar localmente e diga-me o que posso testar"

**Effect:** local stack (project `metro-009`) started with the working tree and test accounts, and a list of what to test; no code changed.

**Human review and intervention:** Pending: the student tests.

### PR-2026-12-03-47 — End of the student's local test of feature 009

- **Date used:** 2026-12-03
- **Text status:** verbatim; the prompt was in Portuguese
- **Tool:** Claude Code (desktop app), Claude Opus 5.5
- **Context:** local stack of PR-2026-12-03-46

**Prompt (verbatim):** "Ok, ja testei, pode parar de correr"

**Effect:** stack, images, data and test accounts removed. No result of the test was given, so none is recorded.

**Human review and intervention:** The student tested locally; results not stated.

### PR-2026-12-03-48 — Result of the student's local test of feature 009

- **Date used:** 2026-12-03
- **Text status:** verbatim; the prompt was in Portuguese
- **Tool:** Claude Code (desktop app), Claude Opus 5.5
- **Context:** question whether the local test went well

**Prompt (verbatim):** "Sim, tudo bem"

**Effect:** result recorded in `validation.md` of 009.

**Human review and intervention:** The student tested locally and found no problem.

### PR-2026-12-03-49 — Check of the pull request of feature 009

- **Date used:** 2026-12-03
- **Text status:** verbatim; the prompt was in Portuguese
- **Tool:** Claude Code (desktop app), Claude Opus 5.5
- **Context:** the student says the pull request of 009 was created

**Prompt (verbatim):** "Ok, criei o PR, esta tudo em ordem="

**Effect:** answer only: neither the branch nor an open pull request was found on GitHub; pull request 100 is merged in `main`.

**Human review and intervention:** The student then said it was meant for another conversation ("Esqueça, enganeime na conversa").

### PR-2026-12-03-50 — Whether pull request 101 (003) unblocks US4 of feature 009

- **Date used:** 2026-12-03
- **Text status:** verbatim; the prompt was in Portuguese
- **Tool:** Claude Code (desktop app), Claude Opus 5.5
- **Context:** open pull request 101 of @hramos08, head `39105aa`, read only

**Prompt (verbatim):** "Já abriram o PR da 003, verifique se podemos entao avançar com o que falta"

**Effect:** answer only, nothing written on GitHub. The pull request does not publish `ScheduleChanged` (T023 of 003 waits for U4), so T038 stays blocked; it also changes stop sequences, against what O-04 presumed.

**Human review and intervention:** Pending.

### PR-2026-12-03-51 — Whether the team member of 009 can do the ScheduleChanged part

- **Date used:** 2026-12-03
- **Text status:** verbatim; the prompt was in Portuguese
- **Tool:** Claude Code (desktop app), Claude Opus 5.5
- **Context:** pull request 101 of @hramos08, head `39105aa`, read only; `Team-Plan.md` (U4) and tasks of 003

**Prompt (verbatim):** "Podemos ser nos a fazer a parte do ScheduleChanged?"

**Effect:** answer only: possible, but T023 and the contract belong to @hramos08, so it needs their agreement; nothing implemented.

**Human review and intervention:** Pending.

### PR-2026-12-03-52 — Whether pull request 101 (003) can be approved

- **Date used:** 2026-12-03
- **Text status:** verbatim; the prompt was in Portuguese
- **Tool:** Claude Code (desktop app), Claude Opus 5.5
- **Context:** pull request 101 of @hramos08, head `39105aa`, in a separate clone and a throwaway stack

**Prompt (verbatim):** "O helder deu-me permissão para fazer, verifique primeiro se posso dar aprove no PR dele"

**Effect:** answer only: review of pull request 101; nothing written on GitHub. The student says that @hramos08 allows 009 to do T023 (`ScheduleChanged`). Found: a timetable saved during a stop change loses its trips; a stop change changes the times of the current day, against Q-06 (O-01, not confirmed); a stale second stop save removes the first; deleting a trip with a disruption fails.

**Human review and intervention:** Pending.

### PR-2026-12-03-53 — Start of the missing part of feature 009 (ScheduleChanged)

- **Date used:** 2026-12-03
- **Text status:** verbatim; the prompt was in Portuguese
- **Tool:** Claude Code (desktop app), Claude Opus 5.5
- **Context:** review of PR-2026-12-03-52; pull request 101 approved by the student, not merged yet

**Prompt (verbatim):** "Aprovei, vamos avançar para a nossa parte que falta"

**Effect:** proposal of the `ScheduleChanged` contract in `.ai/sdd/specs/003-network-and-timetables/contracts/schedule-changed.md`. No code: it waits for the merge of pull request 101 and for the decisions asked.

**Human review and intervention:** Pending.

### PR-2026-12-03-54 — Decisions on ScheduleChanged, and plan and tasks of US4 of feature 009

- **Date used:** 2026-12-03
- **Text status:** verbatim; the prompt was in Portuguese
- **Tool:** Claude Code (desktop app), Claude Opus 5.5
- **Context:** the four recommendations of PR-2026-12-03-53; pull request 101 approved and not merged

**Prompt (verbatim):** "Sim, aceito todas"

**Effect:** C-14 to C-17 in the spec; P-11 and P-12, data model, contracts and tasks T039 to T051 of US4; T038 done. The list of replaced trips accepted in the first decision was replaced by first service days, because it fails when a timetable is saved later for an earlier day; left for the student to confirm. No code.

**Human review and intervention:** The student accepted the four recommendations. Confirmation of C-14: pending.

### PR-2026-12-03-55 — US4 of feature 009 in `notification`

- **Date used:** 2026-12-03
- **Text status:** verbatim; the prompt was in Portuguese
- **Tool:** Claude Code (desktop app), Claude Opus 5.5
- **Context:** the question whether to confirm C-14 (first service days) and to go ahead with T044 to T049

**Prompt (verbatim):** "Sim, avança"

**Effect:** C-14 confirmed. T044 to T049 done in `Backend/services/notification`: migration V2, reading of `ScheduleChanged`, end of trip subscriptions, matching, processing, content, own queue, five preferences. `./mvnw clean verify`: 725 tests pass in the third run; the first two failed, as told in `validation.md`. Nothing committed.

**Human review and intervention:** The student confirmed C-14. Review of the code: pending.

### PR-2026-12-04-01 — Web part of US4 of feature 009

- **Date used:** 2026-12-04
- **Text status:** verbatim; the prompt was in Portuguese
- **Tool:** Claude Code (desktop app), Claude Opus 5.5
- **Context:** the question whether to go ahead with T050

**Prompt (verbatim):** "Sim, avança. O PR 101 ja foi merged. Tente ser mais rapido nos testes."

**Effect:** T050 done: timetable changes in the inbox, the trips that end with the way to choose another, the fifth preference, notifications of an unknown type; tests and a browser check through the gateway. Nothing committed.

**Human review and intervention:** Pending.

### PR-2026-12-04-02 — Commit of US4, and the `core` part (T040 to T042)

- **Date used:** 2026-12-04
- **Text status:** verbatim; the prompt was in Portuguese
- **Tool:** Claude Code (desktop app), Claude Opus 5.5
- **Context:** the question whether to commit locally and go ahead with T040 to T042 in `core`

**Prompt (verbatim):** "Sim, commit e core"

**Effect:** Local commits of US4 in this branch; T040 (tests) and T042 (failing tests) in their own branch from `main`, with the lock of T041.

**Human review and intervention:** Pending.

### PR-2026-12-04-03 — Local commits of T040 to T042

- **Date used:** 2026-12-04
- **Text status:** verbatim; the prompt was in Portuguese
- **Tool:** Claude Code (desktop app), Claude Opus 5.5
- **Context:** the question whether to commit the `core` part and the documents locally; a first answer, "Sim, faz os
  commits", was interrupted by this one

**Prompt (verbatim):** "Faz os commits, mas deixe apenas eu como autor"

**Effect:** Local commits of T040 and T041 in `003-schedule-changed`, and of the documents in this branch, with the student
as the only author. The tests of T042 stay uncommitted until T043.

**Human review and intervention:** Pending.

### PR-2026-12-04-04 — Agreement with the contract, T043 and the branch

- **Date used:** 2026-12-04
- **Text status:** verbatim; the prompt was in Portuguese
- **Tool:** Claude Code (desktop app), Claude Opus 5.5
- **Context:** T043 waited for @hramos08 and @MikeCelos to agree with the contract

**Prompt (verbatim):** "Eles concordaram, avance. Outra coisa, vc fez commits no ramo 003? Pensava que ia fazer tudo no 009"

**Effect:** T043 in `core`, not committed; T023 of 003 marked as done in that branch. T039 stays open. The choice of branch
was put to the student.

**Human review and intervention:** Pending.

### PR-2026-12-04-05 — Everything in the branch of feature 009

- **Date used:** 2026-12-04
- **Text status:** verbatim; the prompt was in Portuguese
- **Tool:** Claude Code (desktop app), Claude Opus 5.5
- **Context:** the question whether to bring the `core` part to the branch of 009, with the local commits needed

**Prompt (verbatim):** "Sim, tudo no 009"

**Effect:** T043 committed; `main` and `003-schedule-changed` merged into the branch of 009, locally. Entries of 2026-12-03 of this
branch renumbered from 07–35 to 27–55, because `main` had used those numbers.

**Human review and intervention:** Pending.

### PR-2026-12-04-06 — T051, the answers of T039 and the co-author line

- **Date used:** 2026-12-04
- **Text status:** verbatim; the prompt was in Portuguese
- **Tool:** Claude Code (desktop app), Claude Opus 5.5
- **Context:** the question whether to go ahead with T051; T039 open; nine local commits with a co-author line

**Prompt (verbatim):** "Avança com o 051. Para a 039 responderam no whatsapp e manteram o contrato atual (nao) Se for simples, pode tirar a linha de co-authored, se nao, ignore."

**Effect:** T051 run and T039 recorded. The co-author line was removed from the local commits (only messages changed).

**Human review and intervention:** Pending.

### PR-2026-12-04-07 — Commit of T051 and local stack for the student's test

- **Date used:** 2026-12-04
- **Text status:** verbatim; the prompt was in Portuguese
- **Tool:** Claude Code (desktop app), Claude Opus 5.5
- **Context:** the question whether to commit the documents of T051

**Prompt (verbatim):** "Sim, faz o commit e inicie localmente para eu testar. Diga-me o que devo testar"

**Effect:** Local commit of the documents; a throwaway stack started from this branch, with a list of what to test.

**Human review and intervention:** Pending the student's test.

### PR-2026-12-04-08 — End of the local test, and whether the pull request can be opened

- **Date used:** 2026-12-04
- **Text status:** verbatim; the prompts were in Portuguese
- **Tool:** Claude Code (desktop app), Claude Opus 5.5
- **Context:** local stack of PR-2026-12-04-07

**Prompts (verbatim):** "Dê-me as cardencias da staff"; "Ok, desligue a stack. Estamos prontos para abrir o PR?"

**Effect:** a command to read the local staff account was given, not its values; stack removed; state of the branch checked. The
student did not say what was tested or the result.

**Human review and intervention:** Pending.

### PR-2026-12-04-09 — Pull request of feature 009, to be edited by the student

- **Date used:** 2026-12-04
- **Text status:** verbatim; the prompt was in Portuguese
- **Tool:** Claude Code (desktop app), Claude Opus 5.5
- **Context:** the question whether to commit, push and open the pull request

**Prompt (verbatim):** "Crie so o PR, deixe ser eu a editar antes de publicar"

**Effect:** branch pushed; the form of the pull request filled in, for the student to edit and publish.

**Human review and intervention:** the student edits and publishes it.

### PR-2026-12-04-27 — Specification and plan of feature 007 ticket validation

- **Date used:** 2026-12-04
- **Text status:** translated from Portuguese; the meaning is kept
- **Tool:** Claude Code (desktop app), Claude Opus 5.5; Spec Kit skills `speckit-specify` and `speckit-plan`
- **Context:** `Structure.md` (RF-10 to RF-12, RNF-05, Q-01, Q-02, Q-05, TD-04 to TD-06), `Team-Plan.md`, constitution, steering files, the 006 and 008 specs, plans and contracts (008's `TicketValidated` and envelope proposals), the `ticketing` code of 006 and 008, and 003's timetable contract

**Prompt:** "Change of plans, I have to do feature 007, so could you make the plan for this feature using the spec skills, also creating a branch for this feature, and whenever you commit do not add yourself as co-author."

**Effect:**
- Branch `007-ticket-validation` created from `origin/main`.
- `spec.md` and `checklists/requirements.md` written with `speckit-specify`. The agent asked two questions and @hramos08 chose the recommended option in both: C-01 (only a signed-in passenger validates their own tickets) and C-02 (the trip and stop are checked against `core`; if `core` is down, the attempt is refused and the ticket is unchanged). Assumptions A-01 to A-08 are the agent's.
- `plan.md`, `research.md` (V-01 to V-12), `data-model.md`, `contracts/validation-api.yaml`, `contracts/ticket-validated.md` (adopts 008's proposal unchanged) and `quickstart.md` written with `speckit-plan`. Open points O-01 to O-05, including the ownership change recorded in Team-Plan.md and the move of 008's `CoreTripCatalogue`.
- Specs `README.md` gains a row for 007 (the local, git-ignored `.specify/feature.json` points to 007).
- **Checks:** documentation only; no build or test was run.

**Human review and intervention:** @hramos08 answered C-01 and C-02 and reviews the spec and plan before the team review. No co-author line in the commit.

### PR-2026-12-04-28 — Does validation change occupancy? (feature 007)

- **Date used:** 2026-12-04
- **Text status:** translated from Portuguese; the meaning is kept
- **Tool:** Claude Code (desktop app), Claude Opus 5.5
- **Context:** the 007 spec and plan of PR-2026-12-04-27; 008's contracts and `TicketValidatedListener`

**Prompt:** "In the plan, did you say that whenever a ticket is used the occupancy must change, or did you not remember that detail?"

**Effect:** answer only, no file changed. The agent pointed to US2, FR-010, SC-004, the `TicketValidated` contract and quickstart scenarios 6 and 7: every accepted validation is announced and 008 counts one boarding per `validationId`; refused attempts do not count.

**Human review and intervention:** @hramos08 asked the question while reviewing the plan.

### PR-2026-12-04-29 — When is occupancy released? (feature 007)

- **Date used:** 2026-12-04
- **Text status:** translated from Portuguese; the meaning is kept
- **Tool:** Claude Code (desktop app), Claude Opus 5.5
- **Context:** TD-04 in `Structure.md` §4.1 and the 008 spec

**Prompt:** "If you thought about occupancy, when does it release the occupancy?"

**Effect:** answer only, no file changed. The agent explained that, by TD-04, occupancy counts boardings only and is never released within a trip (no alighting data, a recorded limitation); each trip of each service day starts at 0. Changing this would need a team decision on TD-04, RF-13 and 008, not a change in 007.

**Human review and intervention:** @hramos08 asked the question; no change was requested.

### PR-2026-12-04-30 — Code of feature 007 ticket validation

- **Date used:** 2026-12-04
- **Text status:** translated from Portuguese; the meaning is kept
- **Tool:** Claude Code (desktop app), Claude Opus 5.5; Spec Kit skill `speckit-tasks`; built-in browser
- **Context:** the 007 spec, plan, research, data model and contracts; the `ticketing` code of 006 and 008; the web pages of 006 and 008

**Prompt:** "Based on the plan you just made, write the code so that feature 007 works."

**Effect:**
- `tasks.md` generated (T001–T022). Changes to the plan recorded in research.md: `CoreTripCatalogue` extended in place, not moved (V-05); validator page at `/account/validate` (V-11); no metric counter (V-12).
- **`ticketing`:** migration `V3__validations.sql`; package `metro.ticketing.validation` (`ValidationService`, `ServiceDayResolver`, `ValidationRepository`, two controllers); `TripCatalogue.trip(...)` with stop times; `TicketRepository` lock, mark used, start pass; error codes `TICKET_NOT_FOUND`, `VALIDATION_REQUEST_REUSED`; `TicketValidated` written to the outbox. 33 new tests. Test PostgreSQL now allows 300 connections (the suite hit the limit of 100).
- **Web:** `lib/validations-api.ts`; validator page `/account/validate` with a "Validate" link on "My tickets"; staff page `/staff/validations`, linked from the staff area; 18 new tests.
- **Docs:** `validation.md`, specs README, plan, quickstart and contract updated.
- **Checks:** `./mvnw -o verify` in `ticketing` (195 tests, checkstyle) and web lint, typecheck, 371 tests and build pass. On `make up`, the agent ran the API scenarios through the gateway and the passenger and staff pages in the browser with a test passenger it registered; a wrong trip order on the validator page was found and fixed. Broker-down, `core`-down and the development deployment were not run by hand.

**Human review and intervention:** @hramos08 asked for the code and reviews it before the pull request. No co-author line in the commit.

### PR-2026-12-04-31 — Use a ticket from the timetables trip card (007)

- **Date used:** 2026-12-04
- **Text status:** translated from Portuguese; the meaning is kept
- **Tool:** Claude Code (desktop app), Claude Opus 5.5; built-in browser
- **Context:** a screenshot of the open trip cards of `/timetables`; the 007 validator page and its server actions

**Prompt:** "In this area you could offer the option to use one of the tickets."

**Effect:**
- **Web:** each leg of an open trip card of today (not yet ended) gets "Use a ticket at <boarding stop>": the passenger's active tickets and a Validate button, sending the same validation as `/account/validate`. The attempt handling (stored attempt, "Send it again", new identifier after a decision) moved into the shared hook `app/account/validate/useValidation.ts`; the decision text moved to `Outcome.tsx`. A single ticket accepted here is no longer offered. Visitors get a sign-in link; staff see nothing. On a trip with a change the card repeats Q-01 (a single ticket is for one trip). 8 new tests.
- **Docs:** research V-11, tasks T023, validation.md.
- **Checks:** web lint, typecheck, 379 tests and build pass. On `make up`, the agent validated the test passenger's pass from the trip card (accepted, then "already validated on this trip").

**Human review and intervention:** @hramos08 asked for the change and reviews it before the pull request. No co-author line in the commit.

### PR-2026-12-04-32 — Quick use of a ticket from the map's stop card (007)

- **Date used:** 2026-12-04
- **Text status:** translated from Portuguese; the meaning is kept
- **Tool:** Claude Code (desktop app), Claude Opus 5.5; built-in browser
- **Context:** a screenshot of the home network map with the Arnado stop card (next departures 04:57, 05:08, 05:10)

**Prompt:** "Below 'See all timetables' we could have a button saying favourite stops: and the same card appears as it is, with an option like quick use, which would use the ticket on the nearest trip. For example, here the person would click quick use and automatically use it on the 4:57 bus. Could you do the quick use part?"

**Effect:**
- **Web:** the map's stop card gets "Quick use · <time> to <destination>": it validates the passenger's ticket on the first listed departure that is not cancelled and stops there, at that stop (`app/QuickUse.tsx`; `StationDepartures` prop `quickUse`). With several active tickets a list picks the ticket (first by default). Server action `loadViewer` now gives the passenger's tickets to both `/timetables` and the map. Visitors get a sign-in link; staff see nothing. 6 new tests. Favourite stops were not built (only quick use was asked for).
- **Docs:** research V-11, tasks T024, validation.md.
- **Checks:** web lint, typecheck, 385 tests and build pass. On `make up`, the agent used quick use at Arnado with the test passenger's pass (accepted on the 04:57 trip, then "already validated on this trip").

**Human review and intervention:** @hramos08 asked for the change and reviews it before the pull request. No co-author line in the commit.

### PR-2026-12-04-33 — Fix the quick use button widening the stop card (007)

- **Date used:** 2026-12-04
- **Text status:** translated from Portuguese; the meaning is kept
- **Tool:** Claude Code (desktop app), Claude Opus 5.5; built-in browser
- **Context:** a screenshot of the Coimbra-B stop card with the departure times cut off on the right

**Prompt:** "Fix this."

**Effect:** the quick use button kept its long label on one line (`.btn` does not wrap) and widened the card. Button now "Quick use · <time>" (full text in its accessible name), destination and ticket on the hint line, wrapping allowed (`app/QuickUse.tsx`, `globals.css`); test names updated. Checks in validation.md.

**Human review and intervention:** @hramos08 reported the problem and reviews the fix. No co-author line in the commit.

### PR-2026-12-05-01 — Specify and plan feature 011 history

- **Date used:** 2026-12-04 to 2026-12-05
- **Text status:** translated from Portuguese; the meaning is kept
- **Tool:** Claude Code (desktop app), Claude Opus 5.5; Spec Kit skills `speckit-specify` and `speckit-plan`
- **Context:** `AGENTS.md`, `.ai/steering/`, `Structure.md` (TD-06, §4.1), `Team-Plan.md`, the specs and data models of 003, 004, 006, 007 and 009, and the existing controllers and pages of `core`, `ticketing`, `notification` and `web`

**Prompt:** "Could you start planning feature 011, using the speckit skills I provided? When you commit, do not add yourself as co-author."

**Effect:**
- `spec.md` (US1 to US4, FR-001 to FR-016, SC-001 to SC-006, A-01 to A-07) and `checklists/requirements.md`. Two questions asked to the student and answered on 2026-12-05: C-01, passengers see accepted and refused validation attempts; C-02, staff see subscriptions and notifications as counts per change and per target, without identifying passengers.
- `plan.md`, `research.md` (H-01 to H-10), `data-model.md`, `contracts/history-api.yaml`, `quickstart.md`: read in place in each owning service, no new table, migration or event; additive changes to operations of 004, 007 and 009; two web pages; a no-deletion test per service.
- **Checks:** the contract parses as YAML. No code written, nothing built or tested.

**Human review and intervention:** @hramos08 asked for the planning, answered C-01 and C-02, and reviews the artifacts before tasks. No co-author line in the commit.

### PR-2026-12-05-02 — Build feature 011 history

- **Date used:** 2026-12-05
- **Text status:** translated from Portuguese; the meaning is kept
- **Tool:** Claude Code (desktop app), Claude Opus 5.5; built-in browser
- **Context:** the 011 spec, plan, research, data model, contract, quickstart and tasks; the existing code of `ticketing` (006, 007), `core` (003, 004), `notification` (009) and `web`

**Prompt:** "The plans look good to me. Now, based on the plan you just made, could you generate the code to make it happen?"

**Effect:**
- **ticketing:** `GET /api/v1/staff/history/validations` (period of at most 31 days, filters, totals, pages of 50 with a cursor); `GET /api/v1/history/tickets` and `/api/v1/history/validations` (the caller's own, accepted and refused); the staff ticket answer gains `name`, `pricePaidCents` and `stateChanges` (additive, 007). `EXPIRED` is derived at the expiry time (`derived: true`).
- **core:** optional `from`/`to` on `GET /api/v1/disruptions` (additive, 004); staff timetable versions, list and one version; new error codes `INVALID_PARAMETER` and `TIMETABLE_VERSION_NOT_FOUND`.
- **notification:** `GET /api/v1/staff/history/changes` and `/subscriptions` (counts only, C-02); `readAt` on a read notification (additive, 009); new code `INVALID_PARAMETER`.
- **web:** `/account/history` and `/staff/history` with tabs, a part that fails shown as unavailable; links from the account page and the staff home.
- `NoDeletionTest` in each service. It found that 003's stop-order change deletes stop times and trips (R-02); 003 was not changed.
- **Docs:** tasks.md, validation.md, contract and research H-11 updated to what was built.
- **Checks:** see validation.md. The services' `verify`, web lint, typecheck, tests and build ran. The quickstart was run through the API on `make up`, partly. The signed-in pages were not checked in the browser.

**Human review and intervention:** @hramos08 approved the plan and asked for the code. The changes to 004, 007 and 009 operations need their owners' review. No co-author line in the commit.

### PR-2026-12-07-01 — Security review: secrets, input validation, access and rate limiting

- **Date used:** 2026-12-07
- **Text status:** normalized and translated from Portuguese; the meaning is kept
- **Tool:** Claude Code (desktop app), Claude Opus 5.5
- **Context:** `AGENTS.md`, `tech-stack.md`, `Structure.md` (RNF-09, RNF-11), the security configuration, controllers, request records and repositories of `core`, `ticketing` and `notification`, the web's `lib/session.ts`, `proxy.ts` and route handlers, `infra/dev/compose.yaml`, `nginx.conf`, `.gitignore`, `.gitleaks.toml` and the git history

**Prompt (generic security checklist pasted by the student):** "1. Keep API keys out of the frontend: search the client code and `NEXT_PUBLIC`/`VITE`/`EXPO_PUBLIC` variables for secret keys, move them to the server, check that env files are git-ignored, and warn me if a key was ever exposed. 2. Validate and sanitize every input on the server (type, maximum size, format); always use parameterized queries; escape content before showing it; enable Row Level Security if Supabase/Firebase is used. 3. Make sure every backend route checks the session on the server. 4. Add rate limiting to every route, stricter on AI, login, registration and email routes, with a 429 answer. Ask me before any change that needs a decision of mine." Follow-up after the review: "Yes, go ahead" (to: rate limiting only in Nginx, 5 per minute on sign-in and registration and 60 per minute on the rest, core's port bound to the host's loopback), then "You can commit, but without adding yourself as co-author."

**Effect:**
- **Review (no change needed):** no secret in client code, in tracked files or in the git history (nothing to revoke); every SQL statement is parameterized; no raw HTML rendering in the web; every service refuses requests without a valid token and checks the profile per operation; passengers' data is read by the token's `sub`. Not applicable: Supabase/Firebase (no RLS), AI and email features.
- **Gateway (`infra/dev/gateway/nginx.conf`):** per-IP rate limits: `POST /api/session` and `POST /register` 5 per minute (burst 5), every other request 60 per minute (burst 60), `/_next/static/` not counted; above the limit a JSON 429 with `Retry-After: 60`.
- **`infra/dev/compose.yaml`:** core published only on `127.0.0.1:8080`, so browsers cannot bypass the gateway's limits and body size; the deployment health check and `make` still use `localhost:8080`.
- **`.gitignore`:** `.env` and `.env.*` ignored (except `.env.example`).
- **Input sizes, set to the database column sizes:** `ticketType` at most 20 characters (ticketing purchase); line, trip and stop ids at most 255 in disruptions, timetables and stop times (core). Before, a longer value reached the database. Tests added for each.
- **Checks:** `nginx -t` passes. In a throwaway Nginx, 5 sign-in POSTs passed and the 6th got the JSON 429; about 60 other requests passed and the next got 429; `/_next/static/` and `/gateway/health` were not limited. `ticketing` `./mvnw verify`: 210 tests pass. `core` `./mvnw verify`: Checkstyle passes; the full run ended with 40 errors in 9 classes, all "too many clients already" from the test PostgreSQL (no assertion failed); those 9 classes, which include the new tests, pass when run alone (200 tests). Not run: `notification` (unchanged), the web checks (unchanged), `make verify`, the gateway in the full stack.

**Open point for the team:** the RNF-09 load test (10 concurrent users) must not run from one IP through the gateway, or it will meet the 60-per-minute limit; it can target the services directly or the limit can be raised for it.

**Human review and intervention:** @hramos08 pasted the checklist, chose the rate-limiting option and the limits, and reviews the change before the pull request. No co-author line in the commit.

### PR-2026-12-04-10 — Staff network and timetable pages redesign (feature 003)

- **Date used:** 2026-12-04
- **Text status:** translated from Portuguese; the meaning is kept
- **Tool:** Claude Code (CLI), Claude Opus 5.5; Playwright for screenshots
- **Context:** screenshot of `/staff/timetables`; `TimetableForm.tsx`, `StopSequenceForm.tsx`, their tests, and the occupancy and disruption pages as the visual reference

**Prompt:** "My colleague built the staff part of 003 but the UI is very bad; use the GSAP skills and make it intuitive and beautiful like you did for the others."

**Effect:**
- Both pages use the occupancy board layout: a sticky card on the left with the line and direction as coloured rows that bloom (new shared `app/ui/ChoiceList.tsx`), the service day as a segmented control, the day it applies from in the site calendar (`DatePicker` gained `min`), and the long help folded into "How the grid works" / "How changes work".
- Timetables: a heading with the line colour and live facts (trips, first and last departure, cells to fix, edited); a tools card (time field, add buttons, a minutes stepper); the grid with a sticky stop column and header, SVG icon buttons instead of ⧉ ⇥ ✕, next-day and error states; a preview card with added, removed and changed groups; a sticky action bar.
- Network: the stops drawn as a route in the line colour; the add-a-stop card; the review card; the same action bar.
- Motion (GSAP, none with reduced motion): rows settle in when a timetable or direction loads, a new or copied trip column and an added stop light up, a removed stop fades out, the preview and review cards slide in.
- Behaviour, server actions and `lib/staff-maintenance` are unchanged.
- **Tests changed because the controls changed** (not to make code pass): the direction is picked as a radio row; "Applies from" is checked through the hidden field and the calendar's disabled days; the minutes field label is now "Minutes for copy and shift".
- **Checks:** web lint, typecheck and the 353 tests pass; both pages checked in the browser at 1440 and 390 px on `make up`. `npm run build` passes too. `npm run e2e` and saving through the pages were not run.

**Human review and intervention:** @rodrigomanao asked for the redesign and reviews it before committing.

### PR-2026-12-04-11 — Discard changes and drag to move a trip (feature 003)

- **Date used:** 2026-12-04
- **Text status:** translated from Portuguese; the meaning is kept
- **Tool:** Claude Code (CLI), Claude Opus 5.5; Playwright to drag a trip in the browser
- **Context:** the redesigned `/staff/timetables` from PR-2026-12-04-10 and a screenshot of it

**Prompt:** "I need to be able to forget the changes before saving. Those 3 buttons are not very intuitive; there should only be two, copy and delete, and moving trips should be done by dragging with the mouse."

**Effect:**
- Timetables: each trip keeps only copy and remove. A trip is moved by dragging its header sideways (one minute for every 6 px): the column follows the pointer, a chip shows the new departure, and releasing shifts the trip and the trips it reaches, as the old shift button did (`shiftTrips`, unchanged). The header is focusable, and the arrow keys move it by one minute (five with Shift). The minutes field now serves only the copy ("Minutes for the copy").
- "Discard changes" in the action bar and in the preview of both pages goes back to what is in effect (timetables) or saved (stops).
- The number field no longer shows the browser's spin arrows.
- **Tests changed because the requirement changed:** the shift button test now moves the trip with the keyboard; new tests for dragging and for discarding on both pages.
- **Checks:** web lint, typecheck, 356 tests and build pass; dragging and discarding checked in the browser on `make up`. `npm run e2e` was not run.

**Human review and intervention:** @rodrigomanao asked for the change after trying the page and reviews it before committing.

### PR-2026-12-04-12 — Short timetable preview with details on request (feature 003)

- **Date used:** 2026-12-04
- **Text status:** translated from Portuguese; the meaning is kept
- **Tool:** Claude Code (CLI), Claude Opus 5.5; Playwright for screenshots
- **Context:** a screenshot of the preview's "Changed (62)" list, each item a long line of every stop's times

**Prompt:** "This isn't good either. Say that something changed, like trip 1 and trip 2, and have a button to see the details; that is where it shows this."

**Effect:**
- New `app/staff/timetables/TimetableChanges.tsx`: the preview shows the counts (Added, Changed, Removed), then one row per trip: its number (and the number it had, when it moved), when it left and leaves now, and "+60 min" when every stop moved the same, or how many stops changed. "Details" opens that trip's stops with the times before and after. The first 8 rows show until "Show all".
- `compareTimetables` in `lib/staff-maintenance` is unchanged; the preview no longer uses it.
- The preview's entrance animation runs only when it opens, not again on every change inside it.
- **Tests changed because the requirement changed:** the preview test reads the rows and opens the details; a new test checks the minutes moved and "Show all".
- **Checks:** web lint, typecheck, 357 tests and build pass; the preview checked in the browser at 1440 and 390 px on `make up`. `npm run e2e` was not run (its check for "Added (1)" still matches the counts).

**Human review and intervention:** @rodrigomanao asked for it after trying the preview and reviews it before committing.

### PR-2026-12-04-13 — Saved card after a timetable or stop change (feature 003)

- **Date used:** 2026-12-04
- **Text status:** translated from Portuguese; the meaning is kept
- **Tool:** Claude Code (CLI), Claude Opus 5.5; Playwright to save a change on the local stack
- **Context:** a screenshot of the timetable preview; after "Confirm and save" nothing seemed to happen

**Prompt:** "I pressed confirm and nothing appeared. I want an animation like the one for buying tickets, and then everything shows up already updated."

**Effect:**
- Cause: the "saved" message was shown at the top of the column, out of view, and the preview stayed open.
- New shared `app/ui/SavedCard.tsx`: where the preview was, a card slides in, takes the focus, and draws the same tick as a confirmed ticket purchase, with "Keep editing" to close it. Used on both pages; a refusal now shows inside the preview, next to its buttons.
- Timetables: after a save the grid shows the version just saved and settles in again after the tick; the heading says "Saved · from <day>", and the next preview compares with that version. `core` returns no ids for the new trips, so they get ids of this page only (saving reads the times alone).
- Open question for the 003 owner: when the page is opened again, it shows the timetable in effect today (FR-003), not a version saved for a later day.
- **Tests:** a new test saves through the page and checks the card and the grid.
- **Checks:** web lint, typecheck, 358 tests and build pass; a change saved through the page on `make up` showed the card and the saved grid. `npm run e2e` was not run.

**Human review and intervention:** @rodrigomanao asked for it after trying the save and reviews it before committing.

### PR-2026-12-04-14 — Add-a-stop card and the Network/Timetables switch (feature 003)

- **Date used:** 2026-12-04
- **Text status:** translated from Portuguese; the meaning is kept
- **Tool:** Claude Code (CLI), Claude Opus 5.5; Playwright for screenshots
- **Context:** a screenshot of the "Add a stop" card on `/staff/network`

**Prompt:** "This add stop is all bad too. I also want a different button, in a different place, to switch between network and timetables."

**Effect:**
- "Add a stop" is a card with three numbered steps: new or existing stop (segmented), where to add it, and the travel time drawn as a small route (stop before, minutes, the new stop, minutes, stop after) with − and + steppers. The "also add it" lines are chips. Long hints were shortened.
- On the route, + between two stops (on hover, always on touch screens) picks the place, and the stop being added shows there, dashed in amber, until it is added.
- New `app/staff/MaintenanceSwitch.tsx`: a Network / Timetables pill at the top of the choice card of both pages; the dark pill slides to the other page before it opens (GSAP; at once with reduced motion). The back line keeps only "Staff area".
- Follow-up the same day ("this is half broken", with a screenshot): the site's running-text link hairline showed under the switch's links; the switch now removes it and has a softer shadow.
- Behaviour, labels used by the e2e test and the server actions are unchanged.
- **Tests changed because the controls changed:** an existing stop is picked after "Existing stop". New tests for + on the route with the stop being added, the minute steppers and the switch.
- **Checks:** web lint, typecheck, 360 tests and build pass; both widths checked in the browser on `make up`, and the switch opens the other page. `npm run e2e` was not run.

**Human review and intervention:** @rodrigomanao asked for it after trying the page and reviews it before committing.

### PR-2026-12-04-15 — A day that already starts a version (feature 003)

- **Date used:** 2026-12-04
- **Text status:** translated from Portuguese; the meaning is kept
- **Tool:** Claude Code (CLI), Claude Opus 5.5; Playwright on the local stack
- **Context:** a screenshot of the preview with "A timetable version already starts on this date."

**Prompt:** "And I keep getting this error."

**Effect:**
- Cause: `core` refuses a second version starting on the same day (`TIMETABLE_VERSION_EXISTS`, 409, in the 003 contract). An earlier save on 2026-12-05 had worked but was not visible then (see PR-2026-12-04-13). The rule is unchanged.
- `saveTimetable` now returns the day that is taken with that refusal. The preview says which day already starts a version (and when it is the one just saved), and offers "Apply from <next day>", which changes the day and keeps the preview open. The preview shows the day as "Sat, 5 Dec 2026".
- Open question for the 003 owner, now visible: the editor always opens the timetable in effect today (FR-003), so a version for a later day starts again from today's trips, not from a version already saved for a later day.
- **Tests:** a new test for the refusal and the offered day; the preview test reads the new date format.
- **Checks:** web lint, typecheck, 361 tests and build pass; on `make up` the weekday timetable gave the refusal for Sat 5 Dec, and saving with "Apply from Sun, 6 Dec 2026" worked. `npm run e2e` was not run.

**Human review and intervention:** @rodrigomanao reported the error and reviews the change before committing.

### PR-2026-12-04-16 — A disabled button that looked like loading (feature 003 and site-wide)

- **Date used:** 2026-12-04
- **Text status:** translated from Portuguese; the meaning is kept
- **Tool:** Claude Code (CLI), Claude Opus 5.5; Playwright on the local stack
- **Context:** a screenshot of "Add to the list" on `/staff/network`, with a name typed and no minutes

**Prompt:** "And this button is always loading."

**Effect:**
- Cause: the button was disabled because the minutes from the stop before were missing, but `.btn:disabled` used the busy (progress) cursor across the site, and a disabled primary button was a faded amber.
- Site-wide: a disabled button shows the not-allowed cursor; the busy cursor stays only on a button that is waiting (`aria-busy`).
- Maintenance pages: a disabled primary button is grey. Next to "Add to the list" the page says what is missing (the name, or the minutes from or to a named stop), linked to the button as its description.
- **Tests:** a new test for the message and when the button turns on.
- **Checks:** web lint, typecheck, 362 tests and build pass; on `make up` the button showed "Give the minutes from Serpins" and the not-allowed cursor. `npm run e2e` was not run.

**Human review and intervention:** @rodrigomanao reported it and reviews the change before committing.

### PR-2026-12-04-17 — Feature 010 web foundation: specification and common states

- **Date used:** 2026-12-04
- **Text status:** translated from Portuguese; the meaning is kept
- **Tool:** Claude Code (CLI), Claude Opus 5.5; Playwright for screenshots
- **Context:** `Documentation/Team-Plan.md` (010), `Documentation/Structure.md` (RNF-18, Q-05), the 005 plan (O-02), the 008 spec as the format, and the web code

**Prompt:** "On this same branch, let's do 010 now."

**Effect:**
- Questions asked first, answered by @rodrigomanao: record the hand-written clients as a decision instead of generating clients from OpenAPI; build the not-found and error pages now; record that 010 owns `proxy.ts` and the session code without moving files. Running Playwright in CI was not chosen and stays open (O-01).
- New `.ai/sdd/specs/010-web-foundation/` with `spec.md` (4 user stories, FR-001 to FR-012, SC-001 to SC-004, decisions D-1 to D-3, open O-01 and O-02), `plan.md`, `tasks.md` (T001 to T009 record what was built with other features; T010 to T015 done; T016 to T018 open) and `validation.md`.
- New `app/not-found.tsx`, `app/error.tsx`, `app/loading.tsx` and `app/ui/LostLine.tsx` (a line that runs out, drawn in CSS, with a reduced-motion path); `tests/common-states.test.tsx`. The error page shows the error reference and never its message.
- `proxy.ts` comment: owned by 010 (D-2). `Team-Plan.md`: 010 Spec, Plan and Built ticked, Dev not. Specs `README.md`: row for 010.
- While writing, one statement was corrected against the code: a body of the wrong shape is reported as an error, not as "unavailable".
- **Checks:** web lint, typecheck, 365 tests and build pass; on `make up` an unknown address answers 404 with the new page at 1440 and 390 px. Not run: the error page on the stack, SC-001 and SC-003 route by route, `npm run e2e`.

**Human review and intervention:** @rodrigomanao chose the scope and reviews the documents and code before committing.

### PR-2026-12-04-18 — Close feature 010: smoke test after each deployment to development

- **Date used:** 2026-12-04
- **Text status:** translated from Portuguese; the meaning is kept
- **Tool:** Claude Code (CLI), Claude Opus 5.5; Playwright in Docker (`mcr.microsoft.com/playwright:v1.65.2-noble`)
- **Context:** the 010 spec and its open items, `.github/workflows/deploy.yml`, `.github/scripts/check-workflows.sh`, `Documentation/Pipeline.md` §11, the gateway configuration

**Prompt:** "OK, calm down, let's finish 010; we'll do that [the Playwright test] on dev then."

**Effect:**
- New `Frontend/apps/web/e2e/smoke.spec.ts`: four read-only checks through the gateway (home page with `core`'s lines, tickets page without "temporarily unavailable", 404 page, `/staff` to sign-in). `playwright.config.ts`: `E2E_CHANNEL=""` uses Playwright's own Chromium; the default stays the installed Chrome.
- `deploy.yml`: step "Smoke test the deployed site (Playwright)" after `deploy.sh`, in Playwright's official image with `--network host` against `http://localhost`, as the runner's user; a failure marks the commit failed on development, so it cannot be promoted. Job time limit 20 → 30 minutes for the first image pull. `Pipeline.md` §11 documents it.
- 010: O-01 answered by D-4 (FR-013, SC-005); O-02 found already fixed by @hramos08 (`98f4292`, 2026-12-02) and checked; T017 and T018 done; T016 and T019 (first run on the development VM) open. Team-Plan and specs README updated.
- **Checks:** smoke test in the same image against `make up` through the gateway: 4 passed; with `ticketing` stopped, the tickets test failed and the other 3 passed. Server action of `/staff/timetables` 200 through the gateway and on port 3000. `check-workflows.sh` passes; web lint, typecheck, 365 tests and build pass. Not run: the new step on the development VM (it runs after the merge to `main`).

**Human review and intervention:** @rodrigomanao chose to run the Playwright test on development after each deployment and reviews the workflow change before committing.

### PR-2026-12-04-19 — Earlier and Later in the journey planner take the same step

- **Date used:** 2026-12-04
- **Text status:** translated from Portuguese; the meaning is kept
- **Tool:** Claude Code (CLI), Claude Opus 5.5; Playwright on the local stack
- **Context:** `app/timetables/JourneyPlanner.tsx`, `app/api/journeys/route.ts`, `lib/journeys.ts`; later a screenshot of "The result is not known" on `/account/subscriptions`

**Prompt:** "Fix the Earlier and Later buttons. Sometimes Earlier does not work because the buses are more than an hour apart. I want going back to be the same as going forward." Then: "And why does this not work?" (the screenshot).

**Effect:**
- Cause: "Later" asked for the trips from a minute after the last one shown (a whole page on); "Earlier" asked from 60 minutes before the first one, so with trips more than an hour apart it showed the same page again.
- New `planJourneysBefore` in `lib/journeys.ts` (the page before a time, as many journeys as a page); `/api/journeys` accepts `before=HH:mm` (up to 47:59) and answers where that page starts. "Earlier" asks for the page before the first trip shown and starts there, so going back is the same step as going forward. "No earlier trips" / "No later trips" when there is no page on that side (the last page, with trips after midnight, included).
- The screenshot: not a fault of feature 009. The page had been loaded before the web was rebuilt on the local stack, and Next.js answered "Failed to find Server Action … from an older or newer deployment"; after a reload, following Arregaça worked.
- **Tests:** a test of the page before with trips more than an hour apart, and of `before` in `/api/journeys`.
- **Checks:** web lint, typecheck, 600 tests and build pass. On `make up`, Sundays from Coimbra-B to Serpins: three pages back and three forward gave the same pages; the first page showed "No later trips".

**Human review and intervention:** @rodrigomanao reported both and reviews the change before committing.

### PR-2026-12-04-20 — Account page: tickets and service changes in one column

- **Date used:** 2026-12-04
- **Text status:** translated from Portuguese; the meaning is kept
- **Tool:** Claude Code (CLI), Claude Opus 5.5; Playwright on the local stack
- **Context:** a screenshot of `/account` after feature 009 (profile, tickets, and "Service changes" across the page)

**Prompt:** "Make the tickets card smaller and put the notifications card below it, so there is one card on the left and two on the right."

**Effect:**
- `app/account/page.tsx`: the tickets card and the "Service changes" card (009) are in one right-hand column (`account-side`); the profile stays on the left. The three newest tickets stay (006 test), in tighter rows.
- `globals.css`: `.account-side` styles; "Service changes" stacks its text and buttons.
- Follow-up ("make the left card the same height as the right ones"): the profile card stretches to the right column's height and its sign-out row sits at the bottom (checked: both columns from 295 to 858 px at 1440 px).
- **Checks:** web lint, typecheck, 600 tests and build pass; on `make up` with a passenger account and three tickets bought locally, at 1440 and 390 px.

**Human review and intervention:** @rodrigomanao asked for it and reviews it before committing.

### PR-2026-12-04-21 — Notification bell in the header

- **Date used:** 2026-12-04
- **Text status:** translated from Portuguese; the meaning is kept
- **Tool:** Claude Code (CLI), Claude Opus 5.5; Playwright on the local stack
- **Context:** `app/ui/SiteHeader.tsx`, feature 009's `countUnread` and notifications page; a screenshot of an app icon with a red number badge

**Prompt:** "In the nav bar I want a bell with a number when there are notifications, like this, and clicking it goes straight there."

**Effect:**
- New `app/ui/NotificationBell.tsx` in the header of a signed-in passenger (not staff): a bell to `/account/notifications` with a red badge of the unread number ("99+" above 99), named for screen readers ("Notifications, 3 unread"); the badge pops in, with no motion when reduced motion is asked.
- New `app/api/notifications/unread/route.ts`: the passenger's unread number from `notification` (009 `countUnread`, 1.5 s limit); 401 without a passenger session; `null` when `notification` does not answer, and then the bell shows no badge. The header is part of the layout, which Next.js keeps across pages, so the bell asks again on each page, when the tab comes back and every 30 seconds.
- `BellIcon` in `app/ui/icons.tsx`; styles in `globals.css`.
- **Tests:** `tests/notification-bell.test.tsx` (badge, "99+", no badge for 0 or unknown, the route's answers); a header test that a passenger has the bell and staff do not. `tests/signed-in.test.tsx`'s mock of `next/navigation` gained `usePathname`, which the bell uses (setup only; no assertion changed).
- **Checks:** web lint, typecheck, 604 tests and build pass; on `make up` with a passenger account with one unread notification, the bell showed 1 at 1440 and 390 px and opened the notifications page.

**Human review and intervention:** @rodrigomanao asked for it and reviews it before committing.

### PR-2026-12-04-22 — Line dialog: no scrollbar or sideways shift while it opens

- **Date used:** 2026-12-04
- **Text status:** translated from Portuguese; the meaning is kept
- **Tool:** Claude Code (CLI), Claude Opus 5.5; Playwright on the local stack
- **Context:** a screenshot in Safari of the green line's dialog on the home page, with a horizontal scrollbar and the title cut on the left while it opened

**Prompt:** "This is still not fixed: when I open the green line's card, this green bar appears for a moment."

**Effect:**
- Cause: the dialog grows out of the line's card (GSAP Flip). For about 200 ms the panel is narrower than the route inside it (up to 483 px less at 1440 px), and the panel has `overflow: auto`, so a scrollbar showed; the automatic focus on "Close" (on the right) also scrolled the panel sideways in Safari.
- `app/AvailableLines.tsx`: while the panel grows it has `is-growing` (`overflow: hidden` in `globals.css`) and its horizontal scroll is kept at 0 on every frame; both end when it has grown.
- **Checks:** web lint, typecheck, 604 tests and build pass. On `make up` (Chromium), sampled every 50 ms while it opened, with a sideways scroll of 200 px forced at the start as Safari did: scroll 0 and overflow hidden during the growth, then `auto`; no scrollbar and the full title in the middle frame. Not checked in Safari itself.

**Human review and intervention:** @rodrigomanao reported it and reviews the change before committing.

### PR-2026-12-04-23 — Notification toast after signing in and when a new one arrives

- **Date used:** 2026-12-04
- **Text status:** translated from Portuguese; the meaning is kept
- **Tool:** Claude Code (CLI), Claude Opus 5.5; Playwright on the local stack
- **Context:** the notification bell (PR-2026-12-04-21) and feature 009's inbox API

**Prompt:** "When the person signs in, I want the notification to appear as a toast and then disappear. But only when they sign in, and when another new notification appears."

**Effect:**
- New `app/ui/NotificationToast.tsx`: a toast in the bottom right corner with up to three of the newest unread notifications ("Delay · Line …: 5 min late"), "and N more", "See all" to the notifications and "Close"; it slides in (GSAP), stays 7 seconds (longer while pointed at or focused), slides out; `role="status"`; drawn in the page's body (inside the header, with its backdrop filter, a fixed box stuck to the header).
- `app/ui/NotificationBell.tsx`: shows it only (a) after a sign-in: the session's expiry, which a new sign-in changes, is kept in `localStorage` once its toast was shown; (b) when the unread number goes up (the last number is kept per tab in `sessionStorage`). Other pages, reloads and the same number show none. Storage errors only mean a toast may show again.
- `app/api/notifications/unread/route.ts`: answers the session key too and, with `?latest=1` (asked only for a toast), the newest unread notifications from 009's `listNotifications`, each as a short title and line.
- **Tests:** toast once after signing in and not again in the same sign-in; toast when the number goes up, none when it stays; the route's short lines; the route test now passes a request (its answer gained `session`).
- **Checks:** web lint, typecheck, 606 tests and build pass. On `make up`, signing in through the form: the toast named the unread notification ("Stop closed · Not served: Arregaça"), left after about 7 seconds, and did not come back on another page or after a reload. A new notification arriving while signed in was checked by the component test only, not on the stack.

**Human review and intervention:** @rodrigomanao asked for it and reviews it before committing.

### PR-2026-12-04-24 — Notifications page redesign (feature 009, web)

- **Date used:** 2026-12-04
- **Text status:** translated from Portuguese; the meaning is kept
- **Tool:** Claude Code (CLI), Claude Opus 5.5; Playwright on the local stack
- **Context:** a screenshot of `/account/notifications` (feature 009, @Gmoreira346): an unread notification on a full beige background, large outline buttons

**Prompt:** "I think this can be improved."

**Effect:**
- `app/account/notifications/page.tsx`: each notification has a mark for its kind in its colour (delay, cancellation, diversion, stop closed, timetable change, other); a bar above the list with the unread number ("1 unread", or "All read") and "Mark all on this page as read". Every text, heading, link and button name of 009 is unchanged.
- New `app/account/notifications/InboxMotion.tsx`: the notifications settle in one after another (GSAP), none with reduced motion. `MarkForm.tsx`: a tick in the buttons.
- `globals.css`: unread is a white card with a thin bar in the kind's colour and an "Unread" label with a red dot, instead of a full beige background; read cards are quieter; smaller buttons; the mark beside the title on phones.
- **Checks:** web lint, typecheck, 606 tests (the 28 inbox tests of 009 unchanged) and build pass. On `make up` with a passenger account: at 1440 and 390 px; "Mark as read" turned the card to "Read", the bar to "All read", and the bell lost its number on the next page.

**Human review and intervention:** @rodrigomanao asked for it and reviews it before committing; the page belongs to feature 009 (@Gmoreira346).

### PR-2026-12-04-25 — Notifications page as a timeline, with GSAP (feature 009, web)

- **Date used:** 2026-12-04
- **Text status:** translated from Portuguese; the meaning is kept
- **Tool:** Claude Code (CLI), Claude Opus 5.5; Playwright on the local stack
- **Context:** a screenshot of the first redesign (PR-2026-12-04-24): a card inside a card, centred, with a red outline

**Prompt:** "I am not sure I liked it much; use the GSAP animations."

**Effect:**
- `app/account/notifications/page.tsx`: the layout of the other pages: a sticky summary card on the left (bell, unread number, notifications of the page by kind, "Mark all on this page as read", "What I follow"); on the right the notifications as a timeline grouped by day ("Today", "Yesterday", or the day, Lisbon time), with a node per notification in its kind's colour (full when unread, empty when read). Every text, heading, link and button name of 009 is unchanged; the day labels are items of the same list but not articles.
- `InboxMotion.tsx` (GSAP): the timeline draws from the top, the day labels and nodes appear and the cards slide out from it one after another; the summary's bell rings once when there are unread ones. `MarkForm.tsx`: while marking, the "Unread" label fades and the node pulses and empties. None of it with reduced motion.
- `globals.css`: summary card, timeline, nodes, cards without the coloured outline (a thin bar in the kind's colour when unread), phone layout.
- Follow-up ("this is wrong on the notifications page", a screenshot of the top of the timeline): the rail, the day marker and the nodes were 1 to 2 px apart and the rail started 6 px above the marker. They now take their position from one variable (`--rail-x`), the rail starts at the centre of the first day marker, and the marker is a ring; measured equal at 1440 and 390 px.
- Local test data only: the test passenger follows line 1, and two disruptions (a delay and a diversion on line 1) were created as staff through `core`, so the page had several kinds.
- **Checks:** web lint, typecheck, 606 tests (28 inbox tests of 009 unchanged) and build pass; on `make up` at 1440 and 390 px with three notifications.

**Human review and intervention:** @rodrigomanao asked for it and reviews it before committing; the page belongs to feature 009 (@Gmoreira346).

### PR-2026-12-04-26 — Header as a full-width bar of liquid glass

- **Date used:** 2026-12-04
- **Text status:** translated from Portuguese; the meaning is kept
- **Tool:** Claude Code (CLI), Claude Opus 5.5; Playwright on the local stack
- **Context:** `app/ui/GlassNav.tsx`, `app/ui/SiteHeader.tsx` and the header styles (a floating rounded glass box)

**Prompt:** "I am not sure I like the nav bar like this. I think it would look better outside a box but still with the liquid glass. Try changing that."

**Effect:**
- `app/ui/GlassNav.tsx`: the glass is a bar the whole width of the window at the top, with the content inside at the page's width. At the top of the page the glass is light; once the page scrolls under it (`data-scrolled`), it thickens (more blur and fill) and casts a soft shadow. The light that follows the pointer stays.
- `globals.css`: the bar has no radius and no side margins, a light highlight on top and a hairline below; phone padding; a plain fill where backdrop filters are not supported.
- Follow-up ("put the things in each corner, it looks odd like this"): the content is no longer held to the page's width; the brand sits in the left corner and the actions in the right one, with the same margin (16 to 40 px, by window width).
- Follow-up ("without that line dividing the nav bar from the main content; the blur already divides them; and at the start I do not want the blur, only once I start scrolling, with good animations, use GSAP"): no hairline; at the top of the page the bar has no glass at all. `GlassNav` tweens a CSS variable `--glass` from 0 to 1 over the first 96 px of scroll with GSAP (`quickTo`, 0.45 s, ease-out), and back to 0 at the top; the blur, the fill and the shadow scale with it. Without easing when reduced motion is asked. Two causes of a blur that did not show were found and fixed on the way: the header's entrance animation kept on the bar (now on its content, `backwards`), and the frosted grain of `.glass` (a multiply blend) inside the bar (the inner layer now carries only the pointer light). Measured on `make up`: `--glass` 0 at the top, 0.25 at 24 px, 0.5 at 48 px, 1 from 96 px, 0 again back at the top; the content under the bar blurred once scrolled.
- **Checks:** web lint, typecheck, 606 tests and build pass; on `make up` at 1440 and 390 px, at the top of a page and scrolled (`data-scrolled` true, the content blurred under the glass).

**Human review and intervention:** @rodrigomanao asked for it and reviews it before committing.

### PR-2026-12-05-03 — Feature freeze removed from the documentation

- **Date used:** 2026-12-05
- **Text status:** translated from Portuguese; the meaning is kept
- **Tool:** Claude Code (CLI), Claude Opus 5.5
- **Context:** every mention of the feature freeze of 2026-12-04 in the repository

**Prompt:** "Remove that feature freeze from the documentation."

**Effect:**
- `Documentation/Team-Plan.md`: the milestone line and the timeline row "Feature freeze, Dec 4" removed.
- Specs: 004 `spec.md` and `plan.md`, 006 `tasks.md`, 008 `tasks.md`, 009 `spec.md` and `plan.md`. Where the freeze was the reason for a decision (code started before the reviews, in 004 and 009), the reason now reads "the time left before the final delivery"; "Minimum for the feature freeze" became "Minimum to deliver".
- Kept: this prompt log, which records past prompts as they were (one quotes a prompt verbatim), and "Contracts frozen, Nov 27" in `Team-Plan.md`, another milestone.
- Also in this change: feature 007's entries of 2026-12-04, which reused the numbers -01 to -07 of feature 009's, became PR-2026-12-04-27 to -33.

**Human review and intervention:** @rodrigomanao asked for it and reviews it before committing; 004, 006 and 009 belong to @Gmoreira346.

### PR-2026-12-05-04 — Feature 002 T022 closed

- **Date used:** 2026-12-05
- **Text status:** translated from Portuguese; the meaning is kept
- **Tool:** Claude Code (CLI), Claude Opus 5.5; `gh`
- **Context:** the list of what is missing (T022 of 002) and the repository's issues

**Prompt:** "This is working. Which issue closes it?"

**Effect:**
- No open issue covers T022; the deployment requirements' issues (#59 RNF-13, #60 RNF-14, #61 RNF-15, #63 RNF-17) were already closed.
- `.ai/sdd/specs/002-ci-cd-pipeline/tasks.md`: T022 ticked, with the production promotion run 46552852531 (2026-12-01, `Pipeline.md` §11) and the owner's confirmation; 002 has no open task.
- `.ai/sdd/specs/README.md`: the 002 row no longer says "US3 blocked by Q-07".

**Human review and intervention:** @rodrigomanao confirmed production works and reviews the change before committing.

### PR-2026-12-05-05 — Signed in right after registering

- **Date used:** 2026-12-05
- **Text status:** translated from Portuguese; the meaning is kept
- **Tool:** Claude Code (CLI), Claude Opus 5.5
- **Context:** `app/register/actions.ts`, `app/api/session/route.ts`, `app/account/page.tsx`, spec 005 User Story 1

**Prompt:** "When the user creates an account, they should be signed in straight away."

**Effect:**
- `app/register/actions.ts`: after `core` creates the account (201), the action signs the passenger in with the same email and password (`POST /api/v1/auth/login`, as the sign-in route), keeps the token in the `HttpOnly` session cookie (`Secure` behind HTTPS) and opens `/account?welcome=1`. If that sign-in does not work, it goes to `/login?registered=1`, as before.
- `app/account/page.tsx`: with `welcome=1`, a notice "Your account is ready and you are signed in. …".
- Spec 005: User Story 1 scenario 1 and a new clarification C-04 (decided by @rodrigomanao, 2026-12-05). `core` is unchanged.
- **Tests:** the registration test that expected the sign-in page now covers the case where signing in right after does not work (the requirement changed); new tests: signed in with the same details, cookie set, account opened; and the account's welcome notice only with `welcome=1`.
- **Checks:** web lint, typecheck, 640 tests and build pass; on `make up`, registering a new passenger through the form ended signed in on the account page.

**Human review and intervention:** @rodrigomanao asked for it and reviews it before committing; feature 005 belongs to @Gmoreira346.

### PR-2026-12-07-01 — Team-Plan brought up to date

- **Date used:** 2026-12-07
- **Text status:** translated from Portuguese; the meaning is kept
- **Tool:** Claude Code (CLI), Claude Opus 5.5; `gh`, Playwright on the local stack
- **Context:** `Documentation/Team-Plan.md` (tracker and its tick rules), `main` after PRs #92 to #104, the `tasks.md` of each feature, the Deploy runs

**Prompt:** "Update the Team Plan with what has already been done."

**Effect:**
- Ticked only what the tracker's rules allow, each with its evidence: Spec and Built for 004, 006, 007, 008 and 009 (PR numbers), 005 pages, 011 pages (PR #104), and "Other events wired" for 009 (`ScheduleChanged`, PR #102). 003's note now says the staff part and T023 are merged.
- Not ticked, with the reason written: Plan for 004 to 009 (approval of the plan by every affected owner not recorded; T002 open where it exists) and Dev for every feature (deployments are green, but no feature's own check on the development VM is recorded). 012 and 013 unchanged; milestone gates unchanged.
- 008 (owner @rodrigomanao): T032 checked on `make up` (a validation in 007's page moved trip 06:46 on the staff board from 0 to 1 of 80) and ticked with T033; `validation.md` and the specs README row updated.
- Prompt log: the three entries of 2026-12-05 of this branch, which reused the numbers -01 and -02 of feature 011's, became PR-2026-12-05-03 to -05.

**Human review and intervention:** @rodrigomanao asked for it and reviews it before committing; each owner may correct the ticks of their feature.

### PR-2026-12-07-04 — Quick use and the trip card's ticket redesigned (feature 007, web)

- **Date used:** 2026-12-07
- **Text status:** translated from Portuguese; the meaning is kept
- **Tool:** Claude Code (CLI), Claude Opus 5.5; Playwright on the local stack
- **Context:** screenshots of "Quick use" in the map's stop card and "Use a ticket at …" in the timetables trip card (feature 007, PR #103): a native select and a button

**Prompt:** "Change the Quick use UI; you know, nice GSAP animations, and that box to choose the ticket I want something nicer, like you did with the date cards. The same here."

**Effect:**
- New `app/ui/TicketPicker.tsx`: the passenger's active tickets as cards (radio buttons): one card per kind of ticket in its type's colour, with how many there are and the state of the one that would be used (the one that runs out first: "Ready to use" or "Valid until …"); the chosen card blooms (GSAP, `useBloom`). A compact variant (pills on one line) for the stop card.
- `ValidatorTicket` gains an optional `ticketType` (filled in `account/validate/actions.ts`) for the colour.
- `app/QuickUse.tsx`: a panel with "Quick use", the next departure ("04:52 · To Coimbra-B"), the compact picker and "Use it on the 04:52"; the panel and the answer rise in, the button pulses when accepted (GSAP); the stop card's content scrolls to the answer, and its departures always keep room for one row. `app/timetables/UseTicket.tsx`: the picker with "Use a ticket at …" and the Validate button with a ticket icon; the answer rises in. New `app/ui/useReveal.ts`. Validation itself unchanged.
- **Tests changed because the controls changed** (no longer a select): the 007 tests choose and count tickets through the cards; new `tests/ticket-picker.test.tsx` (one card per name with its number, the ticket that runs out first is used, a card chooses its first ticket).
- **Checks:** web lint, typecheck, 653 tests and build pass. On `make up` with a passenger holding singles and 24-hour passes: both pickers at 1440 px; a quick use accepted ("Ticket validated … pass valid until …") and one refused ("already validated on this trip"), each shown in the stop card.

**Human review and intervention:** @rodrigomanao asked for it and reviews it before committing; feature 007 belongs to @Paulo71092.

### PR-2026-12-07-05 — Quick use opens over the departures (feature 007, web)

- **Date used:** 2026-12-07
- **Text status:** translated from Portuguese; the meaning is kept
- **Tool:** Claude Code (CLI), Claude Opus 5.5; Playwright on the local stack
- **Context:** the stop card after PR-2026-12-07-04 (the quick use panel squeezed the departures, the card scrolled)

**Prompt:** "I don't want the card beside the network like this. I want the 3 next departures as before and only the quick use button. I click quick use and the rest of the information that is already shown expands over the departures, so the card does not need to scroll. Remove the outline around the quick use card (only in this card)."

**Effect:**
- `app/QuickUse.tsx`: the stop card shows only a "Quick use · 04:52" button (`aria-expanded`); it opens a panel over the departures (GSAP: the panel rises, then its parts) with the next departure, the ticket cards, "Use it on the 04:52" and the answer; a close button and Escape close it (GSAP) and return the focus to the button; a lost answer opens it by itself. No outline in the stop card.
- `app/StationDepartures.tsx`: "See all timetables" became a small "Timetables →" link beside "Next departures", so three departures fit above the button. The card no longer scrolls (the scrolling added in PR-2026-12-07-04 was removed).
- **Tests:** the quick use tests open the panel first (the button changed); new test: the panel closes with its button and with Escape, the focus goes back.
- **Checks:** web lint, typecheck, 654 tests and build pass. On `make up` at the stop Ricardo: three departures fully visible when closed; open, the panel covers them; after an attempt the answer shows inside it; the card's overflow measured 0 px.

**Human review and intervention:** @rodrigomanao asked for it and reviews it before committing; feature 007 belongs to @Paulo71092.

### PR-2026-12-07-06 — Stop card: "See all timetables" back, taller card

- **Date used:** 2026-12-07
- **Text status:** translated from Portuguese; the meaning is kept
- **Tool:** Claude Code (CLI), Claude Opus 5.5; Playwright on the local stack
- **Context:** the stop card after PR-2026-12-07-05 ("Timetables →" beside the heading)

**Prompt:** "I didn't like it. It was fine with the button saying timetables above quick use. And I want the quick use part to show whole in the card without scrolling; if you have to make the card a little taller, do it."

**Effect:**
- `app/StationDepartures.tsx`: "See all timetables" is a button above "Quick use" again; the link beside the heading removed.
- `globals.css`: the map's card is 536 px tall instead of 456, so the quick use panel fits whole over the departures and three departures show when it is closed.
- **Checks:** web lint, 654 tests and build pass. On `make up` at the stop Ricardo, with a single ticket and two 24-hour passes: closed, three departures fully visible; open, both ticket cards and the button fit; after an accepted attempt the answer shows inside the panel; the panel's content height equals its room (no scrolling).

**Human review and intervention:** @rodrigomanao asked for it and reviews it before committing.

### PR-2026-12-07-07 — Staff history and validation activity redrawn

- **Date used:** 2026-12-07
- **Text status:** translated from Portuguese; the meaning is kept
- **Tool:** Claude Code (CLI), Claude Opus 5.5; Playwright on the local stack
- **Context:** `/staff/history` (feature 011, owner hramos08) and `/staff/validations` (feature 007, owner Paulo71092), plain ruled tables with native date and result fields

**Prompt:** "Finally fix History and Validation in the staff area; you know, make it nice using GSAP and the tools I have given you for the site so far."

**Effect:**
- New `app/ui/FormFields.tsx` (`FormDate`, `FormChoice`): the site's calendar (`DatePicker`) and pills (`Segmented`) inside the plain GET filter forms, each with a hidden field of the same name, so the queries sent are unchanged.
- New `app/ui/HistoryTabs.tsx` (moved out of `app/ui/history.tsx`, re-exported there): the current tab is a dark pill that slides to the tab opened (GSAP, transform only).
- New `app/ui/StaffMotion.tsx`: filters rise in on first showing; on each answer the totals count up, the accepted/refused bar fills and the first 24 rows come in one after another (GSAP; nothing with reduced motion).
- `app/ui/history.tsx`: `LineChip` (line name in its network colour instead of the id), `AttemptTotals` (tiles and a split bar; same "N accepted / N refused" status text), result chips and ticket codes in `AttemptTable`. Shared with `/account/history`, which gets the same look.
- Both pages use them; no change to the services, queries, texts tests rely on, or rules. `globals.css`: rows as rounded cards, sunken filter tray, tiles for a ticket's facts, cards for disruptions and timetable versions, stacked rows under 1080 px.
- **Checks:** typecheck, web lint, 654 tests and build pass. On `make up` as staff: both pages render with data, no page errors; the count starts at 0 and settles at the total; rows enter; the tab pill slides from Validations (x 5) to Timetables (x 348); no horizontal overflow at 390 px.

**Human review and intervention:** @rodrigomanao asked for it and reviews it before committing; the owners of 007 and 011 should see the change in the PR.

### PR-2026-12-07-08 — Validation activity folded into History; tab colour; the site's own select list

- **Date used:** 2026-12-07
- **Text status:** translated from Portuguese; the meaning is kept
- **Tool:** Claude Code (CLI), Claude Opus 5.5; Playwright on the local stack
- **Context:** after PR-2026-12-07-07; `/staff/validations` (007) repeated what the History's validations and tickets tabs show

**Prompt:** "There is something I don't understand. Isn't validations inside history? If so, remove the whole validation activity and leave it only in history. [screenshot of the tabs] When I click this button the option turns black before the text appears in white. Fix that. Finally, if you can, make every option on the site where you choose from a list have a design. For example I don't want this like this [screenshot of the browser's select list]. I want something like you did for the dates. Look at ALL the pages of the site that contain this and change it."

**Effect:**
- **Product decision by @rodrigomanao:** the staff view of 007 US3 (RF-12) is the History: the validations tab has the attempts with totals and filters, the tickets tab the look-up of one ticket. `app/staff/validations/page.tsx` now only redirects there, keeping the query (a day becomes from = to = that day; `ticket` opens the tickets tab), so old links and the 007 quickstart land on the same records. The "Validation activity" card is gone from `/staff`; the History card names RF-12 and features 007, 011. `tests/staff-validations.test.tsx` now tests the redirect (the page it tested no longer exists). Not changed: 007's `plan.md`, `research.md` and `quickstart.md`, which still describe the old page; their owner should update them.
- `app/ui/HistoryTabs.tsx`: the current tab is a dark copy of the row clipped to it, and GSAP slides the clip on the click, so the text turns white exactly where the dark reaches it (before, the pill arrived under dark text that faded to white later).
- New `app/ui/SelectMenu.tsx`, mounted once in `app/layout.tsx`: every single-choice `<select>` of the site (18, on the timetables, validator, follow, staff network, disruptions and history pages) opens a list in the site's style instead of the browser's: rows like the choice lists, the chosen one amber with a tick, opening from its field (GSAP; none with reduced motion); listbox keys (arrows, Home, End, Page Up/Down, typing, Enter, Space, Escape, Tab). The `<select>` stays the real field, so labels, form values, `onChange`, the unit tests and the e2e `selectOption` steps are unchanged. A select inside `[data-native-select]` keeps the browser's list.
- **Checks:** typecheck, web lint, 653 tests and build pass. On `make up`: `/staff/validations?date=…` lands on the History with that day; mid-slide the tab text is split exactly by the dark; the list opens by click and by ArrowDown, a click and Home + Enter choose, Escape closes and returns focus to the field; the journey planner's controlled select takes the choice; list checked on the history, validator and timetable-version fields with no page errors. The e2e suite was not run.

**Human review and intervention:** @rodrigomanao asked for it and decided the removal; reviews it before committing. The owner of 007 should agree in the PR.

### PR-2026-12-07-09 — Fields of one height; "On the way" removed from the staff area

- **Date used:** 2026-12-07
- **Text status:** translated from Portuguese; the meaning is kept
- **Tool:** Claude Code (CLI), Claude Opus 5.5; Playwright (Chromium and WebKit) on the local stack
- **Context:** after PR-2026-12-07-08; in Safari the History filter's "Line" list was smaller and drawn with the native arrows

**Prompt:** "Finally I want those things you just changed the same size as the rest [screenshot of the History filters]. Fix that and remove the 'on the way' on the staff page."

**Effect:**
- `globals.css`: every `select.input` (and the timetables and network lists) is drawn without the browser's look, 52 px tall like the text fields, with the site's chevron; the calendar button is 52 px too; the result pills are as tall as the fields; in the filter tray the controls line up on their bottom edge. A filter rule that reset the chevron (`background` shorthand) now sets only the colour.
- `app/staff/page.tsx`: the "On the way" section removed (every tool is delivered, so it was an empty card); each tool now must have a link.
- **Checks:** typecheck, web lint, 653 tests and build pass. In WebKit and Chromium, the History filter's two dates, line list and trip field are all 52 px on one bottom line, the list shows its chevron; the validator's lists are 52 px with the chevron; `/staff` has no "On the way".

**Human review and intervention:** @rodrigomanao asked for it and reviews it before committing.

### PR-2026-12-07-02 — HTTPS on the development and production VMs

- **Date used:** 2026-12-07
- **Text status:** translated from Portuguese; the meaning is kept
- **Tool:** Claude Code (CLI), Claude Opus 5.5; Playwright, Docker (Ubuntu 24.04, ShellCheck 0.10.0)
- **Context:** the earlier analysis of HTTPS (option B: self-signed certificate at the gateway), `infra/dev/gateway/nginx.conf` after PR #105, `infra/dev/compose.yaml`, `.github/scripts/deploy.sh`, the deploy, promote and rollback workflows, `Makefile`

**Prompt:** "I have just merged a colleague's changes. I still want to move from HTTP to HTTPS on the VMs, both development and production."

**Effect:**
- Branch `013-https` from `003-staff-ui` (the smoke test of the deployment exists only there).
- `nginx.conf` (now a template of the nginx image): HTTPS on 443 with TLS 1.2 and 1.3 and the environment's certificate; port 80 answers `/gateway/health` and redirects the rest to HTTPS; the rate limits and headers of PR #105 unchanged; no HSTS (self-signed).
- `compose.yaml`: port 443 (`GATEWAY_TLS_PORT`), the certificate directory `TLS_DIR` mounted read-only, `HTTPS_PORT_SUFFIX` for the redirect.
- `deploy.sh`: makes the VM's self-signed certificate once in `~/metro-state/<env>/tls/` (named for localhost, the host name and the VM's addresses; key 600) and keeps it; checks the site and services over `https://localhost` (`curl -k`). `deploy.yml`, `promote.yml`, `rollback.yml`: pass the optional environment variable `GATEWAY_TLS_PORT`; the smoke test runs over HTTPS (`playwright.config.ts`: `E2E_IGNORE_HTTPS_ERRORS`).
- Web: `isHttps` in `lib/session.ts` (reads `X-Forwarded-Proto`) for the `Secure` flag of the session cookie at sign-in and after registering.
- `Makefile`: a local self-signed certificate in `.local/tls/`, HTTPS on `https://localhost:8443`, `http://localhost:8000` redirects, `make health` over HTTPS.
- Docs: `Pipeline.md` §11, `tech-stack.md`, the 013 line of `Team-Plan.md`.
- **Tests:** the session cookie is `Secure` with `X-Forwarded-Proto: https` and not over HTTP (sign-in and registration).
- **Checks:** web lint, typecheck, 652 tests; `check-workflows.sh`; ShellCheck 0.10.0 on `deploy.sh` (one warning found and fixed). On `make up`: redirect keeping path and query, TLS 1.2 and 1.3, `Secure; HttpOnly` cookie after signing in and after registering through the browser over HTTPS, smoke test 4/4 over HTTPS in the Playwright image. The certificate step run on Ubuntu 24.04 (made once, kept on the next run). **Not run on the VMs**; port 443 from the VPN checked afterwards (PR-2026-12-07-03).

**Human review and intervention:** @rodrigomanao asked for it and reviews the change before merging.

### PR-2026-12-07-03 — Port 443 reachable from the DEI VPN

- **Date used:** 2026-12-07
- **Text status:** translated from Portuguese; the meaning is kept
- **Tool:** Claude Code (CLI), Claude Opus 5.5; `nc`, `curl`
- **Context:** the HTTPS change of PR-2026-12-07-02, which needed port 443 checked from the VPN

**Prompt:** "I have just connected to the DEI VPN. See if you can reach them."

**Effect:**
- `nc -vz` from the VPN: development `10.17.0.203` (port 80 open; 443, 8443 and 8080 refused) and production `10.17.0.202` (80 and 8080 open; 443 and 8443 refused); `10.17.0.151`, the development address before 2026-11-26, does not answer. Refused means the network lets the port through and nothing listens yet, so HTTPS stays on 443 and `GATEWAY_TLS_PORT` is not needed.
- Both sites answer over HTTP (`/gateway/health`, the home page and `/api/ticketing/health`); production's core `/health` answers on 8080, which development refuses since PR #105 bound it to the VM's loopback.
- `Documentation/Pipeline.md` §11: the check recorded; the note that core's 8080 stays reachable over HTTP corrected (PR #105).

**Human review and intervention:** @rodrigomanao connected the VPN and asked for the check.

### PR-2026-12-08-01 — Post-merge check of #106 on dev, RNF-09 load test, gateway configuration fix

- **Date used:** 2026-12-07 and 2026-12-08
- **Text status:** translated from Portuguese; the meaning is kept
- **Tool:** Claude Code (CLI), Claude Opus 5.5; GitHub CLI; k6 0.57.0 in Docker; Playwright on the development VM and the local stack
- **Context:** #106 merged and deployed to development; branch `013-https` updated from `main`

**Prompt:** "OK, now check that everything was done well. I already merged and the smoke test already passed on dev; see that all is well and tell me if there are issues to close. I already updated the branch. Can't that .claude folder go, since it was only a skill I ended up installing on the system? And the .playwright folder too. Also do the thing of users using the app for 15 minutes, as you said. Finally tell me what is left to do and explain everything you changed." Later: "So is the 10 users in 15 minutes established?", "I didn't understand, do I have to merge and then see it run?", "OK, tell me when it ends", "How does that work, with the users? Explain how it works and what they try to do." And, asked how to keep the site usable under the gateway limit: chose "a separate quota for prefetches".

**Effect:**
- **Checked, no change:** Deploy run 47818821353 of `a5ef7ce` (merge of #106): containers healthy, smoke test 4 passed, status "can be promoted". From the DEI VPN the public pages answer 200 and the staff pages redirect to sign-in. An earlier CI run of the #106 branch failed once in `ValidationFlowTest.aRequestSentSeveralTimesAtOnceIsDecidedOnce` (007): the request was decided once but no `TicketValidated` event was written (0 instead of 1); passed on the next run. Reported to the owner of 007, not changed.
- **Local folders removed** (never in git: git-ignored or empty): `.claude/`, `.agents/`, `skills-lock.json` (the `impeccable` and `playwright-cli` skills, also installed for the user in `~/.claude/skills`) and the empty `.playwright/`.
- **010 T019 done:** first smoke run on the development VM recorded in `validation.md` and ticked in `tasks.md`.
- **RNF-09 (012):** new `tests/performance/rnf-09.k6.js` and `README.md`. k6 runs in Docker, no dependency added; the choice of k6 is a proposal for the team to confirm in `tech-stack.md`. 10 simulated passengers for 15 minutes against the development VM: 748 consultations p95 136 ms (target < 2 s), 178 validations p95 108 ms (target < 1 s), no failure, no 429: **pass**. A test passenger (`load-test-…@example.test`) was registered on the development VM through the site; its password is kept outside the repository. A first run was lost when the laptop dropped the VPN and is not counted.
- **Found and fixed (013, `deploy.sh`):** the rate limits of #105 were not active on the development VM (90 quick requests all 200; 9 wrong sign-ins, no 429). `nginx.conf` is mounted, so `compose up` kept the old gateway running. `infra/dev/compose.yaml` gives the gateway a label with the file's hash, set by `.github/scripts/deploy.sh` and the `Makefile`, so a new `nginx.conf` recreates it.
- **Found and fixed (gateway, decision of @rodrigomanao, to be confirmed by @hramos08 who made #105):** with the limits active, one person browsing for 2 minutes got 429 on 115 of 228 requests, 174 of them Next.js prefetches of the links on screen. `nginx.conf`: prefetches (`Next-Router-Prefetch: 1`) now have their own limit, 300 a minute per address (burst 150), apart from the general 60. `Pipeline.md` §11 records both.
- **Checks:** ShellCheck on `deploy.sh` and `check-workflows.sh` pass; `nginx -t` passes. On `make up`, the gateway is recreated after a one-line change to `nginx.conf`; with the new limits, 2 minutes of browsing give no 429, 75 quick API requests give 61 answered and 14 refused (429), and sign-in is still limited. Not run on the VMs: they get it on the deploy after `013-https` is merged.

**Human review and intervention:** @rodrigomanao connected the VPN, chose the separate limit for prefetches, and reviews it before committing. @hramos08 should confirm the prefetch limit in the PR.

### PR-2026-12-08-02 — History filter "Show" button and "Older …" buttons

- **Date used:** 2026-12-08
- **Text status:** translated from Portuguese; the meaning is kept
- **Tool:** Claude Code (CLI), Claude Opus 5.5; Playwright on the local stack
- **Context:** screenshots of the staff History filter row ("Show" lower than the fields) and of "Older attempts" (a link with the site's underline drawn inside a pill)

**Prompt:** "Finally fix these buttons."

**Effect:**
- `app/ui/StaffMotion.tsx`: the entrance tweens are `fromTo` with explicit ends and clear their styles when done. A `from()` takes its end from where the element is when it starts; the "Show" button, whose CSS transition was still moving it, kept `translate(0, 10px)` and sat 10 px below the fields.
- `globals.css`: the filter row's "Show" is 52 px, as tall as the fields beside it.
- `app/staff/history/page.tsx` ("Older attempts", "Older changes") and `app/account/history/page.tsx` ("Older attempts", "Older notifications"): the links are the site's outline button (`btn btn--outline`), so the underline every link has no longer shows inside them.
- **Checks:** typecheck, web lint, 655 tests pass. On `make up`: "Show", the result pills and the ticket field all end at the same line and are 52 px; no inline transform is left on "Show"; an "Older attempts" with the page's markup shows as an outline button with no underline (48 px). No real "Older" link was shown, as the local data has fewer records than a page.

**Human review and intervention:** @rodrigomanao asked for it and reviews it before committing.

### PR-2026-12-08-03 — Record the rate-limiting decision (TD-08)

- **Date used:** 2026-12-08
- **Text status:** translated from Portuguese; the meaning is kept
- **Tool:** Claude Code (desktop app), Claude Opus 5.5
- **Context:** `Structure.md` §4.1 and §4.2, `Team-Plan.md`, PR #105 and its prompt entry PR-2026-12-07-01 "Security review" (two entries share that identifier; the other is "Team-Plan brought up to date"), PR #107 (013) with `nginx.conf`, `Pipeline.md` §11 and `tests/performance/README.md`

**Prompts:** "Write the entry for Structure.md §4.1." Then: "There were changes on main; check what was done, but commit first, then check, and change anything that needs it." Then: "It has been merged; you can change it again."

**Effect:** §4.1 holds the decisions of 2026-11-24, so the decision went into a new section, §4.3, as TD-08, with the table of §4.1 and the pattern of §4.2. A first version described PR #105 only; checking `main` found branch `013-https` changing the limits, so the entry first listed those changes as pending and, once PR #107 was merged, was rewritten to describe the gateway as it is on `main`: sign-in and registration 5 per minute, prefetches 300, everything else 60, limits on the HTTPS server, core on loopback, the gateway recreated when `nginx.conf` changes, and the RNF-09 load test paced under the limits. The earlier commits were not pushed and were replaced by one commit on top of `main`. `Team-Plan.md` points to §4.3. Documentation only; nothing built or tested; the limits on the development VM were not checked (the deployment of PR #107 had not run when this was written).

**Human review and intervention:** @hramos08 asked for the entry, asked for the check against `main`, and reviews it before the pull request. No co-author line in the commit.

### PR-2026-12-08-04 — Status of the last open tasks; T024 of 003 removed

- **Date used:** 2026-12-08
- **Text status:** translated from Portuguese; the meaning is kept
- **Tool:** Claude Code (desktop), Claude Opus 5.5
- **Context:** a table of the open tasks with their owners (003 T024; 004 T036, T037; 005 T030; 006 T026, T027; 007 T022; 008 T031; 009 T036, T037; 010 T016; 011 T029)

**Prompt:** "Can you check these things, because that is all that is left to finish the project; and T024 just delete it, because we decided it was not worth it. You can commit but do not add yourself as co-author."

**Effect:**
- **Checked, no change:** every other listed task is still open in its `tasks.md`, and no `validation.md` records a result that would close it. The development VM (`10.17.0.203`) did not answer from this machine (no DEI VPN), so none of the "on dev" tasks was run. Also still open but not in the table: 004 T002, 006 T002 and 009 T002 (owners' answers to the plans).
- **003 T024 removed** (team decision): deleted from `tasks.md` (its mentions in T037 and the notes updated); `validation.md`, `Team-Plan.md` and the specs `README.md` say the comparison with the official documents was dropped and never run. 003 still has Dev open.

**Human review and intervention:** @hramos08 decided the removal and reviews the commit.


### PR-2026-12-08-04 — 012 integration and resilience tests; 013 monitoring, backups and specification

- **Date used:** 2026-12-08
- **Text status:** translated from Portuguese; the meaning is kept. Earlier prompts of the same session asked only for
  explanations (how the rate limit works and when the load test runs, whether the site moves to `https://`, a PR
  description for #107, what is left to do) and changed no artifact.
- **Tool:** Claude Code (CLI), Claude Opus 5.5; Docker, Playwright, k6 not used
- **Context:** `Documentation/Team-Plan.md` (012, 013), `Documentation/Structure.md` (RNF-03 to RNF-10, TD-05), 002
  decisions D-07 and D-08, the AI's list of what was left (012 and 013 had no specification, no end-to-end, failure
  or duplicate tests, and no Prometheus, Grafana, Loki or backups)

**Prompt:** the list for 012 and 013, pasted, then "Do this, then." Then the answers to three questions:
- "Yes, do everything": the AI builds 012 and the monitoring and backups of 013, which belong to @hramos08 and
  @Paulo71092 in the Team-Plan, and they review them;
- "New branches from main";
- for the deployment strategy, first "blue-green". The AI then found that recreate had already been decided (002 D-07,
  2026-11-28), and that it had described recreate wrongly in its question. It asked again, and the answer was "Keep
  recreate (D-07)".

**Effect:**
- **013 monitoring** (`infra/dev/compose.yaml`, `infra/dev/monitoring/`):
  - Prometheus reads the three services' Micrometer metrics on management port 9090 (actuator and Prometheus registry
    added to the three `pom.xml`, `application.properties`, and `GET /actuator/prometheus` permitted in each
    `SecurityConfig`), RabbitMQ per queue, and a blackbox probe of the site through the gateway;
  - recording rules (30-day consultation availability) and four alerts;
  - Loki, fed by Grafana Alloy (only the project's containers);
  - Grafana at `/grafana/` behind its sign-in, with the dashboards *Services* and *Events* provisioned;
  - `nginx.conf`: `/grafana/`, and a rate-limit zone for it.
- **013 backups:** `infra/dev/backup/backup.sh` and the `backup` service (a daily `pg_dump`, kept 14 days).
  `deploy.sh` makes the Grafana password and the backup directory on the VM, takes a dump before each deployment
  (stops if it fails), and starts monitoring after the checks (a monitoring failure does not fail the deployment).
  `Makefile`: `make grafana`, `make backup`.
- **013 specification:** `.ai/sdd/specs/013-production-and-observability/` (`spec.md`, `plan.md` with the strategy D-1
  = D-07 justified, `tasks.md`). `Pipeline.md` §11 has new paragraphs on monitoring, backups and restore, and the
  checks on the development VM after #107: HTTPS, redirect, and the rate limit active (66 × 200, then 429).
- **012:** `.ai/sdd/specs/012-integration-and-resilience-tests/` (`spec.md`, `plan.md`, `tasks.md`, `validation.md`),
  plus:
  - `Frontend/apps/web/e2e/passenger.spec.ts`: consultation, registration, error messages, purchase and validation,
    subscription, and a notification from a staff delay;
  - `tests/resilience/resilience.sh`: R1 notification down; R2 ticketing down; R3 an event while notification is down;
    R4 a duplicate event; R5 a purchase sent again; R6 a validation sent again at once; R7 core crashes and recovers.
- **Checks run (local stack):**
  - `mvnw verify` in the Java 21 container: core 546 tests and ticketing 210 tests pass. Notification had 54 errors,
    the same 54 on an unchanged copy of `main` in the same container (its links to the test containers use
    `127.0.0.1`), so they are not from this change; CI is to confirm;
  - on `make up`: all 9 Prometheus targets UP, both dashboards render with data, and a stopped `ticketing` shows DOWN
    and makes `ServiceDown` pending;
  - logs of another container do not reach Loki (a first version let them through; fixed);
  - a dump restored into a scratch database has the same tables and rows;
  - `deploy.sh` with a Docker test double (normal, failed dump, failed monitoring) and ShellCheck;
  - `promtool check rules`; `docker compose config`; the workflow guard; web lint and typecheck;
  - `passenger.spec.ts` 6 passed, `resilience.sh` 7 passed.
- **Found:** the gateway's 5-a-minute limit on registrations (RNF-11) refused the sixth registration of the first E2E
  version, so the suite now uses one passenger per run.

**Not done:**
- Nothing committed, pushed or run on the VMs by the AI, apart from read-only requests to the development VM.
- The suites were not run on development.
- Production was not promoted, and no rollback was exercised there.
- `tech-stack.md` does not yet name Alloy or the blackbox exporter, which are for the team to confirm.

**Human review and intervention:** @rodrigomanao chose who builds it, the branches, and to keep recreate. He creates the
branches and commits. @hramos08 (012) and @Paulo71092 (013 monitoring) review. Still to do by a person: check the
memory and disk of the VMs, run the suites on development, promote, and exercise a rollback on production.


### PR-2026-12-08-05 — The open "on dev" scenarios run on the development deployment

- **Date used:** 2026-12-08
- **Text status:** translated from Portuguese; the meaning is kept
- **Tool:** Claude Code (desktop), Claude Opus 5.5; `curl`; Claude in Chrome
- **Context:** the open tasks of PR-2026-12-08-04, the quickstarts of 004 to 011, the development VM `10.17.0.203` (Deploy run 47963683674 of `306c620`)

**Prompt:** "I am connected to the VPN now, so see if you can do those things that are left to do." Then, asked: use the student's Chrome, where the student signs in (passengers A and B, staff); do not stop any service on the dev VM.

**Effect:**
- **Run on the development deployment, recorded in each `validation.md`** (005's created): visitor checks with `curl`; in Chrome, the student registered two test passengers and signed each account in, the agent drove the pages. Passed: 005 scenarios 1 to 4 and 6 through the web; 006 scenario 1; 007 scenarios 1, 2, 3, 5, 6, 9; 008 scenario 1 with real events; 009 scenarios 1, 3, 11 and 2 for line and stop scope; 010 SC-001; 011 scenarios 1 to 5, 8 and 6 adapted. Two test tickets and a pass bought, five test disruptions recorded and closed (02:15–04:15, no trips then).
- **Not run**, recorded as such: every "component down" scenario (the student did not want services stopped on the shared VM), scenarios that change real timetables or prices, API calls to `core` (bound to the VM's loopback), and the SC-001 time of 005. So no task box was ticked: 004 T037, 005 T030, 006 T026, 007 T022, 008 T031, 009 T037, 010 T016 and 011 T029 got a "Partly 2026-12-08" note.
- **Found, not changed:** history tables show identifiers instead of names (011); the header keeps the old name after a profile change until the next sign-in (005); the notification bell keeps its count until the page is reloaded (009).
- The built-in browser refused the VM's self-signed certificate, so Claude in Chrome was used.

**Human review and intervention:** @hramos08 connected the VPN, chose not to stop services, signed in each account and reviews the commit.

### PR-2026-12-08-06 — Names in the histories; header name and bell refreshed at once

- **Date used:** 2026-12-08
- **Text status:** translated from Portuguese; the meaning is kept
- **Tool:** Claude Code (desktop), Claude Opus 5.5
- **Context:** the three problems found on the development deployment in PR-2026-12-08-05

**Prompt:** "Fix the problems you found."

**Effect:**
- **Histories show names (011):** new `lib/place-names.ts` reads line, stop and trip names from `core` through the web's cache (`cachedLineStops` added to `lib/timetable-cache.ts`); a trip is "08:10 República → Serpins" (first time, first stop, last stop) from the timetable of its line, direction and kind of day. The attempt tables (passenger and staff, by period and by ticket) and the staff Disruptions tab use them, with the identifier as the title; when `core` does not answer, the identifier is shown as before.
- **Header name (005):** saving the name in `/account` now redraws the layout (`revalidatePath("/", "layout")`), so the header greets by the new name at once.
- **Bell (009):** after "Mark as read" the inbox sends `metro:unread-changed` on `window`; the bell asks for the number again at once instead of at the next page or 30 seconds.
- **Tests:** 6 new or extended cases in `history.test.tsx`, `account.test.tsx`, `inbox.test.tsx`, `notification-bell.test.tsx`, seen failing without the change.
- **Checks:** web lint, typecheck, 659 tests and build pass.
- **Local browser check** (`make up`, a local test passenger): after saving a new name the header showed it without a reload; the validations history showed "República – Serpins", "06:20 República → Serpins" and "República", with the identifiers as titles, also at phone width. The bell and the staff Disruptions names were checked by the tests only.
- `c6c9921`: the records of PR-2026-12-08-05 (commit `549c821`) were pushed after PR #109 was merged, so they were left out of `main`; cherry-picked onto this branch.

**Human review and intervention:** @hramos08 asked for it and reviews the PR.

### PR-2026-12-08-07 — Development VM disk full; old images removed by the deployment

- **Date used:** 2026-12-08
- **Text status:** translated from Portuguese; the meaning is kept
- **Tool:** Claude Code (CLI), Claude Opus 5.5
- **Context:** the Deploy log of `035e548` (merge of #110) pasted by the student ("No space left on device"), then
  his SSH output from the development VM (`docker system df`, `docker image prune -af`, `df -h`)

**Prompts:** "It says it failed but it is still running." Then "But shouldn't this delete the old ones?"

**Effect:**
- **Cause.** The runner had died writing its log, so the run was failed while its steps still showed as running. The
  disk was 94.7% used by 158 application images that no deployment removed.
- **Fixed by hand by @rodrigomanao.** He ran `docker image prune -af` on the VM (4.99 GB freed, 35% used). The AI
  re-ran the Deploy run: green, the dump `before-035e548` was written, monitoring started, the smoke test passed
  (4 tests), and `/grafana/login` answered 200.
- **`deploy.sh`.** It now keeps only the live and previous application images (`remove_old_images`), after a
  deployment or a rollback.
- **Checks:** ShellCheck; the test double (deploy, rollback, failed dump); a fake `docker` (keeps the two tags, leaves
  other images, skips an image in use).
- **Docs:** `Pipeline.md` §11 and 013 `tasks.md` (T010, T011 partly) record it.
- **Duplicate identifier.** Two entries above share the identifier PR-2026-12-08-04 (two branches merged on the same
  day). They are left as they are.

**Human review and intervention:** @rodrigomanao ran the commands on the VM and commits the change. Production still
has to be checked before promotion.

### PR-2026-12-08-08 — Production: disk, memory, promotion and rollback

- **Date used:** 2026-12-08
- **Text status:** translated from Portuguese; the meaning is kept
- **Tool:** Claude Code (CLI), Claude Opus 5.5
- **Context:** the merge of #111 (`49094cc`) and the student's SSH output from both VMs

**Prompts:** "What is left now? I have just merged." Then the output of `docker system df`, `docker image prune -af`,
`free -h` and `docker stats` on production and development. Then "I have done both rollbacks."

**Effect:**
- **Before the promotion:**
  - production's disk, 34% after a manual prune (502 MB freed);
  - its memory, 1.9 GiB with 863 MiB available;
  - monitoring measured on development at about 275 MiB, so it was judged to fit and the promotion went ahead as is.
- **The student promoted and rolled back.** He promoted `49094cc` and ran Rollback `prod` twice. The AI read the
  three runs and checked production from the VPN: HTTPS, redirect, health, Grafana, port 8080 closed.
- **Recorded:** 013 `tasks.md` (T010, T012, T013 ticked) and `Pipeline.md` §11.
- **Memory of Grafana and Alloy in production:** 206 and 216 of 256 MiB right after the start, then 119 and 62 MiB
  once settled.
- **Production's Grafana:** a screenshot from the student shows the three services and the four probes UP, 100%
  availability and no 5xx, so T012 is ticked.
- **Development's Grafana:** everything UP, 99.954% availability (the short gap of the recreate deployment of
  `49094cc`), so T011 is ticked.

**Human review and intervention:** @rodrigomanao ran every command on the VMs and the three production workflows. He
commits.

### PR-2026-12-08-09 — Pipeline.md static-analysis line; RNF-09 load test again; flaky test on main

- **Date used:** 2026-12-08
- **Text status:** translated from Portuguese; the meaning is kept
- **Tool:** Claude Code (CLI), Claude Opus 5.5; k6 0.57.0 in Docker
- **Context:** the issues to close (the AI found `Pipeline.md` line 30 out of date); the CI of `main` after #113

**Prompts:** "Give me the description and say whether any issue can be closed." Then "the merge to main did not work".
<<<<<<< Updated upstream
Then "yes, fix line 30 of Pipeline.md and run the 15-minute test".
=======
Then "yes, fix line 30 of Pipeline.md and run the 15-minute test". Then "give me the PR description including closing
the issues" and "fix the branch, it is 1 behind and 1 ahead".
>>>>>>> Stashed changes

**Effect:**
- **The failed merge of #113.** The CI of `main` failed in 007's `ValidationFlowTest`
  (`anAcceptedValidationIsAnnouncedWithTheFieldsOfTheContract`: no `TicketValidated` event, 0 instead of 1). The same
  file failed the same way once before. The AI re-ran the failed jobs: green, and Deploy `cfeaf2c` went on. The test
  was not changed; to be reported to the owner of 007.
- **`Pipeline.md`, the "Not included yet" line (Milestone 2).** It now lists:
  - what exists: Checkstyle failing the build in the three Java services, ESLint, gitleaks, automatic and manual
    rollback, the smoke test, and 012's end-to-end and failure tests (by hand);
  - what does not: SpotBugs, Sonar, CodeQL, coverage, mutation.
- **RNF-09 again on development**, under the final conditions (HTTPS, limits active, monitoring): 755 consultations
  p95 157 ms, 164 validations p95 125 ms, no 429, no failure, so it passes. Recorded in `tests/performance/README.md`,
  whose run command now uses HTTPS.
<<<<<<< Updated upstream

**Human review and intervention:** @rodrigomanao asked for both and commits. The issue descriptions were proposals;
each owner closes their own.
=======
- **PR description.** It closes #55 (RNF-09, subject to its owner @hramos08), #58 (RNF-12) and #62 (RNF-16).
- **Branch fixed.** The first commit had been made on the already merged `docs/013-production-rollout` branch, with
  only the README, so the `Pipeline.md` and log changes were applied again.

- **E2E on development** ("run the E2E on dev, I will put the result in this open PR"). `passenger.spec.ts` was run
  against `https://10.17.0.203` (`cfeaf2c`): 5 passed. The notification journey was skipped, as there was no
  development staff account. Recorded in 012 `validation.md`, with T005 left partly done.

**Human review and intervention:** @rodrigomanao asked for each step and commits. Each owner confirms the closing of
their issue.
>>>>>>> Stashed changes

### PR-2026-12-08-10 — @Paulo71092 left the course; his work reassigned by the commit history

- **Date used:** 2026-12-08
- **Text status:** translated from Portuguese; the meaning is kept
- **Tool:** Claude Code (CLI), Claude Opus 5.5; `git log`, `gh`
- **Context:** every mention of @Paulo71092 in the repository, `git shortlog` and `git log` by path, his pull requests
  and issues

**Prompt:** "Paulo dropped the course. Change everything that was his: look at the commits people made and give his
things to the people responsible."

**Effect:**
- **Found.** @Paulo71092 authored 3 commits (all to `product.md`) and no pull request. The work assigned to him was
  done by:
  - 007 (every commit, PR #103): @hramos08;
  - U6 (PR #81): @rodrigomanao;
  - 013's infrastructure, monitoring and backups (PRs #107, #110, #113): @rodrigomanao.
- **`Team-Plan.md`:**
  - a dated note under the header;
  - 007 is now @hramos08's, and 013 is @rodrigomanao's alone, in the tracker, §1.1 and the feature table;
  - the unblockers and §6 updated, and his timeline section marked as the plan as written;
  - 013 boxes ticked with their evidence: Spec, Plan, production host and backups, monitoring, rollback on
    production, final version in production.
- **Ownership files.**
  - `CODEOWNERS`: @Paulo71092 removed. Backend is led by @Gmoreira346 and @hramos08, and Frontend by @rodrigomanao
    and @hramos08, the members with most commits there.
  - `Pipeline.md` roles table: the same change.
- **Specs.**
  - 007 O-01 resolved.
  - 006 O-03 / A-06 and 008's `ticket-validated.md` name @hramos08.
  - 005 O-03 names the new owners.
  - 013 spec, `tasks.md` T014 and the specs README: the 013 reviewer is to be named by the team.
- **GitHub issues:** #25, #26, #27 assigned to @hramos08 instead; #47, #48, #54 to @rodrigomanao; @Paulo71092 removed
  from #51 and #60.
- **Checks:** the workflow guard passes.

**Not decided (left to the team):**
- who reviews 013 (T014);
- who takes the metrics compilation if @Gmoreira346 needs help (§5).

**Human review and intervention:** @rodrigomanao asked for it and commits. @hramos08 should confirm that he takes 007.

### PR-2026-12-08-11 — E2E on development with the staff account

- **Date used:** 2026-12-08
- **Text status:** translated from Portuguese; the meaning is kept
- **Tool:** Claude Code (CLI), Claude Opus 5.5; Playwright
- **Context:** 012 `passenger.spec.ts`, the development VM `https://10.17.0.203` (`cfeaf2c`)

**Prompt:** "We have a staff account on dev too." That was followed by how to store the credentials safely, a fix of the
`read` command for zsh, and "I wanted to confirm the password was right".

**Effect:**
- The credentials were kept out of the chat. The student typed them into a local file outside the repository
  (`~/.metro-dev-staff`, mode 600).
- A sign-in check reached `/staff` and `/staff/disruptions`. Only the email and the password length were shown.
- The full suite ran on development: **6 passed**, including the notification journey. The test closed the disruption
  it created.
- 012 T005 is now ticked, and `validation.md` records both runs.

**Human review and intervention:** @rodrigomanao provided the account and commits. The local credentials file should be
deleted after use.

### PR-2026-12-08-12 — Resilience tests on the development VM

- **Date used:** 2026-12-08
- **Text status:** translated from Portuguese; the meaning is kept
- **Tool:** Claude Code (CLI), Claude Opus 5.5
- **Context:** `tests/resilience/resilience.sh`, 012 T006, the development VM (`metro-dev`, `cfeaf2c`)

**Prompt:** "Can more issues be closed?", followed by "tell me then, can I do it before the PR?"

**Effect:**
- The AI gave the commands. @rodrigomanao ran them on the VM over SSH. The staff seed was typed there (the first
  attempts left it empty, then with the wrong email, and were corrected), and the RabbitMQ password was read from
  the container. Both were deleted afterwards.
- Result: **7 passed, 0 failed** (R1 to R7).
- 012 T006 is ticked, and the result is in `validation.md`.
- Proposed to close #49, #50, #51 and #52 in PR #114. #56 is left to its owner, because the monthly 99.5% cannot be
  shown.
- Not ticked:
  - 004 T037 (scenario 7), 007 T022 and 009 T037. They name other scenarios than the ones this script runs.
  - 010 T016 (SC-003: the page text with `core` stopped). R7 checks recovery, not that text.

**Human review and intervention:** @rodrigomanao ran the tests on the VM and commits. The owners confirm the closing of
their issues.

### PR-2026-12-08-13 — RNF-10: availability over the production period (TD-09, proposed)

- **Date used:** 2026-12-08
- **Text status:** translated from Portuguese; the meaning is kept
- **Tool:** Claude Code (CLI), Claude Opus 5.5
- **Context:** issue #56, `Structure.md` RNF-10 and TD-05, `infra/dev/monitoring/rules.yml`, 013 `tasks.md`

**Prompt:** "and issue 56". The AI explained that the recovery criterion is met but "99.5% in each calendar month of
production" cannot be shown before the delivery. It offered two options: comment and leave the issue open, or have
the team amend the criterion. The answer was: "do option 2".

**Effect:**
- `Structure.md` §4.4 and TD-09 (new): availability is measured over the production period, from 2026-12-08 to the
  delivery, with the existing recording rule.
- The RNF-10 and TD-05 rows point to TD-09.
- TD-09 is marked **to be confirmed by the team** in PR #114.
- **Confirmed:** @hramos08 approved PR #114 ("Helder approved, so give the other description, closing it").
  `Structure.md` §4.4 now says confirmed.
- **Value:** production availability was read on the production VM at 23:46 UTC. `metro:consultation_availability:30d`
  was 1 (100%) against the 99.5% target. 013 T015 is ticked.
- **Issue:** PR #114 now closes #56.

**Human review and intervention:** @rodrigomanao chose the option. @hramos08 (owner of #56) and the team confirm it by
approving PR #114.

## Adding a new entry

For future work, add a section with a stable identifier (`PR-YYYY-MM-DD-NN`) and include: **date used or recorded**, **text status** (verbatim or normalized), **tool/model when known**, **context provided**, **prompt**, **effect on artifacts**, and **human review/intervention**. If a prompt is reconstructed later, state that explicitly; do not present it as a verbatim transcript.
