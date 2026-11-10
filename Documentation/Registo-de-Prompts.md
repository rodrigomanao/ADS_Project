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

**Effect:** Created [spec.md](../specs/001-consulta-paragens-ordenadas/spec.md) and retained the [initial draft](../specs/001-consulta-paragens-ordenadas/drafts/pre-migration-requirements.md). A-01 was identified as an assumption and D-01 as a proposed interaction.

**Human review and intervention:** The user selected RF-02, chose the Spec Kit workflow from `MoreiraBranch`, and specified the assumption that lines have no variants. The initial request for European Portuguese documentation was later superseded by a request for English project files. Final team approval of A-01 and D-01 is still pending.

### PR-2026-10-27-02 — Produce the preliminary plan

- **Date recorded:** 2026-10-27
- **Tool:** Codex with GitHub Spec Kit 1.0.12 project structure; exact model not confirmed
- **Context:** [spec.md](../specs/001-consulta-paragens-ordenadas/spec.md), `Documentation/Structure.md`, `.ai/steering/`, and the PL6 exercise sheet

**Prompt:**

> Produce a preliminary technical plan for RF-02 only. Identify the components involved, the data needed to preserve stop order, the interaction between the user interface and the central service, relevant failure cases, and outstanding decisions. Use the structure and technologies proposed in the project's context files, identifying them as technical choices. Do not involve components that have no role in this consultation, and do not implement code.

**Effect:** Created [plan.md](../specs/001-consulta-paragens-ordenadas/plan.md), covering the `core` service's responsibility, the association between a line, a stop, and its position, the interaction with the web application, and open questions Q-01 and Q-02.

**Human review and intervention:** The plan was checked against RF-02, RNF-07, and the project context files. The source of the network data and the exact API contract are still undecided.

### PR-2026-10-27-03 — Break down the work for PL7

- **Date recorded:** 2026-10-27
- **Text status:** retrospectively normalized prompt
- **Tool:** Codex with GitHub Spec Kit 1.0.12 project structure; exact model not confirmed
- **Context:** [spec.md](../specs/001-consulta-paragens-ordenadas/spec.md), [plan.md](../specs/001-consulta-paragens-ordenadas/plan.md), and the PL6 exercise sheet

**Prompt:**

> Break RF-02 down into implementation and validation tasks for PL7. Give each task an identifier, repository area, dependencies, covered requirements, and an observable completion condition. Include tests derived from the acceptance scenarios. Mark tasks blocked by pending decisions. During PL6, limit the work to planning: do not carry out the tasks or run tests for the feature.

**Effect:** Created [tasks.md](../specs/001-consulta-paragens-ordenadas/tasks.md), with T001–T010, dependencies, and coverage of FR-001/FR-002 and SC-001/SC-002.

**Human review and intervention:** The tasks were compared with the specification and plan. A-01 and D-01 still need confirmation before implementation.

### PR-2026-10-27-04 — Review and trace the specification

- **Date recorded:** 2026-10-27
- **Tool:** Codex with GitHub Spec Kit 1.0.12 project structure; exact model not confirmed
- **Context:** official project statement, PL6 exercise sheet, `.ai/steering/` files, [spec.md](../specs/001-consulta-paragens-ordenadas/spec.md), [plan.md](../specs/001-consulta-paragens-ordenadas/plan.md), and [tasks.md](../specs/001-consulta-paragens-ordenadas/tasks.md)

**Prompt:**

> Review the consistency of the RF-02 artifacts. Identify requirements without a source, ambiguities, scenarios that are difficult to test, design gaps, and tasks without traceability. For each relevant finding, record the decision and its justification. Build a matrix linking each source or assumption to a requirement, design element, task, and acceptance criterion. Derive three test scenarios for FR-001 without adding new rules. Record how AI was used and distinguish matters that still require human approval.

**Effect:** Created [review.md](../specs/001-consulta-paragens-ordenadas/review.md), with findings, decisions, a traceability matrix, and a testability challenge.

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

**Effect:** Replaced database-per-service with one shared PostgreSQL database in [tech-stack.md](../.ai/steering/tech-stack.md) (new section "Why one shared database?" with the accepted trade-offs) and [conventions.md](../.ai/steering/conventions.md) (single owning service per table). Updated the storage row in the RF-02 [plan.md](../specs/001-consulta-paragens-ordenadas/plan.md).

**Human review and intervention:** The decision was made by the team; the rationale written in tech-stack.md (less infrastructure, cross-table transactions) was proposed by the AI and must be confirmed. Schema separation and per-service credentials are still undecided.

## Adding a new entry

For future work, add a section with a stable identifier (`PR-YYYY-MM-DD-NN`) and include: **date used or recorded**, **text status** (verbatim or normalized), **tool/model when known**, **context provided**, **prompt**, **effect on artifacts**, and **human review/intervention**. If a prompt is reconstructed later, state that explicitly; do not present it as a verbatim transcript.
