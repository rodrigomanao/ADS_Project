# MetroIsJustABus — Initial Requirements Specification

**Version:** 0.2
**Date:** 29 September 2026
**Source:** `...\ADS_Project\documentation\Automated_Software_Development_Project_Complete.v1.0.pdf`, version 1.0, 29 September 2026.
**Scope:** initial analysis for the 27 October requirements milestone. Only the project statement cited above was analyzed; no additional stakeholder accounts were provided.

## 1. Purpose and Stakeholders

The system supports an urban bus network. **Passengers** consult the network and service, buy and use tickets, follow relevant information, and receive notifications. **Operations staff** maintain network and timetable information, manage disruptions and ticket-related information, and consult activity and occupancy. The **development team** must deliver and operate a distributed system and demonstrate, with evidence, how it used and validated AI throughout the project.

## 2. Functional Requirements

| ID | Initial requirement | Source in the project statement | Initial verification criterion |
|---|---|---|---|
| RF-01 | Passengers must be able to consult the network, lines, and stops. | Technical Description, p. 7 | A consultation displays lines and their stops. |
| RF-02 | Each line must present the ordered sequence of its stops. | Technical Description, p. 7 | The displayed order matches the configured order. |
| RF-03 | Passengers must be able to consult timetables and scheduled trips, including expected times at each stop. | Technical Description, p. 7 | A line can be selected and its trips and stop times identified. |
| RF-04 | The system must support timetable variations by day of the week or other operating conditions. | Technical Description, p. 7 | Consultations under different conditions return the applicable timetable. |
| RF-05 | Operations staff must be able to record and manage disruptions, including delays, cancellations, and diversions. | Technical Description, p. 7 | A created or changed disruption becomes available for consultation. |
| RF-06 | Disruptions must be able to affect lines, stops, specific trips, or operating periods. | Technical Description, p. 7 | A disruption is associated with its configured scope. |
| RF-07 | Information shown to passengers must reflect known changes to normal operation. | Technical Description, p. 7 | An affected trip displays the relevant notice and status. |
| RF-08 | The system must represent different ticket types with price, validity, conditions of use, and/or the number of permitted trips. | Technical Description, p. 7 | The applicable characteristics of each type can be consulted. |
| RF-09 | Passengers must be able to buy tickets and consult the tickets in their account. | Technical Description, p. 7 | A purchased ticket appears in the correct account. |
| RF-10 | The system must evaluate ticket validity when use is attempted, considering type, status, previous validations, and time where applicable. | Technical Description, p. 7 | Valid and invalid cases produce distinct, justifiable decisions. |
| RF-11 | The system must record successful ticket validations. | Technical Description, p. 7 | An accepted validation appears in the history; a rejected one does not count as successful use. |
| RF-12 | Operations staff must be able to consult ticket usage and validation activity. | Technical Description, p. 7 | An operator can consult usage and validation records. |
| RF-13 | The system must track occupancy and available capacity for scheduled trips, considering passenger activity, including validations where applicable. | Technical Description, p. 7 | A trip's occupancy/capacity can be consulted and is updated by the defined events. |
| RF-14 | Operations staff must be able to consult occupancy/capacity information; passengers must receive it where appropriate. | Technical Description, p. 7 | Operators see the data; the rule for exposing it to passengers is documented. |
| RF-15 | Passengers must be able to create an account. | Technical Description, p. 7 | An account can be created with the defined data. |
| RF-16 | Passengers must be able to subscribe to lines, stops, or trips, manage those subscriptions, and control notification preferences. | Technical Description, p. 7 | A subscription and a preference can be created, consulted, and changed. |
| RF-17 | When a relevant change occurs, the system must identify affected passengers and notify them according to their subscriptions and preferences. | Technical Description, p. 7 | Only subscribers within the affected scope receive the intended notification. |
| RF-18 | Operations staff must be able to maintain network and timetable information and manage ticket-related information. | Technical Description, p. 7 | Authorized maintenance operations are reflected in consultations. |
| RF-19 | Operations staff must be able to record and manage disruptions. | Technical Description, p. 7 | A disruption can be created and managed. |
| RF-20 | Changes made by operations staff must be reflected in information consumed by passengers and, when relevant, trigger notifications. | Technical Description, p. 7 | A change propagates to consultations and the applicable notification flow. |
| RF-21 | **Candidate requirement:** retain the activity and operations history the team considers necessary. The statement notes that this history may matter but does not define its scope. | Technical Description, pp. 7–8 | Define which historical data is needed and verify its retrieval. |

## 3. Non-Functional Requirements and Architectural Constraints

| ID | Requirement | Acceptance criterion |
|---|---|---|
| RNF-01 | **Distributed architecture**: the system must consist of independent, separately deployable components. | It includes a web application, a main backend, supporting services, and an independent notification component. |
| RNF-02 | **Interoperability**: components must communicate through explicitly defined interfaces. | Synchronous APIs and asynchronous message- or event-based communication are used, with documented formats. |
| RNF-03 | **Partial failure tolerance**: the failure of one component must not make unrelated features unavailable. | Notification unavailability does not prevent consulting lines, stops, timetables, or tickets. |
| RNF-04 | **Communication resilience**: the system must handle timeouts, temporary unavailability, and communication failures. | Timeouts, controlled retries, explicit error handling, and recovery mechanisms exist. |
| RNF-05 | **Idempotency and duplicate prevention**: operations must not produce duplicate effects after retries. | A communication failure does not produce two tickets, two validations, or duplicate notifications. |
| RNF-06 | **Data consistency**: operations involving several components must preserve system consistency. | Synchronization, confirmation, compensation, or event-processing mechanisms exist. |
| RNF-07 | **Integrity and history**: relevant changes must be preserved for later consultation. | Histories of validations, changes, disruptions, subscriptions, and notifications are kept. |
| RNF-08 | **Observability**: the system must allow its operation to be monitored and failures diagnosed. | Appropriate logs, metrics, and monitoring mechanisms exist. |
| RNF-09 | **Performance**: the main operations must respond within acceptable times. | The team must define quantitative targets, for example consultations in under 2 seconds and validations in under 1 second under normal load. |
| RNF-10 | **Availability**: critical features must remain available during temporary failures. | An availability target must be defined, for example 99.5%, and recovery after failures demonstrated. |
| RNF-11 | **Security**: data, credentials, and sensitive configuration must be protected. | Secrets are not stored in source code, access is controlled by profile, and security tests are performed. |
| RNF-12 | **Testability and quality**: the system must be validated automatically. | Unit, integration, system/end-to-end, and failure tests exist, together with static analysis. |
| RNF-13 | **Deployability**: components must be packaged and deployed automatically. | Components are containerized, artifacts are versioned, and deployment is performed by the CI/CDE/CD pipeline (continuous integration, delivery, and deployment). |
| RNF-14 | **Reproducibility**: environments must be recreatable in a consistent way. | Infrastructure and configuration are versioned, and separate development and production environments exist. |
| RNF-15 | **Deployment recovery**: failed deployments must be detected and recoverable. | Post-deployment validations and rollback or equivalent recovery mechanisms exist. |
| RNF-16 | **Maintainability and evolvability**: changes to one component must minimize the impact on the others. | Responsibilities are delimited, interfaces are documented, and components can evolve independently. |
| RNF-17 | **Traceability**: it must be possible to relate requirements, code, tests, artifacts, and deployed versions. | Each deployed version can be linked to the code, the generated artifacts, and the test results. |
| RNF-18 | **Usability**: the web application must let passengers use the main features clearly. | The consultation, ticket purchase, and subscription management flows are understandable and show appropriate error messages. |

## 4. Ambiguities, Gaps, and Decisions Needed

The project statement does not answer the questions below. **None of the possible answers is treated as a confirmed requirement.** The team must record the answer, source, and date of each decision.

| ID | Question to clarify | Consequence if left open | Priority |
|---|---|---|---|
| Q-01 | What are the exact rules for each ticket type: start of validity, expiration, transfers, and trip consumption? | RF-08 through RF-11 cannot be fully specified. | High |
| Q-02 | Which data identify a validation attempt: ticket, trip, stop, time, and unique operation identifier? | Affects duplicate control and auditing. | High |
| Q-03 | Which notification channel is required or accepted: web application, email, or another? Is delivery confirmation required? | Affects architecture and RF-17 test criteria. | High |
| Q-04 | What is the precise effect of a diversion or cancellation on displayed timetables and stops? | Affects RF-05 through RF-07 and consultation consistency. | High |
| Q-05 | Are there distinct operator roles, and which operations may each perform? | Affects authorization and operational interfaces. | Medium |
| Q-06 | What rules apply when changing timetables and trips already in progress or previously consulted? | Affects versioning, history, and notifications. | Medium |
| Q-07 | Which infrastructure and resources are available for the environments, self-hosted runner, and production? | Affects deployment planning and costs. | High |
| Q-08 | May official initial network and timetable data be imported, or must demonstration data be created? | Affects testing, preparation, and demonstration. | Medium |

## 5. Initial Component Breakdown

1. **Passenger web application:** consultations, account, tickets, subscriptions, and notices.
2. **Central backend:** network information, timetables, trips, and coordination of information shown to passengers; explicit API for the web application.
3. **Ticketing/validation component:** ticket information, purchasing, validations, and history.
4. **Notification component:** subscriptions, recipient selection, and delivery; notification must cross an independent application boundary.
5. **Persistence and infrastructure:** storage of required data, asynchronous mechanism, observability, and pipeline.

## 6. Record of AI Use in This Version

| Field | Record |
|---|---|
| Delegated task | Initial extraction and organization of requirements, constraints, gaps, and candidate components from the project-statement PDF. |
| Tool | Codex assistant → GPT-SOL6.0 |
| Input | Version 1.0 of the project statement supplied by the user; request to carry out the project's first step. |
| Output | This document, version 0.1. |
| Verification performed | Read the text of all 10 pages and compared the entries with the relevant sections of the statement. No system tests were run. |
| Human review | Team and, where needed, instructors/stakeholders. |
