# Implementation Plan: Integration and Resilience Tests

**Spec**: [spec.md](spec.md) · **Date**: 2026-12-08

## Decisions

| ID | Decision | Reason |
| --- | --- | --- |
| D-1 | **End-to-end** in `Frontend/apps/web/e2e/passenger.spec.ts`, with the web's Playwright and configuration (`npm run e2e`; `E2E_BASE_URL` chooses the target). The journeys run in order with one passenger, made by the run. | It is the same tool and runner as 003's journeys and the deployment smoke test, so there is nothing new to install. One passenger keeps a run within the gateway's 5 sign-ins and registrations a minute. |
| D-2 | **Resilience and duplicates** in `tests/resilience/resilience.sh` (bash, `curl`, `jq`, `docker`), with tests R1 to R7. | Stopping and crashing containers needs Docker, which a browser test cannot do. The API calls are plain HTTP through the gateway, as a client retrying would make them. Accounts and staff actions use core's port, which is on the host's loopback only, so they are not rate-limited. |
| D-3 | **A crash is simulated by ending core's process** (`docker exec … kill 1`, SIGTERM to the JVM). | `docker stop` and `docker kill` mark a container as stopped by hand, and then Docker does not restart it. A process that ends by itself is what the restart policy (`unless-stopped`) is for. |
| D-4 | **The duplicate event** is published through RabbitMQ's management API, from inside the stack's network (the Prometheus container's `wget`). The check is that both messages were routed, the queue is empty, the dead letters did not change, and there is one notification. | It is the real path into the consumer. Counting the dead letters tells "ignored as a duplicate" apart from "rejected". |
| D-5 | **Not in CI.** The suites need the whole stack running, and they write data. They are run by a person: locally, and against development after a deployment. The deployment's smoke test stays the automatic check. | CI does not start the whole stack (010 D-4). Data written on every deployment would fill development with test accounts. |
| D-6 | **RNF-09 is not repeated here.** `tests/performance/rnf-09.k6.js` (PR #107) is 012's performance test. | Already built and run. |

## What each test covers

| Test | Requirement | Where the behaviour lives |
| --- | --- | --- |
| E2E consultation, account, purchase, validation, subscription, notification, errors | RNF-12, RNF-18, RF-02 to RF-04, RF-09 to RF-11, RF-15 to RF-17, RF-20 | web, core, ticketing, notification |
| R1 notification stopped | RNF-03 | web's clients (010 FR-007) |
| R2 ticketing stopped | RNF-04 | web's clients |
| R3 disruption while notification is stopped | RNF-06 | core's outbox (004), the durable queue, notification's consumer (009) |
| R4 duplicate DisruptionCreated | RNF-05 | notification's idempotency on `disruptionId` (009) |
| R5 purchase sent again | RNF-05, TD-03 | `purchaseRequestId` (006) |
| R6 validation sent again at once | RNF-05, Q-02 | `validationRequestId` (007) |
| R7 core crashes | RNF-10 | restart policy, health checks |
