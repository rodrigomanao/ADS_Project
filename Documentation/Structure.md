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
| RNF-09 | **Performance**: the main operations must respond within acceptable times. | Under normal load of 10 concurrent users for 15 minutes, at least 95% of consultations respond in under 2 seconds and at least 95% of ticket validations respond in under 1 second. |
| RNF-10 | **Availability**: critical features must remain available during temporary failures. | Passenger consultation availability is at least 99.5% in each calendar month of production, measured by monitoring; after a simulated failure is introduced, the affected service recovers within 15 minutes. For this project the monthly measure is replaced by the production period up to the final delivery (TD-09, §4.4). |
| RNF-11 | **Security**: data, credentials, and sensitive configuration must be protected. | Secrets are not stored in source code, access is controlled by profile, and security tests are performed. |
| RNF-12 | **Testability and quality**: the system must be validated automatically. | Unit, integration, system/end-to-end, and failure tests exist, together with static analysis. |
| RNF-13 | **Deployability**: components must be packaged and deployed automatically. | Components are containerized, artifacts are versioned, and deployment is performed by the CI/CDE/CD pipeline (continuous integration, delivery, and deployment). |
| RNF-14 | **Reproducibility**: environments must be recreatable in a consistent way. | Infrastructure and configuration are versioned, and separate development and production environments exist. |
| RNF-15 | **Deployment recovery**: failed deployments must be detected and recoverable. | Post-deployment validations and rollback or equivalent recovery mechanisms exist. |
| RNF-16 | **Maintainability and evolvability**: changes to one component must minimize the impact on the others. | Responsibilities are delimited, interfaces are documented, and components can evolve independently. |
| RNF-17 | **Traceability**: it must be possible to relate requirements, code, tests, artifacts, and deployed versions. | Each deployed version can be linked to the code, the generated artifacts, and the test results. |
| RNF-18 | **Usability**: the web application must let passengers use the main features clearly. | The consultation, ticket purchase, and subscription management flows are understandable and show appropriate error messages. |

## 4. Ambiguities, Gaps, and Decisions Needed

The project statement does not answer the questions below. **None of the possible answers is treated as a confirmed requirement.** The team must record the answer, source, and date of each decision. All eight questions were answered on 2026-11-24 (section 4.1).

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

### 4.1 Decisions of 2026-11-24

**Source:** team decision of 2026-11-24. The student delegated the choice of Q-01 to Q-06 and of
TD-01 to TD-07 (team decisions) to an AI agent with the instruction "keep it simple", and approved the result; Q-07
(production) and Q-08 were answered by the student directly. These are team decisions, not
requirements of the project statement. Prices, capacities and other values below are fictitious
demonstration data that staff can change (RF-18), except for the network and timetable data covered by
the amended Q-08 decision in §4.2.

| ID | Decision | Impact |
|---|---|---|
| Q-01 | Two ticket types. **Single ticket:** one journey; consumed by its first successful validation; expires 30 days after purchase if unused; no transfers. **24-hour pass:** unlimited journeys for 24 hours from its first successful validation. A ticket is `ACTIVE` until used up or expired, then `USED` or `EXPIRED`. | RF-08 to RF-11: covers type, state, previous validations and time. |
| Q-02 | A validation attempt carries `ticketId`, `tripId` (scheduled trip of the service day), `stopId` and a client-generated `validationRequestId` (UUID); the time is set by the server. The same `validationRequestId` always returns the first result and is recorded once. A ticket already validated on the same trip is rejected (`ALREADY_VALIDATED_ON_TRIP`). Attempts are made from a simple validator page in the web application, standing in for the on-board device. | RF-10, RF-11, RNF-05: idempotency key and audit data defined. |
| Q-03 | In-app notifications only: the notification service stores them and the web application shows an inbox with read/unread state. No email or push; no delivery confirmation beyond "read". | RF-17; replaces "email via SMTP and push" in `tech-stack.md`. |
| Q-04 | **Delay:** expected times of the affected trips are shown with the delay added, next to the scheduled times. **Cancellation:** the trip stays in the timetable marked "Cancelled". **Diversion:** the affected stops are marked "Not served" for the trip, line or period, with the operator's text notice; no new route is computed. A disruption on a stop marks it "Not served" for its period. | RF-05 to RF-07: one display rule per disruption type. |
| Q-05 | Two profiles: **passenger** and **staff**. Every staff member may perform every operations task (network, timetables, disruptions, ticket types, validation activity, occupancy). Staff accounts are created by seed data, not by self-registration. | RNF-11 access by profile; no finer operator roles. |
| Q-06 | Timetable changes apply only to service days after the change; trips of the current day keep their timetable, and same-day changes are made as disruptions. Previous timetable versions are kept. A change publishes `ScheduleChanged`, which notifies subscribers of the affected lines, stops and trips. | RF-18, RF-20, RNF-07. |
| Q-07 | **Resolved.** Development: DEI VM `manao-vm01` (see `Pipeline.md` §8). Production: a separate DEI VM, private address `10.17.0.243`, provided on 2026-11-24. Its access credentials are not stored in the repository. | RNF-14: separate development and production environments. |
| Q-08 | **Original decision, superseded on 2026-11-30.** Fictitious demonstration data: a small network of invented lines, stops, timetables and trips, delivered as seed data with the migrations. | Original decision; see §4.2 for the amended source and scope. |
| Q-08 (proposal from 2026-11-29, superseded on 2026-11-30) | The network seed (feature 001, migration `V3`) uses the three lines and stop names of the Metro Mondego network diagram supplied by @rodrigomanao: República – Serpins, Coimbra-B – Serpins, Coimbra-B – República (36 stops; Alto de São João left out because the diagram shows it under construction and the model has no stop status). The proposal retained fictitious timetables. | Incorporated into the 2026-11-30 decision in §4.2; the official timetable source and day/direction scope are now recorded there. |
| TD-01 | **Accounts:** `core` owns passenger and staff accounts and login, and issues a signed JWT with the user id and profile. `ticketing` and `notification` verify the token locally with `core`'s public key, so they keep working when `core` is down. | Account owner for 005; no synchronous call per request. |
| TD-02 | **Shared database:** one PostgreSQL database with one schema per service (`core`, `ticketing`, `notification`). Flyway runs per service on its own schema. All services use the same database credentials (`DEV_DB_PASSWORD` in development), as in the 2026-11-10 rationale; the table-ownership rule is enforced by review, not by database rights. | Closes the item pending in `tech-stack.md`. |
| TD-03 | **Purchase:** no payment simulation. A purchase is confirmed immediately and records the price paid; the request carries an idempotency key so a retry never creates a second ticket. | RF-09, RNF-05; no payment component. |
| TD-04 | **Occupancy:** the occupancy of a trip is the number of successful validations on it (boardings only; the system has no alighting data, which is recorded as a limitation). Each trip has a capacity (fictitious default: 80). Staff see the numbers; passengers see a level: Low (under 50%), Medium (50 to 85%), High (over 85%). | RF-13, RF-14: rule for passengers defined. |
| TD-05 | **Targets:** under normal load (10 concurrent users for 15 minutes), 95% of consultations answer in under 2 s and 95% of validations in under 1 s (RNF-09). Passenger consultation availability is at least 99.5% in each calendar month of production, measured by monitoring; after a simulated failure is introduced, the affected service recovers within 15 minutes (RNF-10). The availability period was amended by TD-09 (§4.4). | Measurable targets for 012 and 013. |
| TD-06 | **History (RF-21, RNF-07):** keep, without deletion during the project, validations, ticket state changes, disruptions and their changes, timetable versions, subscriptions and notifications. Staff can consult them; passengers see their own tickets, validations and notifications. | Scope of 011. |
| TD-07 | RF-05 and RF-19 describe the same requirement and are treated as one; both identifiers stay valid and are cited together. | Avoids duplicate work in 004. |

### 4.2 Decision of 2026-11-30

**Source:** Team decision reported by @hramos08 on 2026-11-30. This changes Q-08; it is a team decision, not a requirement of the project statement.

| ID | Decision | Impact |
|---|---|---|
| Q-08 | **Resolved; supersedes the 2026-11-24 answer and 2026-11-29 proposal.** Use the three real Metro Mondego lines República–Serpins, Coimbra-B–Serpins, and Coimbra-B–República. Use the operator's official timetable publications for weekdays, Saturdays, Sundays/holidays, and both directions. The sources are the [official travel schedules page](https://www.metromondego.pt/pt/viajar#schedules), the [suburban section timetable](https://files.metromondego.pt/metro-mondego/1794840984_hkfcW5SYrxSdYMnBtTId), and the [urban section timetable and frequencies](https://files.metromondego.pt/metro-mondego/1794841061_0fAmyT1SG9YSoT8AY8At). | Replaces fictitious network and timetable data for features 001 and 003. The team also superseded feature 001's A-01 on 2026-11-30, approving one stop sequence per published direction. Feature 003 plans the data/API extension; exact source-row mapping and the initial effective service date must be confirmed before import. |

### 4.3 Decision of 2026-12-07, amended 2026-12-08

**Source:** decision of @hramos08 on 2026-12-07, taken after an AI-assisted security review (`Registo-de-Prompts.md`, PR-2026-12-07-01 "Security review") and built in PR #105; amended by @rodrigomanao in PR #107 (013, merged 2026-12-08) after browsing and the RNF-09 load test on the development VM. Both pull requests were reviewed and merged. It is a team decision, not a requirement of the project statement. The limits are a starting point and may be changed by the team.

| ID | Decision | Impact |
|---|---|---|
| TD-08 | **Rate limiting (RNF-11):** the API gateway (Nginx, `infra/dev/gateway/nginx.conf`) limits requests per client IP address, on its HTTPS server (port 443; port 80 only answers `/gateway/health` and redirects to HTTPS). **Sign-in** (`POST /api/session`) and **registration** (`POST /register`): 5 per minute. **Prefetches** (pages Next.js fetches ahead for the links on screen, header `Next-Router-Prefetch: 1`): 300 per minute, apart from the general limit (2026-12-08: one person browsing got 429 on 115 of 228 requests under the general limit alone). **Every other request:** 60 per minute. Next.js build files (`/_next/static/`) are not counted. Above a limit the gateway answers `429` with a JSON `message` and `Retry-After: 60`. `core` is published only on the host's loopback (`127.0.0.1:8080`), so browsers cannot reach it without passing through the gateway. The services themselves have no per-account limit. A change to `nginx.conf` recreates the gateway on deployment (`GATEWAY_CONFIG_HASH`; before PR #107 the limits of #105 had not reached the VMs). | Every feature: browser traffic is limited at the gateway, not in each service; a new public entry point must go through the gateway. The RNF-09 load test (`tests/performance/`, TD-05) runs from one IP through the gateway and keeps the run at about 50 requests a minute, under the general limit; a 429 fails it. Its passing run of 2026-12-08 was made before the limits were active on the development VM (`tests/performance/README.md`). |

### 4.4 Decision of 2026-12-08 (to be confirmed by the team)

**Source:**
- Proposed by @rodrigomanao on 2026-12-08, in PR #114, after the 012 tests on the development VM. It is recorded in
  `Registo-de-Prompts.md`, PR-2026-12-08-13.
- Issue #56 (RNF-10) belongs to @hramos08. The decision holds once the team approves PR #114. Until then it is a
  proposal.
- It is a team decision, not a change to the project statement.

**Why:**
- TD-05 asks for 99.5% availability "in each calendar month of production".
- Production has run with monitoring since 2026-12-08, and the final delivery is 2026-12-11.
- So no full calendar month of production exists within the project, and the criterion could never be checked.

| ID | Decision | Impact |
|---|---|---|
| TD-09 | **Availability period (RNF-10, amends TD-05).** Passenger consultation availability is at least **99.5% over the production period, from the start of production monitoring (2026-12-08) to the final delivery**. It is measured by the monitoring of 013: the recording rule `metro:consultation_availability:30d` (`infra/dev/monitoring/rules.yml`), on the production Prometheus, read in the Grafana *Services* dashboard. That rule averages over 30 days, so while production is younger than 30 days it covers the whole period. The 15-minute recovery after a simulated failure is unchanged. The monthly target stays the operating target after the delivery. | 013 records the value before the delivery. #56 (RNF-10) can close once it is recorded. The report states that the period was shortened and why. |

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
