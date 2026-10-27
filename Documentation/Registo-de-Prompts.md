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

## Adding a new entry

For future work, add a section with a stable identifier (`PR-YYYY-MM-DD-NN`) and include: **date used or recorded**, **text status** (verbatim or normalized), **tool/model when known**, **context provided**, **prompt**, **effect on artifacts**, and **human review/intervention**. If a prompt is reconstructed later, state that explicitly; do not present it as a verbatim transcript.
