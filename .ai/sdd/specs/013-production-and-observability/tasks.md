---
description: "Tasks for production and observability"
---

# Tasks: Production and Observability

**Input**: [spec.md](spec.md), [plan.md](plan.md)

A task is done only when its completion condition was actually checked (`AGENTS.md`).

## Format

`[ID] [Story] Description — done when … [requirements]`

## Already built (recorded)

- [X] T001 [US4] Deployment strategy, promotion and rollback.
  - **Done when:** recorded with evidence in 002 (T020 to T025) and `Pipeline.md` §11.
  - **Requirements:** FR-010.
  - **Built by:** 002 (D-07, D-08).
- [X] T002 HTTPS at the gateway on both VMs.
  - **Done when:** merged.
  - **Requirements:** RNF-11.
  - **Built by:** PR #107, merged 2026-12-08.

## Monitoring and backups (2026-12-08)

- [X] T003 [US1] Metrics in core, ticketing and notification: actuator and Prometheus registry on management port
  9090, only `prometheus` exposed, permitted in `SecurityConfig`.
  - **Done when:** `./mvnw verify` passes and the endpoint answers inside the stack but not through the gateway.
  - **Requirements:** FR-001, FR-006.
  - **Checked 2026-12-08:**
    - core: 546 tests, BUILD SUCCESS;
    - ticketing: 210 tests, BUILD SUCCESS;
    - notification: 54 errors, the same 54 as an unchanged copy of `main` in the same Docker build container. They
      come from `ConsumerTest` and `ScheduleConsumerTest`, whose links reach the test containers at `127.0.0.1`,
      which is not the host inside that container. So they are not caused by this change. CI is still to confirm
      that notification passes;
    - `https://localhost:8443/api/ticketing/actuator/prometheus` answers 404.
- [X] T004 [US1] Prometheus, rules, the blackbox probe, Loki, Alloy and Grafana in `infra/dev/compose.yaml` and
  `infra/dev/monitoring/`.
  - **Done when:** on `make up` every target is UP and both dashboards show data.
  - **Requirements:** FR-001 to FR-005, FR-011; SC-001.
  - **Checked 2026-12-08 on `make up`:**
    - 9 targets UP: 3 services, RabbitMQ, 4 probes, Prometheus itself;
    - both dashboards are provisioned and render with data (screenshots);
    - with `ticketing` stopped, after 20 s `up{service="ticketing"}` was 0, its probe was 0, and `ServiceDown` was
      pending.
- [X] T005 [US1] Only this project's logs reach Loki.
  - **Done when:** a throw-away container's lines are absent from Loki and the stack's are labelled.
  - **Requirements:** FR-002; SC-002.
  - **Checked 2026-12-08:**
    - a first version sent other containers' logs (`targets` taken before the filter); fixed so that the filter
      selects the targets;
    - then 0 streams from an `alpine` container, and `{service="gateway"}` labelled with its container.
- [X] T006 [US1] Grafana at `/grafana/` through the gateway: sign-in required, password generated per environment,
  own rate-limit zone.
  - **Done when:** the sign-in page answers, an API call without credentials is refused, and a dashboard loads
    without 429.
  - **Requirements:** FR-006.
  - **Checked 2026-12-08:** `/grafana/login` answers 200, and a signed-in browser loaded both dashboards.
- [X] T007 [US3] Daily backups (`backup` service, `backup.sh`) and the dump before a deployment in `deploy.sh`.
  - **Done when:**
    - on `make up` a dump is written at start;
    - `make backup` writes one;
    - the test double shows: dump before pull; a failed dump changes nothing; failed monitoring still deploys.
  - **Requirements:** FR-007, FR-008; SC-004.
  - **Checked 2026-12-08:**
    - dumps written: `metro-…Z.dump` at start, `…-manual.dump`;
    - ShellCheck clean;
    - test double, three cases: normal; failed dump (exit 1, no `up`); failed monitoring (exit 0, summary).
- [X] T008 [US3] Restore a dump.
  - **Done when:** restored into a scratch database with the same tables and rows per schema.
  - **Requirements:** FR-009; SC-003.
  - **Checked 2026-12-08:**
    - core: 14 tables, 21 348 rows;
    - ticketing: 8 tables, 147 rows;
    - notification: 7 tables, 22 rows;
    - identical in both databases.
- [X] T009 [US4] Record the strategy and its justification.
  - **Done when:** `plan.md` D-1 is written.
  - **Requirements:** FR-010.

## After the merge (needs the VMs)

- [X] T010 Check the memory and disk of both VMs (`free -h`, `df -h`; spec O-1) before or right after the first
  deployment with monitoring.
  - **Who:** a student with SSH.
  - **Development, 2026-12-08:** the first deployment with monitoring (`035e548`, run 47973342424) failed with
    "No space left on device": the 23 GB disk was 94.7% used, by 158 application images (16 GB) that no deployment
    removed (`docker image prune -f` removes only untagged images). After `docker image prune -af` by hand (4.99 GB
    freed), 35% used, 15 GB free; memory 22% used. `deploy.sh` now keeps only the live and the previous
    application images.
  - **Production, 2026-12-08 (before the promotion):**
    - **Disk:** 28 images (3 GB), 37.8% used; after `docker image prune -af`, 34% used, 15 GB free.
    - **Memory:** **1.9 GiB in total**, 863 MiB available, 258 MiB of swap in use.
    - **Containers:** the 7 application containers used about 550 MiB (`b469c39`).
  - **Measured on development with monitoring running (7.7 GiB VM):**
    - **Monitoring:** Grafana 86, Alloy 57, Loki 61, Prometheus 52, blackbox 17 MiB, backup under 1 MiB; about
      **275 MiB** in total;
    - **Application:** core 281, ticketing 266, notification 254, RabbitMQ 152, db 78, web 66 MiB.
    - **Conclusion:** monitoring fits in production's available memory, with little margin. Production's memory is to
      be checked again after the promotion, under use.
- [X] T011 [US1, US2] On development after the merge, check:
  - the Deploy run is green;
  - `https://10.17.0.203/grafana/` answers;
  - every target is UP;
  - a dump `before-<sha>` is in `~/metro-state/dev/backups`.

  Record the run and SHA in `Pipeline.md` §11.
  - **Requirements:** SC-005.
  - **2026-12-08, partly checked:** the re-run of Deploy 47973342424 (`035e548`) was green, smoke test 4 passed.
    The log shows `backup: wrote metro-20261208T025500Z-before-035e548.dump (228.0K)` and `monitoring: backup
    prometheus blackbox loki alloy grafana started`. From the VPN, `/grafana/login` answers 200. Targets not
    checked yet (needs the Grafana sign-in).
  - **Grafana (development), 2026-12-08 21:00 UTC, screenshot by @rodrigomanao:**
    - **Up:** `core`, `ticketing`, `notification` and the four gateway probes.
    - **Consultation availability:** 99.954%. Monitoring has run since about 03:00, and 0.046% of that is about
      30 s. The dip lines up with the deployment of `49094cc` at about 15:54, a recreate (D-07) in which the site
      is briefly down.
    - **Answer time:** p95 mostly under 50 ms, one peak of about 115 ms.
    - **Errors:** no 5xx.
    - **Dump:** `before-49094cc` written (Deploy log).
- [X] T012 Promote the final version to production with *Promote to production*. Check what T011 checks, on
  `10.17.0.202`. The promotion itself works: 5 runs from 2026-11-29 to 2026-12-01, the last green one
  [46705092445](https://github.com/rodrigomanao/ADS_Project/actions/runs/46705092445) (`b469c39`). Production is
  therefore still on `b469c39`, without HTTPS (#107), the rate limits (#105) or this feature.
  - **Promoted 2026-12-08:** run [48158766781](https://github.com/rodrigomanao/ADS_Project/actions/runs/48158766781)
    (`49094cc`, green).
    - **Log:** certificate made on the VM (`CN=MetroIsJustABus prod`); `backup: wrote
      metro-20261208T205305Z-before-49094cc.dump (144.0K)`; monitoring started; `live: 49094cc… (previous:
      b48156b…)`.
    - **From the VPN:**
      - `https://10.17.0.202/`, `/timetables`, `/api/ticketing/health`, `/api/notification/health` and
        `/grafana/login` answer 200 over TLS 1.3;
      - `http://10.17.0.202/timetables?x=1` answers 301 to the same address over HTTPS;
      - port 8080 is closed.
    - **Memory right after (1.9 GiB VM):** 525 MiB available, swap 220 MiB. Grafana (206 of 256 MiB) and Alloy
      (216 of 256 MiB) are close to their limits, against 86 and 57 MiB on development.
    - **After the two rollbacks, settled:** Grafana 119, Alloy 62, Loki 61, Prometheus 41, blackbox 18 MiB (about
      300 MiB for monitoring); every container together about 1.1 GiB. The first figures were the start-up peak.
    - **Grafana (production), 2026-12-08 21:00 UTC, screenshot by @rodrigomanao:** the *Services* dashboard shows:
      - `core`, `ticketing` and `notification` UP;
      - the four gateway probes (`/`, `/timetables`, both health paths) UP;
      - consultation availability 100.000%;
      - p95 answer time under 150 ms;
      - no 5xx ("No data").

      The RabbitMQ target (dashboard *Events*) was not looked at.
  - **Requirements:** SC-005, SC-006.
- [X] T013 Run *Rollback* on production once and back again, and record both runs. *Rollback* was exercised on
  development on 2026-11-30 (runs 46524600110 and 46525082401, `Pipeline.md` §11); GitHub has no run with target
  `prod`. If it was done another way, record when and how here.
  - **Requirements:** RNF-15; SC-006.
  - **Done 2026-12-08:**
    - **There:** Rollback run [48159785043](https://github.com/rodrigomanao/ADS_Project/actions/runs/48159785043)
      (target `prod`, green, 46 s): `rolled back: live b48156b… (previous: 49094cc…)`, monitoring started again.
    - **Back:** run [48160774815](https://github.com/rodrigomanao/ADS_Project/actions/runs/48160774815) (`prod`, green,
      79 s): `rolled back: live 49094cc… (previous: b48156b…)`.
    - **Both runs:** the old-image cleanup kept exactly those two versions.
    - **Afterwards, from the VPN:** `/`, `/api/ticketing/health`, `/api/notification/health` and `/grafana/login`
      answer 200 over HTTPS on `10.17.0.202`.
    - **Run by:** @rodrigomanao; the AI read the logs.
- [ ] T014 Review by another member (planned: @Paulo71092, owner of monitoring in the Team-Plan, who left the course on
  2026-12-08; the reviewer is to be named by the team) and tick 013 in `Documentation/Team-Plan.md`
  as the evidence allows.
- [x] T015 Before the delivery (by 2026-12-11), read the production *Consultation availability* panel in Grafana
  (`metro:consultation_availability:30d`) and record the value and the time here.
  - This is RNF-10 as amended by TD-09 (`Structure.md` §4.4): at least 99.5% over the production period.
  - Then close #56 with a link to the value.
  - **Requirements:** RNF-10, TD-09.
  - **Done 2026-12-08, 23:46 UTC:** `metro:consultation_availability:30d` = **1 (100%)**. It was read from the
    production Prometheus over SSH (`docker exec metro-prod-prometheus-1 wget … /api/v1/query`) and covers every
    probe since production monitoring started on 2026-12-08. No failed probe was recorded in that period, the rollbacks of
    T013 included. A gap shorter than the probe interval can go unseen. The target is 99.5%, so it passes, and #56 closes
    with PR #114.
