# Implementation Plan: Production and Observability

**Spec**: [spec.md](spec.md) · **Date**: 2026-12-08

## Summary

The monitoring and backups are added to the stack both VMs already run (`infra/dev/compose.yaml`). `deploy.sh`
starts them after the application is verified, and takes a dump before each deployment. The deployment strategy is
not changed: D-1 records it and why.

## Decisions

| ID | Decision | Reason |
| --- | --- | --- |
| D-1 | **Deployment strategy: recreate, with promotion between two environments** (002 D-07, D-08). Each VM replaces the application containers with the new images (`docker compose up --wait`) and checks the real ports through the gateway. If the check fails, it starts the previous version again automatically. Every merge goes to development; a person promotes a commit that passed development to production. A manual *Rollback* workflow runs the previous version on either VM. | The lecturer asked for automatic deployment, not a particular strategy. One VM per environment holds one copy of the application. The alternatives, compared in the team's research on deployment strategies: **blue-green** was built first and dropped on 2026-11-28 for simplicity, since it needs a second copy of every service, a switch at the proxy and backward-compatible migrations; **rolling** needs several instances of each service; **canary**, **shadow** and **A/B** need several instances and traffic splitting, with nothing to gain at this load. **Cost:** about 1 to 1.5 minutes without service per deployment (measured on 2026-11-30). The pull-request review and the promotion keep a broken version off production, and the automatic return limits the damage on development. |
| D-2 | **Metrics**: Micrometer with the Prometheus registry in core, ticketing and notification (`spring-boot-starter-actuator`, `micrometer-registry-prometheus`). Only `/actuator/prometheus` is exposed, on the management port 9090, which the gateway never routes. RabbitMQ's own plugin is read at `:15692/metrics/per-object`. A blackbox exporter asks the gateway over HTTPS for `/`, `/timetables`, `/api/ticketing/health` and `/api/notification/health` every 30 s. | Standard for Spring Boot; no code beyond configuration. A separate port keeps the metrics off the public entry point (FR-006). The probe measures what a passenger sees (TD-05). Four requests a minute stay well under the gateway's limit. |
| D-3 | **Logs**: Grafana Alloy reads the containers' logs through the Docker socket (mounted read-only) and keeps only this Compose project's containers (`METRO_PROJECT`). It labels them `service` and `container`, takes `level` from the line, and sends them to Loki (filesystem storage, 14 days). | Promtail is deprecated in favour of Alloy. The Loki Docker driver would need a plugin installed on each VM, outside the versioned stack. The socket gives Docker API access, so the Alloy image is pinned and receives no input from the network. |
| D-4 | **Grafana** at `/grafana/` through the gateway, with its own sign-in. The data sources and the two dashboards (`Services`, `Events`) are provisioned from versioned files and cannot be edited in the UI. `deploy.sh` generates the admin password once per VM in `~/metro-state/<env>/grafana-admin-password` (mode 600). The gateway gives `/grafana/` its own rate-limit zone (300 a minute) instead of the general one. | Nothing is configured by hand (RNF-14). No new GitHub secret is needed. A dashboard loads many files and queries, so the general limit of 60 a minute would refuse it. |
| D-5 | **Backups**: a `backup` service (the `postgres:17-alpine` image, `infra/dev/backup/backup.sh`) runs `pg_dump --format=custom` of the whole database once a day and keeps 14 days, in `~/metro-state/<env>/backups`, as the runner's user. `deploy.sh` runs `backup.sh once before-<sha>` before it starts new images, and stops if the dump fails. | Simple and versioned, with no cron on the VM. The dump before a deployment covers the case a rollback cannot undo: a migration. |
| D-6 | **Memory limits** for the monitoring containers: Prometheus 512 MB, Loki 512 MB, Alloy 256 MB, Grafana 256 MB, blackbox 64 MB. Prometheus keeps 35 days, so a 30-day availability can be computed. | Monitoring must not starve the application on a small VM (open question O-1 of the spec). |
| D-7 | **Monitoring is not on the deployment's critical path**: it starts after the application's checks pass. If it fails, the job's summary says so, but the deployment still succeeds. | The passengers' service does not depend on monitoring (RNF-03). |

## Files

- **Services** (`Backend/services/{core,ticketing,notification}`):
  - `pom.xml`: the actuator and Prometheus registry;
  - `application.properties`: management port 9090 and exposure of `prometheus` only;
  - `SecurityConfig.java`: `GET /actuator/prometheus` permitted, which is reached only on the management port.
- **`infra/dev/compose.yaml`**: the services `backup`, `prometheus`, `blackbox`, `loki`, `alloy` and `grafana`, and
  their volumes.
- **`infra/dev/monitoring/`**:
  - `prometheus.yml` and `rules.yml` (recording rules and alerts);
  - `blackbox.yml`, `loki.yaml`, `alloy.alloy`;
  - `grafana/provisioning/` and `grafana/dashboards/{services,events}.json`.
- **`infra/dev/backup/backup.sh`**.
- **`infra/dev/gateway/nginx.conf`**: `/grafana/` (with WebSocket) and the `monitoring` rate-limit zone.
- **`.github/scripts/deploy.sh`**: the Grafana password, the backup directory, the dump before a deployment, and
  starting monitoring.
- **`Makefile`**: the local Grafana password and backups, and the targets `make grafana` and `make backup`.
- **`Documentation/Pipeline.md` §11**: monitoring, backups and restore.

## Risks

- **VM memory** (O-1). If a VM is short of memory, the monitoring limits can be lowered, or Loki and Alloy can be
  left out on development.
- **First deployment.** The first deployment with these files pulls five new images, about 600 MB, which adds a few
  minutes to that run.
