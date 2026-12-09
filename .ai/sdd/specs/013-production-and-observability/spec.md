# Feature Specification: Production and Observability

**Feature Branch**: `013-observability` (proposed; the student creates it)

**Created**: 2026-12-08

**Status**: Draft. Monitoring and backups were built and checked on the local stack on 2026-12-08. The deployment
pipeline (strategy, promotion, rollback) was built earlier under 002, and HTTPS was added in PR #107. Not yet run on
the VMs.

**Input**: `Documentation/Team-Plan.md` (013: deployment strategy chosen and justified; production host
reproducible, with Compose, networks, persistent data and backups; Prometheus, Grafana and Loki with dashboards for
services and events; production running the final version); RNF-08, RNF-10, RNF-13 to RNF-15, RNF-17; TD-05; 002
decisions D-07 and D-08; `.ai/steering/tech-stack.md` (Prometheus, Grafana, Loki).

## Context

The two VMs (development `10.17.0.203`, production `10.17.0.202`) run the same Compose stack,
`infra/dev/compose.yaml`:

- **Deployment.** `.github/scripts/deploy.sh` deploys it on every merge to development and on a person's promotion
  to production (002 D-07, D-08).
- **HTTPS.** The gateway has served the site over HTTPS since PR #107.

Until now the platform had no metrics, no central logs and no backups. A failure was seen only in the deployment's
own health checks or by someone using the site. This feature adds three things:

- monitoring, which is the statement's observability requirement;
- database backups;
- a written record of the deployment strategy, which was already chosen.

## User Scenarios & Testing

### User Story 1 - See whether the platform is working (Priority: P1)

A team member opens Grafana on an environment and, on one page, sees:

- whether each service answers;
- whether passengers can consult the site through the gateway;
- the traffic, errors and answer times;
- the error and warning logs.

**Why this priority**: RNF-08 ("logs, metrics and monitoring mechanisms exist"). It is also how TD-05 measures
availability.

**Independent Test**: Run `make up`, sign in at `https://localhost:8443/grafana/` (`make grafana`) and open
*MetroIsJustABus › Services*. Then stop `ticketing` and watch its tile and its probe turn red.

**Acceptance Scenarios**:

1. **Given** the stack is running, **When** the Services dashboard is opened, **Then** core, ticketing and
   notification show UP, and the four pages probed through the gateway show UP. [FR-001, FR-003]
2. **Given** a service is stopped, **When** Prometheus next reads its metrics (within 15 s), **Then** its tile shows
   DOWN, the alert `ServiceDown` is pending at once and fires after 1 minute (rules are evaluated every 30 s).
   [FR-001, FR-005]
3. **Given** a service writes an ERROR line, **When** the dashboard refreshes, **Then** the line appears in the logs
   panel with its service and container, and it is counted in "Error log lines per minute". [FR-002]
4. **Given** someone who is not signed in to Grafana, **When** they open `/grafana/`, **Then** they get Grafana's
   sign-in page and no data. [FR-006; RNF-11]

---

### User Story 2 - Follow the events (Priority: P1)

A team member sees how the domain events move through RabbitMQ:

- the messages waiting in each queue;
- the deliveries to consumers;
- the messages being processed;
- the consumers per queue;
- the dead-letter queues.

**Why this priority**: the Team-Plan asks for "dashboards for services and events". The platform's consistency
depends on the events (RNF-06).

**Independent Test**: Validate a ticket on `make up` and open *Events*. The delivery to
`occupancy.ticket-validated` shows up, and every dead-letter queue shows 0.

**Acceptance Scenarios**:

1. **Given** the stack is running, **When** the Events dashboard is opened, **Then** each queue shows its messages
   waiting, its consumers and its dead-letter count. [FR-004]
2. **Given** a message reaches a dead-letter queue, **When** Prometheus next evaluates its rules, **Then** the alert
   `DeadLetters` fires for that queue. [FR-005]

---

### User Story 3 - Recover the data (Priority: P1)

The database of each environment is dumped every day and before each deployment, and a dump can be restored.

**Why this priority**: the Team-Plan's "production host … persistent data, backups" (RNF-14). A rollback does not
undo a Flyway migration (`Pipeline.md` §11), so a dump taken before a deployment is the way back for the data.

**Independent Test**: Run `make backup`, restore the dump into a scratch database, and compare the tables and rows of
the three schemas.

**Acceptance Scenarios**:

1. **Given** the stack is running, **When** a day passes, or `deploy.sh deploy` starts, **Then** a dump of the whole
   database is written to the environment's backup directory. [FR-007, FR-008]
2. **Given** a dump, **When** it is restored with `pg_restore` into an empty database, **Then** every table of
   `core`, `ticketing` and `notification` is there with the same number of rows. [FR-009]
3. **Given** the dump before a deployment fails, **When** `deploy.sh deploy` runs, **Then** nothing is changed and
   the deployment fails. [FR-008]

---

### User Story 4 - A deployment strategy that is written down (Priority: P2)

The report can state which deployment strategy is used, why, and what it costs.

**Why this priority**: the Team-Plan's 013 Plan box ("deployment strategy chosen and justified").

**Independent Test**: Read `plan.md` (D-1) against 002 D-07 and D-08.

**Acceptance Scenarios**:

1. **Given** the plan, **When** it is read, **Then** it names the strategy (recreate, with promotion between two
   environments), the alternatives considered, the downtime per deployment, and how a failed deployment is
   recovered. [FR-010]

### Edge Cases

- **Monitoring does not start** (for example, an image cannot be pulled). The deployment of the application still
  succeeds, and the job's summary says so. The passengers' service does not depend on monitoring.
- **First deployment on a VM.** There is no database yet, so there is no dump before it.
- **A rollback after a migration.** The application returns to the previous version, but the schema stays migrated.
  The dump taken before the deployment is the way back for the data. Restoring it is a manual decision, because it
  also loses the data written since.
- **Disk.** The dumps are on the same disk as the database. They protect against a bad migration or a mistaken
  delete, but not against losing the VM. This is a recorded limitation.
- **Grafana and the gateway.** Grafana's pages make many requests, so they have their own rate-limit zone at the
  gateway instead of the general one.

## Requirements

### Functional Requirements

- **FR-001**: Each environment MUST collect metrics from the services, the broker and a probe:
  - core, ticketing and notification: HTTP requests by status and time, JVM, database pool, RabbitMQ listeners;
  - RabbitMQ: per queue;
  - a probe of the site through the gateway, as a passenger reaches it. [RNF-08]
- **FR-002**: Each environment MUST collect the logs of its own containers, labelled by service and container, and
  keep them 14 days. It MUST NOT collect logs of containers outside its Compose project. [RNF-08]
- **FR-003**: A provisioned dashboard *Services* MUST show:
  - each service's state and the probes' state;
  - consultation availability over 30 days;
  - requests, 5xx answers and p95 answer time;
  - JVM heap and database connections;
  - error log lines and the error and warning logs. [RNF-08; TD-05]
- **FR-004**: A provisioned dashboard *Events* MUST show, per queue: the messages waiting, the deliveries, the
  unacknowledged messages, the consumers and the dead-letter count, and the consumers' processing time.
- **FR-005**: Alert rules MUST exist for:
  - a service that does not answer for 1 minute;
  - consultation unavailable for 2 minutes;
  - more than 0.1 server errors a second for 5 minutes;
  - any message in a dead-letter queue.

  They are shown in Prometheus and Grafana. No notification channel is configured (see Assumptions).
- **FR-006**: Only Grafana MAY be reached from outside the VM, through the gateway at `/grafana/`, behind its own
  sign-in. Its admin password MUST be generated on the VM, never stored in git or GitHub. The services' metrics
  endpoint MUST be on a separate management port that the gateway does not route. [RNF-11]
- **FR-007**: The database MUST be dumped once a day, as the runner's user, into the environment's state directory.
  Dumps older than 14 days MUST be deleted. [RNF-14]
- **FR-008**: `deploy.sh deploy` MUST dump the database before it starts the new images. If that dump fails, it MUST
  change nothing.
- **FR-009**: The way to restore a dump MUST be documented and checked.
- **FR-010**: The deployment strategy and its justification MUST be recorded (plan D-1). [Team-Plan 013]
- **FR-011**: Monitoring and backups MUST be part of the versioned stack (`infra/dev/`). They are started by
  `deploy.sh` on both VMs and by `make up` locally, with no manual step on the VM. [RNF-14]

### Key Entities

- **Metric target**: a service's management endpoint, the broker, or a probed page.
- **Log stream**: the logs of one container, labelled `service` and `container`, with a `level` label when the line
  has one.
- **Dump**: `metro-<UTC time>[-<reason>].dump`, in PostgreSQL's custom format, covering the whole database.

## Success Criteria

- **SC-001**: On `make up`, every Prometheus target is UP. The Services and Events dashboards show data. Stopping a
  service turns its tile red within 15 s.
- **SC-002**: Logs of a container from another project never reach Loki (checked with a throw-away container).
- **SC-003**: A dump restored into a scratch database has the same tables and rows per schema as the live database.
- **SC-004**: `deploy.sh`, run with a Docker test double, dumps before it pulls the images. When the dump fails, it
  stops without changing anything. When monitoring fails, it still deploys.
- **SC-005**: After the merge, on the development VM, Grafana answers at `https://10.17.0.203/grafana/` and every
  target is UP. Then the same holds on production after a promotion.
- **SC-006**: Production runs the final version, and a rollback on production was exercised and recorded.

## Assumptions

- **Deployment strategy.** It stays recreate (002 D-07, accepted 2026-11-28), with promotion to production by a
  person (D-08). The student confirmed this on 2026-12-08.
- **Monitoring tools.** Prometheus, Grafana and Loki come from `tech-stack.md`. Grafana Alloy collects the logs,
  because Promtail is deprecated in favour of Alloy. A blackbox exporter does the probe.
- **Who builds it.** Monitoring and backups were assigned to @Paulo71092 in the Team-Plan. The student asked the AI
  to build them on 2026-12-08. @Paulo71092 left the course the same day, so 013 is now @rodrigomanao's alone, and
  the reviewer is to be named by the team.
- **Alerts.** No e-mail or chat channel was specified for alerts, so none is configured. Alerts are visible in
  Grafana and Prometheus.
- **Memory.** The memory of the VMs is not known in the repository. The monitoring containers have memory limits
  that add up to about 1.6 GB at most. Their real use on `make up` is lower.

## Clarifications

### Session 2026-12-08 (@rodrigomanao)

- **C-1** The student first chose blue-green, after the AI described recreate wrongly. The AI corrected itself:
  recreate was decided in D-07. The student then kept recreate.
- **C-2** The AI builds 012 and the 013 monitoring and backups. The owners (@hramos08, and for 013 @Paulo71092, who has since left) review them.

### Open

- **O-1** The memory and disk of both VMs, for the monitoring containers and 14 days of dumps. To check with
  `free -h` and `df -h` on each VM.
- **O-2** Whether the team wants the dumps copied off the VM, to protect against losing it.
