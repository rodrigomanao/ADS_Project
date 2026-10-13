# .ai/steering/product.md

# MetroIsJustABus — Product Vision

## Value Proposition
MetroIsJustABus is a distributed urban mobility platform that supports a city bus network and its passenger services. The system must help passengers access reliable journey information, operators manage the live network, and the business run a resilient service with clear operational visibility.

## The Problem We Solve
1. Passengers need a dependable way to consult routes, stops, schedules, and service conditions.
2. Network operators need to control timetable definitions, disruptions, ticket information, and occupancy data.
3. Ticket validation, travel authorization, and usage tracking must be consistent and auditable.
4. Service disruptions and schedule changes must be propagated quickly to affected users without causing confusion or stale information.
5. A modern bus service depends on multiple connected systems that must behave correctly even under failures, retries, and partial outages.

## Product Scope
This project is not a generic task tracker or enterprise project tool. It is a real transportation information and operations system with the following delivered capabilities:

- Passenger-facing web experience for route and timetable consultation
- Central operations for bus network and ticket data management
- Support services for ticket validation, notifications, and operational status propagation
- Event-driven communication between application components
- Resilient handling of communication failures, retries, and duplicate messages
- Monitoring and deployment pipelines that allow the system to operate reliably in a distributed environment

## Primary Users
1. Passengers
   - Search routes, stops, and departures
   - Buy and consult tickets
   - Validate tickets when boarding or using the service
   - Subscribe to notifications for relevant lines, stops, or journeys

2. Operational staff
   - Maintain timetable and network information
   - Create and manage disruptions such as delays, cancellations, and diversions
   - Manage ticket categories, validity conditions, and fare data
   - Consult validation records and occupancy information

3. Development and operations team
   - Deliver a distributed system with explicit interfaces and deployment boundaries
   - Operate CI/CD and monitoring pipelines
   - Validate AI-assisted engineering and production behavior using evidence

## Work to Be Realized
The system must be designed and implemented as a distributed set of interacting components, not as a single application.

### 1. Network and Service Information
- Model bus lines, ordered stops, trips, and timetable variations by day or operational conditions
- Expose the current network structure and scheduled journeys to passengers
- Reflect operational changes in the information displayed to users

### 2. Disruption and Operations Management
- Allow operational staff to register and update service interruptions and changes
- Support disruptions affecting lines, stops, journeys, or time windows
- Propagate known service changes to the passenger-facing information layer and notification flow

### 3. Ticketing and Validation
- Define ticket types with pricing, validity periods, conditions of use, and trip limits
- Allow passengers to purchase tickets and review their account history
- Validate the status and usability of a ticket at the moment of use
- Record successful validations and maintain usage data for operational analysis

### 4. Occupancy and Capacity Monitoring
- Track scheduled trip occupancy versus available capacity
- Consider validation activity and passenger demand as relevant signals
- Provide capacity information to operations staff and, where appropriate, to passengers

### 5. Accounts and Notification Subscriptions
- Support passenger account creation and profile management
- Let passengers subscribe to relevant lines, stops, or journeys
- Respect notification preferences and deliver alerts only to affected users

### 6. Integration and Reliability
- Define explicit APIs and event contracts between system components
- Use synchronous and asynchronous communication where appropriate
- Handle failures, timeouts, retries, duplicates, and partial service unavailability without breaking the overall system
- Preserve consistency across multi-component workflows

### 7. Deployment, Monitoring, and Quality Assurance
- Deliver the solution as a distributed system composed of independent services
- Containerize and deploy the platform to development and production infrastructure
- Automate integration, testing, quality checks, and release workflows through CI/CD
- Monitor the deployed system and validate behavior under normal and failure scenarios

## Out of Scope
This project is intentionally not a general-purpose project-management suite or communication platform. It does not target a broad multi-modal transit system with advanced analytics dashboards, enterprise planning tools, or chat-based collaboration. The objective is the reliable operation of a bus network information, ticketing, and disruption system.

## Success Criteria
The work will be considered successful when the team can demonstrate that:
- passengers can consult network, timetable, disruption, and ticket information reliably;
- operators can maintain the network and service data and observe capacity and validation activity;
- ticket validation and notifications behave correctly under normal and failure conditions;
- the distributed system is deployed and monitored in an operational environment;
- the engineering process demonstrates the effective and critical use of AI and agentic tools across requirements, design, implementation, testing, deployment, and analysis.

## Strategic Goal
The product must demonstrate an end-to-end, disciplined software engineering workflow: from requirements and architecture, through implementation and verification, to deployment and operational analysis. The real deliverable is not only a functioning bus system, but a proven AI-assisted engineering process capable of producing and validating a distributed, resilient software platform.