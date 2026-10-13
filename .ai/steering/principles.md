# Engineering Principles - MetroIsJustABus

These principles guide requirements, design, implementation, verification, deployment, and operation of MetroIsJustABus. They reflect the course project brief and apply to both human and AI-assisted work.

## 1. Keep requirements explicit and traceable

- Identify functional and non-functional requirements from stakeholder needs; document ambiguities, assumptions, constraints, and decisions instead of leaving them implicit.
- Keep a clear path from each requirement to the relevant domain or architecture model, component/interface, implementation work, and verification evidence.
- When requirements change, update the affected models, contracts, tests, and documentation together.

## 2. Model the bus-service domain faithfully

- Represent the relationships between lines, their ordered stops, schedules, scheduled trips, delays and other disruptions, tickets, ticket validations, occupancy/capacity, passenger accounts, subscriptions, and notifications explicitly.
- Preserve the distinction between planned service and actual trip or disruption information, and between ticket acquisition and ticket validation.
- Make ticket validity and occupancy behavior testable against the applicable ticket state, validation history, trip state, and capacity rules.

## 3. Build a genuinely distributed system

- The solution must include a passenger-facing web application, a core backend for MetroIsJustABus information and functionality, at least one independently deployable supporting backend component or service, and notification capability across an application boundary.
- Give each component a clear responsibility and define how it communicates with the others using explicit APIs, messages, or events.
- Choose and justify service boundaries. A single backend application exposed through a REST API does not satisfy the distributed-system requirement.

## 4. Make component interactions reliable

- Specify and validate interface contracts, data formats, and failure behavior at component boundaries.
- Design cross-component operations to handle retries and duplicate messages safely, and maintain consistency when work spans multiple components.
- Verify integrations between independently deployed components, not only the behavior of each component in isolation.

## 5. Contain failures and preserve useful service

- A temporary failure in one component must not make unrelated capabilities unavailable when they can continue to operate safely.
- In particular, notification failures must not prevent passengers from accessing lines, stops, or schedules; schedule failures must not disable unrelated functions.
- Prevent retries or partial failures from causing unintended effects, such as duplicate ticket purchases, duplicate validations, or repeated notifications. Make degraded or failed operations clear to passengers and operational staff.

## 6. Verify behavior at every relevant level

- Maintain automated unit, integration, system, and end-to-end tests, alongside automated code-quality and static-analysis checks.
- Cover requirements, component contracts, cross-service interactions, state changes, normal operation, concurrency, failure, and recovery scenarios.
- Treat generated code, tests, models, and other AI-produced artifacts as unverified until reviewed and supported by appropriate test or validation evidence.

## 7. Make delivery repeatable and auditable

- Keep application and infrastructure configuration version controlled, and containerize application components and supporting services.
- Use CI/CD to build and test the system, apply quality gates, produce versioned deployable artifacts, and deploy to development and production environments.
- Preserve traceability between source changes, generated artifacts, test results, approvals, and deployed versions. Use appropriate approval gates before production deployment.

## 8. Design for operation, not just demonstration

- Plan for persistent data, configuration, secrets, networks, and service dependencies as part of the deployed system.
- Monitor component and system health, retain useful operational logs, and provide a defined way to validate deployments and recover from unsuccessful ones.
- Keep relevant operational history, including trip disruptions and ticket validations, so passenger-facing and staff-facing views can reflect service state.

## 9. Protect passenger and operational data

- Validate inputs and enforce appropriate access boundaries for passenger and operational capabilities.
- Keep secrets out of source code and logs, and handle account, ticket, and validation information deliberately.
- Ensure that reliability measures such as retries and logging do not expose data or create unauthorized or duplicate operations.

## 10. Use AI agents deliberately and accountably

- Use LLMs and agents throughout the development lifecycle where they add value, including requirements analysis, design, implementation, testing, integration, and deployment.
- Provide agents with the project context, tools, and constraints needed for their assigned tasks; keep human review and verification proportional to the impact of the change.
- Trace meaningful AI-assisted work: tasks delegated, relevant context or configuration, human interventions, validation performed, and resulting defects or rework.
- Do not treat an agent's output or confidence as evidence that a requirement is satisfied.

## 11. Measure the engineering process as well as the product

- Collect evidence of system behavior and delivery quality, as well as AI/agent effectiveness, autonomy, human intervention, defects, rework, and verification or pipeline failures.
- Use test results, quality checks, deployment evidence, and operational observations to support conclusions about what worked, what did not, and why.
- Report limitations and failures honestly; do not claim success without evidence from the delivered system.

## 12. Prefer simple, maintainable decisions that meet the brief

- Choose understandable designs and tools, document consequential trade-offs, and avoid complexity that does not improve a stated requirement or engineering outcome.
- Simplicity must not remove required distributed components, weaken component boundaries, omit verification, or bypass operational and delivery requirements.
- Keep requirements, architecture, implementation, tests, deployment configuration, and documentation consistent as the system evolves.
