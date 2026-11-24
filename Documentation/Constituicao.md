# Constitution — MetroIsJustABus

**Status:** ratified by the team  
**Version:** 1.0.0 | **Ratified:** 2026-11-24 | **Last amended:** 2026-11-24

## Core Principles

### I. Traceable Requirements

Each requirement cites its source in the project statement or a team decision. Ambiguities and assumptions are recorded. Each feature must link requirement, design, task, code, test, and deployed version.

### II. Vertical Deliveries

Work is divided into verifiable passenger and operator journeys with acceptance criteria. A feature is complete only when it crosses the necessary boundaries, passes tests, and can be demonstrated in the deployed version.

### III. Distributed Boundaries and Contracts

The solution includes a passenger web application, a central backend, at least one independently deployed supporting backend, and notifications across an independent application boundary. APIs and events define data, responsibilities, errors, and versions. The final division is justified in the technical plan.

### IV. Failures, Consistency, and Repetition

Cross-component flows specify behavior under timeouts, unavailability, repeated requests, and duplicate messages. Ticket purchases, validations, and notifications must not produce unintended duplicate effects. Invariants and recovery are tested.

### V. Independent Verification of AI

LLMs and agents may assist throughout the project. Their outputs are reviewed against the project statement and verified through tests, analysis, and human inspection appropriate to the risk. AI-generated output is not considered correct solely because it was generated.

### VI. Continuous Integration and Delivery

The pipeline builds, tests, checks quality, produces versioned artifacts, and deploys to development. Promotion to production uses validation gates. Code, artifact, and deployed versions must be relatable.

### VII. Observable and Reproducible Operations

Development and production are separate environments. Infrastructure, configuration, dependencies, and persistent data are versioned or documented. Secrets do not enter the repository. Logs and metrics make failures detectable and diagnosable.

### VIII. Continuous Evidence and Shared Knowledge

The team records tasks, context given to agents, human intervention, validation, defects, rework, and effort during the work. All five members must understand and be able to defend the entire system.

## Constraints and Open Decisions

The version 1.0 project statement is the source of requirements. Technical options and team proposals are not presented as statement requirements. Ticketing, occupancy, and notification rules and quantitative targets must be clarified or assumed explicitly, with the risk recorded; the decisions of 2026-11-24 are in `Structure.md` §4.1. This constitution does not prescribe a language, framework, database, or infrastructure provider.

## Workflow

1. Specify scenarios, acceptance criteria, requirements, and open questions.
2. Clarify questions affecting behavior, data, or contracts.
3. Produce a technical plan and traceable tasks.
4. Check consistency among specification, plan, and tasks.
5. Implement and run component, integration, and system tests.
6. Validate the deployed version and record evidence.
7. Update documentation and traceability.

## Governance

Version 1.0.0 was ratified by the team on 2026-11-24 without changes to the principles of version 0.1.0. Later changes require a reason, impact on artifacts, and a recorded decision. Conflicts with the project statement are resolved in favor of the statement or referred to the instructors.
