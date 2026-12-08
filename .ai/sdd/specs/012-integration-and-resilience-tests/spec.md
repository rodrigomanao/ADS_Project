# Feature Specification: Integration and Resilience Tests

**Feature Branch**: `012-integration-and-resilience-tests` (proposed; the student creates it)

**Created**: 2026-12-08

**Status**: Built and run on the local stack on 2026-12-08. Not yet run on the development VM.

**Input**: `Documentation/Team-Plan.md` (012):
- end-to-end tests (Playwright) for consultation, purchase, validation and subscription (RNF-12, RNF-18);
- component-down tests: notification down, core consultation still works (RNF-03);
- retry and duplicate tests: no double ticket, validation or notification (RNF-04 to RNF-06);
- run against the development deployment, with the results recorded.

Also TD-05 (RNF-09, RNF-10) and the PR #107 load test (`tests/performance/`).

## Context

Each feature has its own unit and integration tests, and CI runs them on every pull request. 001 to 011 test their
own service against a real PostgreSQL and RabbitMQ (Testcontainers), and the web is tested with Vitest. The deployment
smoke test (010) reads four pages after each deployment.

What was missing is the system as a whole: the journeys a passenger makes across `web`, `core`, `ticketing` and
`notification` through the gateway, and what happens when one part fails or a request is sent again. 012 adds those
tests. It does not repeat the features' own tests; it points to them where they already prove a requirement.

## User Scenarios & Testing

### User Story 1 - The passenger's journeys work end to end (Priority: P1)

A test, acting as a passenger in a browser through the gateway:
- consults the network, a line and the timetables;
- registers, buys a single ticket and validates it;
- follows a line and receives a notification when staff record a delay on it.

**Why this priority**: RNF-12 (system and end-to-end tests) and RNF-18 (the main flows are understandable and show
appropriate error messages).

**Independent Test**: Run `npm run e2e -- e2e/passenger.spec.ts` against `make up`.

**Acceptance Scenarios**:

1. **Given** no account, **When** the home page, a line's stops and the timetables are opened, **Then** they show the
   network's data and never "temporarily unavailable". [FR-001]
2. **Given** a new email, **When** the passenger registers, **Then** they land on their account, named in the header.
   [FR-001]
3. **Given** a wrong password or an email already used, **When** the form is sent, **Then** a plain message says so,
   and the passenger stays on the form. [FR-002; RNF-18]
4. **Given** a signed-in passenger, **When** they buy one single ticket, **Then** the purchase is confirmed, and the
   ticket is listed as Active. [FR-001]
5. **Given** that ticket, **When** they validate it, **Then** "Ticket validated" is shown, and the ticket is no longer
   active nor offered for validation. [FR-001]
6. **Given** a passenger, **When** they follow a line, turn "Delays" off and on again (kept across a reload), and stop
   following, **Then** each change shows at once. [FR-001]
7. **Given** a passenger who follows a line, **When** staff record a delay on it, **Then** the notice reaches the
   passenger's inbox within a minute, and the test closes the disruption afterwards. [FR-001; RF-20]

---

### User Story 2 - One part failing does not take the rest down (Priority: P1)

**Why this priority**: RNF-03 (notification down, consultation works), RNF-04 (explicit error handling) and RNF-10
(recovery within 15 minutes).

**Independent Test**: Run `bash tests/resilience/resilience.sh R1 R2 R7` against `make up`.

**Acceptance Scenarios**:

1. **Given** `notification` is stopped, **When** passengers use the site, **Then**:
   - the home page, the timetables, a line, the tickets page, the network and the ticket types answer 200;
   - sign-in works;
   - the inbox page answers 200 and says it is temporarily unavailable. [FR-003; RNF-03]
2. **Given** `ticketing` is stopped, **When** the tickets page is opened, **Then** it answers 200, says "temporarily
   unavailable", and the consultation pages still answer. [FR-003; RNF-04]
3. **Given** `core`'s process ends, as in a crash, **When** Docker's restart policy acts, **Then** core answers again,
   and passengers can consult the network through the gateway, within 15 minutes. [FR-004; RNF-10]

---

### User Story 3 - Sending again never doubles anything (Priority: P1)

**Why this priority**: RNF-05 (no two tickets, validations or notifications) and RNF-06 (events are not lost while a
consumer is down).

**Independent Test**: Run `bash tests/resilience/resilience.sh R3 R4 R5 R6` against `make up`.

**Acceptance Scenarios**:

1. **Given** a purchase request, **When** it is sent again with the same `purchaseRequestId` (once, then five times at
   the same time), **Then** every answer names the same ticket, and the passenger owns one ticket. [FR-005; TD-03]
2. **Given** a validation request, **When** it is sent five times at the same time with the same
   `validationRequestId`, **Then** every answer is the same decision, and the passenger's history records it once.
   A new request on the used single ticket is refused. [FR-005; Q-02]
3. **Given** a passenger who follows a line and `notification` stopped, **When** staff record a disruption on that line,
   and `notification` starts again, **Then** the passenger gets exactly one notification for it. [FR-006; RNF-06]
4. **Given** that disruption, **When** its `DisruptionCreated` event is delivered twice more (new event ids, the same
   disruption), **Then** both are consumed (none dead-lettered), and the passenger still has one notification.
   [FR-005; RNF-05]

### Edge Cases

- **Rate limits.** The gateway allows each address 5 sign-ins and registrations a minute (RNF-11). The end-to-end run
  makes 4, so two runs need a minute between them. The resilience script creates its accounts on core's own port,
  which is on the VM's loopback only, so it is not limited.
- **Test data.** Both suites write data: accounts `e2e-…@example.test` and `resilience-…@example.test`, tickets,
  validations, and short disruptions on line 1, which the tests close. They must not run on production.
- **Where they run.** The resilience script stops and crashes containers, so it needs Docker on the machine that runs
  the stack: locally, or on a VM over SSH.

## Requirements

### Functional Requirements

- **FR-001**: An end-to-end suite (Playwright, through the gateway, in a browser) MUST cover:
  - consultation without an account;
  - registration;
  - purchase;
  - validation;
  - subscription (follow, preference, stop following);
  - a notification caused by a staff disruption. [RNF-12; Team-Plan 012]
- **FR-002**: The suite MUST check the messages shown for a wrong password and for an email already used. [RNF-18]
- **FR-003**: A resilience script MUST stop `notification`, and then `ticketing`, and check that consultation, the
  tickets page and sign-in keep answering, and that the affected page says plainly that it is unavailable.
  [RNF-03, RNF-04]
- **FR-004**: The script MUST end `core`'s process and measure the time until passengers can consult again, against
  15 minutes. [RNF-10; TD-05]
- **FR-005**: The script MUST send the same purchase, the same validation and the same disruption event more than once,
  at the same time where it applies, and count what was recorded. [RNF-05]
- **FR-006**: The script MUST record a disruption while `notification` is stopped, and check that it is delivered,
  once, when it is back. [RNF-06]
- **FR-007**: Each script MUST end with a pass or fail per test and a non-zero exit status on any failure. It MUST
  leave the stack running and close the disruptions it created.
- **FR-008**: The results MUST be recorded with date, target and commit in `validation.md`. [Team-Plan 012]

## Success Criteria

- **SC-001**: `e2e/passenger.spec.ts` passes on `make up`: 6 tests, including the notification test with the local
  staff account.
- **SC-002**: `tests/resilience/resilience.sh` passes R1 to R7 on `make up`.
- **SC-003**: Core is back, and passengers can consult again, in under 15 minutes (TD-05).
- **SC-004**: The end-to-end suite passes on the development VM, and the resilience script passes there when run over
  SSH. Results are recorded.
- **SC-005**: RNF-09 is met. It is covered by `tests/performance/` (PR #107; pass on development on 2026-12-08).

## Assumptions

- **Who builds it.** 012 is coordinated by @hramos08, and each owner was to write the tests of their feature. On
  2026-12-08 the student asked the AI to write them, and the owners review them (013 spec, C-2).
- **Shell tooling.** The resilience script uses `curl`, `jq` and `docker`, which are on the team's machines and on the
  VMs (the VMs need `jq` installed).
- **Duplicate events.** The duplicate event (R4) is published on RabbitMQ's management API from inside the stack's
  network. That is how a producer retry or a redelivery reaches the consumer. The consumer's own tests (009
  `ConsumerTest`) cover redelivery after a failure.

## Clarifications

### Session 2026-12-08 (@rodrigomanao)

- **C-1** The AI writes 012 (see Assumptions). The owners of 004, 006, 007 and 009 review the tests that touch their
  features.
