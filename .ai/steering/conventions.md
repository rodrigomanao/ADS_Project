# Conventions — MetroIsJustABus

**Scope:** project-wide rules for specifications, code, interfaces, tests, and operations. This file does not select a technology stack or approve a component breakdown. The requirements baseline is [`Documentation/Structure.md`](../../Documentation/Structure.md), version 0.2, pending team review.

## Specifications and traceability

- Write project documentation in English, including functional specifications, `.ai/` files, and the project-wide prompt log (`Documentation/Registo-de-Prompts.md`). Keep technical names and contract identifiers stable when explanatory text changes.
- Use the existing `RF-xx`, `RNF-xx`, and `Q-xx` identifiers from `Structure.md`. Never reuse an identifier for a different meaning; record changes and their source.
- For each feature, link requirements to acceptance criteria, design decisions, tasks, tests, and verification evidence. Refer to the identifiers in the relevant artifacts and tests.
- Distinguish a **requirement from the assignment**, an **interpretation**, an **assumption**, and an **approved decision**. Close a `Q-xx` item only with an answer, source, date, and impact on affected requirements. Do not turn examples or hypotheses in `Structure.md` into mandatory requirements.
- Put rules that apply across the project in this file; keep feature-specific behavior, exceptions, and acceptance criteria under `.ai/sdd/specs/<feature>/` in the Spec Kit workflow. If a convention conflicts with an approved specification, update the artifacts explicitly before implementation.

## Code and boundaries

- Organize code by responsibility and separate input/output handling, business rules, and persistence. Ticket validation, timetables, disruptions, and occupancy rules must be testable without starting a user interface or external service.
- Use names drawn from the domain vocabulary, with the same meaning across contracts, code, and documentation. Avoid ambiguous abbreviations; follow the chosen language's idiomatic naming conventions for files, types, and functions.
- Validate incoming data at every application boundary. Do not rely only on validation in the passenger interface; check identity and authorization in the service that performs the operation.
- All services share one PostgreSQL database (team decision, 2026-11-10; see `tech-stack.md`). Each table has a single owning service identified in the design; only the owner writes to it, and other components use the owner's documented API or events instead of reading or writing its tables directly.
- Keep environment-specific configuration outside the code. Do not commit credentials, tokens, or personal data in examples, error messages, or diagnostic logs.

## APIs and events

- Document each public operation's input, output, authentication/authorization, errors, and examples. Version contracts when a change breaks consumers; keep documentation and implementation in sync.
- For HTTP interfaces, use consistent resource names and appropriate methods and status codes. Return structured errors with a stable code, a readable message, and a correlation identifier; do not expose internal details to clients.
- For events, document the name, version, producer, consumers, unique identifier, timestamp, required fields, and delivery semantics. Identify the entity and the change without requiring direct access to the producer's persistence.
- Operations that may be repeated, especially ticket purchase and validation, must define an idempotency key or equivalent mechanism and the result of duplicate requests. Specify this rule in the feature specification before implementing it.
- Define timeouts, retry policies, and behavior during unavailability for each interaction. Distinguish transient failures from business errors; avoid indefinite retries and avoid blocking features that do not require the failing component.

## Data and evolution

- Define each feature's data owner, invariants, states, and transitions in its design before creating storage or messages.
- Record timestamps with an explicit time zone and display timetables in the network's context. Document scheduled times separately from times changed by disruptions.
- Treat schema changes as versioned migrations. Once a migration has been applied in a shared environment, create a new migration rather than editing it.
- Do not invent retention policies, payment rules, occupancy calculations, or notification channels. Check the current open questions in `Structure.md` and record any additional team decisions with their rationale.

## Verification and delivery

- Write automated tests for business rules and contracts between components, and system tests for the main passenger and operator journeys. Cover failures, timeouts, retries, duplicates, and recovery in distributed flows.
- Link each test to the requirements it verifies and record execution results. Do not declare a requirement complete merely because code or an unexecuted test exists.
- Before integrating a change, run the applicable formatting/static analysis, tests, and build checks. Preserve evidence linking the code version, produced artifact, and deployed version.
- Maintain the project-wide prompt log in `Documentation/Registo-de-Prompts.md`. For each AI-assisted task, record the date, prompt, context, resulting artifacts and effect, tool/model when known, and human verification. Clearly label retrospectively normalized prompts; never present them as verbatim submissions. Team review remains necessary for AI-generated decisions and results.

**Evolution:** review these conventions when the team approves the stack, contracts, and outstanding decisions. Specific languages, tools, libraries, and versions belong in `.ai/steering/tech-stack.md`.
