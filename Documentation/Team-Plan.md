# Team plan: tasks, owners and timeline

Written 2026-11-24. Derived from [Structure.md](Structure.md) (RF-01 to RF-21, RNF-01 to RNF-18,
Q-01 to Q-08), the [project statement](Automated_Software_Development_Project_Complete.v1.0.pdf),
the [steering files](../.ai/steering/), the [constitution proposal](Constituicao.md),
[Pipeline.md](Pipeline.md) and the repository as it is on `main` (commit `4a1c37e`).
Nothing here is a stakeholder or team decision; it is a proposal for the team to approve.
Items marked **(call)** are assumptions made while drafting and need confirmation.

Deadlines from the statement: **Milestone 2, 2026-11-17** (basic CI/CDE/CD pipeline deploying to
development, done), **Final delivery, 2026-12-11** (system operational in production, evidence and
metrics, final report, 10-minute video, self- and peer-evaluation). The defense slot must be booked in
Inforestudante **before** the final deadline; every member must be able to defend the whole system.

## Progress tracker

Source of truth for "can I start?". A box is ticked by **the owner, in the PR that delivers it**, so
the tick merges with the work. Do not tick on intent.

| Box | Tick when |
| --- | --- |
| Spec | `spec.md` in `.ai/sdd/specs/<feature>/` is merged after review by a code owner of `/.ai/` who is not the author |
| Plan | `plan.md` and its contracts (OpenAPI operations, events, tables and their owning service) are approved by every affected owner. **Others may code against the contract from here.** |
| Built | Implementation merged to `main` with tests, `CI gate` green, `tasks.md` updated and an entry in [Registo-de-Prompts.md](Registo-de-Prompts.md) |
| Dev | Running on the development deployment (`manao-vm01`) and verified there (health check plus the feature's own check), with the Deploy dev run and SHA recorded |

"Start after" names the box someone else must see ticked before beginning the dependent step.
Starting from a *Plan* tick (contract) is allowed for consumers; starting from a *Built* tick is
required where the code itself is needed.

### Housekeeping and unblockers

- [ ] H1 Constitution ratified by the team (version 1.0.0 in [Constituicao.md](Constituicao.md)) and copied to each member's `.specify/memory/constitution.md` (all)
- [ ] H2 Ownership in section 1.1 confirmed (the roles in `Pipeline.md` §4 are still a proposal; `CODEOWNERS` now lists all five members on every path) (all)
- [ ] H3 Branch `PL7` (spec 001 T003 to T005 tests, `validation.md`) merged or closed; [specs README](../.ai/sdd/specs/README.md) status updated (@hramos08 **(call)**)
- [ ] H4 Every member's local Spec Kit points to `.ai/sdd/specs` ([Como-usar-Spec-Kit.md](Como-usar-Spec-Kit.md)) (all)
- [ ] U1 Q-01 (ticket type rules) and Q-02 (data identifying a validation attempt) answered and recorded -> unblocks 006, 007, 008
- [ ] U2 Q-05 (staff roles) answered, and the team decides which service owns passenger accounts and how identity reaches each service (no service owns accounts in `tech-stack.md` today) -> unblocks 005, 010 and every protected endpoint
- [ ] U3 Q-03 (notification channel) answered; `tech-stack.md` lists SMTP email and push, which must be confirmed or corrected -> unblocks 009
- [ ] U4 Event contracts agreed: `DisruptionCreated`, `ScheduleChanged`, `TicketPurchased`, `TicketValidated`, `OccupancyChanged` (name, version, producer, consumers, id, timestamp, fields, delivery semantics, per `conventions.md`) -> unblocks 004, 008, 009
- [ ] U5 Shared-database layout decided (separate schemas per service or one schema; per-service credentials), the item still pending in `tech-stack.md` -> unblocks every new migration
- [ ] U6 Platform skeleton: RabbitMQ and the API gateway (Traefik or Nginx) in `infra/dev/compose.yaml`; `ticketing` and `notification` with a Spring Boot skeleton, `/health`, Dockerfile, so CI builds and publishes them -> enables every *Built*/*Dev* box of 006 to 009
- [ ] U7 Q-08 (official network data or demonstration data) answered and a seed dataset delivered -> unblocks 003 and the passenger pages
- [ ] U8 Production infrastructure decided (Q-07 was resolved for development only) -> unblocks 013

### Features

Owner in brackets. Each feature has four boxes: Spec, Plan, Built, Dev. Features 001 and 002 already
exist; 003 onwards are new Spec Kit features.

#### Existing
- **001 consulta-paragens-ordenadas** [@hramos08 core, @rodrigomanao web **(call)**] | Start after: H3
  - [ ] Spec (T001: A-01 and D-01 still to be ratified)  - [ ] Plan (T002 contract missing)  - [ ] Built (T004/T005 done; T006 to T010 open)  - [ ] Dev
- **002 ci-cd-pipeline** [@rodrigomanao] | Start after: none
  - [x] Spec  - [x] Plan  - [ ] Built (T006 permission tests, T016 failed-deploy exercise, T017, T018 open)  - [x] Dev (DEI VM, commit `26de864`, 2026-11-16)

#### Network and disruptions (`core`)
- **003 network-and-timetables** [@hramos08] | Start after: 001 Plan, U7
  - [ ] Spec  - [ ] Plan  - [ ] Built  - [ ] Dev
  - Covers the passenger consultation and the operator maintenance of lines, stops, timetables and trips (RF-01, RF-03, RF-04, network part of RF-18). Timetable variations by day or condition must be defined in the spec, not assumed.
- **004 disruptions** [@hramos08] | Start after: 003 Plan, U4; Q-04 and Q-06 answered for Plan
  - [ ] Spec  - [ ] Plan  - [ ] Built  - [ ] Dev
  - RF-05 and RF-19 overlap (flagged in issues #16 to #36); the spec must cite both and treat them as one requirement until the team decides otherwise.

#### Accounts and tickets (`ticketing` and the account owner from U2)
- **005 accounts-and-access** [@Gmoreira346 **(call)**] | Start after: U2
  - [ ] Spec  - [ ] Plan  - [ ] Built  - [ ] Dev
- **006 ticket-types-and-purchase** [@Gmoreira346 **(call)**] | Start after: U1, U6, 005 Plan
  - [ ] Spec  - [ ] Plan  - [ ] Built  - [ ] Dev
  - The statement says nothing about payment. The spec must not invent a payment provider; record the purchase model as a team decision.
- **007 ticket-validation** [@Gmoreira346 **(call)**] | Start after: 006 Plan (contract), 006 Built (code)
  - [ ] Spec  - [ ] Plan  - [ ] Built  - [ ] Dev
- **008 occupancy** [@MikeCelos **(call)**] | Start after: 007 Plan, U4
  - [ ] Spec  - [ ] Plan  - [ ] Built  - [ ] Dev
  - The rule for showing occupancy to passengers ("where appropriate", RF-14) must be decided and recorded in the spec.

#### Notifications (`notification`)
- **009 subscriptions-and-notifications** [@MikeCelos **(call)**] | Start after: U3, U4, U6; matching on disruptions needs 004 Plan
  - [ ] Spec  - [ ] Plan  - [ ] Built (disruption notifications)  - [ ] Other events wired (schedule changes, after 003 Built)  - [ ] Dev

#### Web (`Frontend/apps/web`)
- **010 web-passenger-and-staff** [@rodrigomanao] | Start after: 001 Plan; each slice needs its API Plan
  - [ ] Spec  - [ ] Plan
  - [ ] 010a network, lines, ordered stops, timetables and disruption notices Built (needs 001, 003, 004 Plan)
  - [ ] 010b account, ticket purchase and ticket list Built (needs 005, 006 Plan)
  - [ ] 010c subscriptions and preferences Built (needs 009 Plan)
  - [ ] 010d staff pages: network and timetable maintenance, disruptions, ticket types, validation activity, occupancy Built (needs 003, 004, 006, 007, 008 Plan and U2)
  - [ ] Dev

#### Operations and verification
- **011 history** [@Gmoreira346 **(call)**] | Start after: 004 Built, 007 Built
  - [ ] Spec (scope of RF-21 decided; RNF-07 lists validations, changes, disruptions, subscriptions and notifications)  - [ ] Plan  - [ ] Built  - [ ] Dev
- **012 integration-and-resilience-tests** [@MikeCelos **(call)**] | Start after: each scenario's features Built
  - [ ] Spec (RNF-09 and RNF-10 quantitative targets set by the team)  - [ ] Plan
  - [ ] End-to-end tests (Playwright) for consultation, purchase, validation, subscription Built (RNF-12, RNF-18)
  - [ ] Component-down tests: notification down, core consultation still works Built (RNF-03)
  - [ ] Retry and duplicate tests: no double ticket, validation or notification Built (RNF-04, RNF-05, RNF-06)
  - [ ] Dev (run against the development deployment, results recorded)
- **013 production-and-observability** [@rodrigomanao deployment pipeline, @Paulo71092 infrastructure and monitoring] | Start after: U8, 002 Built
  - [ ] Spec  - [ ] Plan (deployment strategy chosen and justified: rolling, blue-green, canary, shadow or A/B)
  - [ ] Production host provisioned and reproducible: Compose, networks, persistent data, backups (@Paulo71092) Built (RNF-14)
  - [ ] Production environment with approval gate and promotion of the tested SHA-tagged images (@rodrigomanao) Built (RNF-13, RNF-17)
  - [ ] Post-deployment validation and rollback exercised (@rodrigomanao) Built (RNF-15)
  - [ ] Prometheus, Grafana and Loki deployed with dashboards for services and events (@Paulo71092) Built (RNF-08)
  - [ ] Production running the final version (statement, final delivery)

### Milestone gates

- [ ] Contracts frozen, Nov 27: U1 to U6 ticked; Plan ticked for 003 to 007 and 009
- [ ] Integration checkpoint, Dec 1: consultation, disruption, purchase, validation and disruption notification work end to end on the development deployment; list what will miss the final delivery
- [ ] Feature freeze, Dec 4: only fixes after this
- [ ] Production deployed and rollback exercised (013), Dec 7
- [ ] Evidence complete, Dec 9: 012 results recorded, metrics compiled, report draft reviewed by all
- [ ] Defense slot booked and video recorded, Dec 10
- [ ] Final delivery, Dec 11

### Updating the tracker

- Tick in your feature PR; the reviewer checks that the box matches the definition above.
- If a box was ticked wrongly, untick it in a PR and say why in the description, so dependents stop.
- When a feature slips, add `(slip: reason, new date)` after its heading instead of silently moving dates.
- Keep boxes consistent with `tasks.md` and with [Registo-de-Prompts.md](Registo-de-Prompts.md); a
  *Built* or *Dev* tick without a log entry or a real run is not valid (constitution V and VIII).
- Each feature PR references the RF issues it covers (issues #16 to #36, milestone "Milestone 3 -
  Final delivery") and closes them only when the requirement is verified, not when code exists.

## 1. Ground rules

### 1.1 Ownership (starting hint from `Pipeline.md` §4, refined)

| Member | Primary | Also |
| --- | --- | --- |
| @hramos08 | `core`: network, lines, stops, timetables, trips, disruptions (001 core side, 003, 004) | Review of every migration on the shared database |
| @rodrigomanao | `web`: passenger and staff pages (010), 001 web side; CI/CD (002) and the deployment pipeline of 013: strategy, production environment and approval gate, promotion, rollback | Playwright end-to-end tests with @MikeCelos |
| @Gmoreira346 | Requirements and Q-xx decisions; accounts, `ticketing` purchase and validation (005, 006, 007), history (011) **(call)** | Evidence and metrics compilation, final report coordination **(call)** |
| @Paulo71092 | Infrastructure: platform skeleton U6 (RabbitMQ, gateway, service skeletons), shared-database layout, production host (U8), monitoring with Prometheus, Grafana and Loki (013) | First help for the web if it slips (section 5) |
| @MikeCelos | `notification` (009), occupancy in `ticketing` (008), integration and resilience tests (012) **(call)** | |

Why these calls: `Pipeline.md` §4 has backend for @hramos08, frontend for @Paulo71092, requirements
for @Gmoreira346 and DevOps for @rodrigomanao, and no role yet for @MikeCelos. `core` alone is a full
stream, so `ticketing` goes to @Gmoreira346, whose ticket rules come straight from the open questions
Q-01 and Q-02 that the requirements role must settle anyway. @MikeCelos takes the second supporting
service, `notification`, plus occupancy, which consumes validation events like notification does, and
the cross-service tests. These are proposals; change them in H2 before anyone starts.

Change of 2026-11-24, after the first version was merged: the frontend moves from @Paulo71092 to @rodrigomanao, and
@rodrigomanao's infrastructure work (platform skeleton, production host, monitoring) moves to
@Paulo71092. CI/CD stays with @rodrigomanao; the deployment pipeline to production (strategy,
approval gate, promotion, rollback) is read as part of CI/CD **(call)**.

### 1.2 Spec Kit workflow for every feature

One Spec Kit feature per vertical slice (`.ai/sdd/specs/NNN-name/`). Codex invokes the skills as
`$speckit-specify`; Claude Code as `/speckit-specify` (local integration, not versioned). Each feature
goes through:

| Step | Skill | Output | Gate |
| --- | --- | --- | --- |
| 1 | `speckit-specify` | `spec.md`, user stories, RF/RNF/Q ids cited | Spec PR reviewed by a code owner who is not the author |
| 2 | `speckit-clarify` | Ambiguities resolved in the spec | Open questions go to the team as Q-xx, not guessed |
| 3 | `speckit-plan` | `plan.md`, data model with owning service, **contracts** (OpenAPI, events) | Owners of every affected component approve; constitution check |
| 4 | `speckit-tasks` | `tasks.md`, dependency ordered, `T### [US#] action — completion condition` | |
| 5 | `speckit-analyze` | Consistency report across spec, plan and tasks | Fix findings before coding; verified findings go to `review.md` |
| 6 | `speckit-implement` | Code and tests, including failure scenarios (timeouts, retries, duplicates, recovery) | Checkstyle, ESLint, unit and integration tests (Testcontainers), `CI gate` |
| 7 | `speckit-converge` | Remaining gaps appended as tasks | Repeat step 6 until empty |
| 8 | PR and evidence | Entry in `Registo-de-Prompts.md`; `validation.md` with what was run | Code-owner review; ruleset on `main` |

Rules that apply to all tasks below:

- Branch per feature, named after its directory (`003-network-and-timetables`); never push to `main`
  (`AGENTS.md`). Dependent work branches from its dependency only when the dependency's Plan is merged.
- Java code goes in `metro.<service>` packages (`metro.core` for `core`). Flyway migrations are never
  edited after being applied in a shared environment; each table has one owning service, recorded in
  `plan.md`, and only that service writes to it (`conventions.md`).
- Contract and migration changes need review from every affected owner.
- Every PR cites requirement ids and has a prompt-log entry with the checks really run and the human
  review. Never invent timings or results; write "not measured" or "not run".
- Rotate reviewers so everyone can explain the whole system in the individual defense.

### 1.3 Housekeeping before the next feature

| Task | Owner | Due |
| --- | --- | --- |
| Ratify the constitution (H1) and confirm ownership (H2) in one team meeting | all | Nov 25 |
| Merge or close `PL7` and update the specs README status (H3) | @hramos08 **(call)** | Nov 25 |
| Point every local Spec Kit to `.ai/sdd/specs` (H4) | all | Nov 25 |
| Run the permission tests of `Pipeline.md` §6 (002 T006) and the failed-deploy exercise (002 T016) | @rodrigomanao | Nov 27 |

## 2. Feature catalogue and dependencies

| # | Feature (`.ai/sdd/specs/`) | Owner | Requirements | Depends on | Needed for |
| --- | --- | --- | --- | --- | --- |
| 001 | `consulta-paragens-ordenadas` | @hramos08, @rodrigomanao | RF-02, RF-01 | none | 003, 010a |
| 002 | `ci-cd-pipeline` | @rodrigomanao | RNF-11 to RNF-17 (Milestone 2 baseline) | none | every Dev box, 013 |
| 003 | `network-and-timetables` | @hramos08 | RF-01, RF-03, RF-04, RF-18 (network) | 001, Q-08 | 004, 009, 010a, 010d |
| 004 | `disruptions` | @hramos08 | RF-05, RF-06, RF-07, RF-19, RF-20 | 003, Q-04, Q-06, event contracts | 009, 011, 010a |
| 005 | `accounts-and-access` | @Gmoreira346 **(call)** | RF-15, RNF-11 (access by profile) | Q-05, account owner decision | 006, 009, 010b, 010d |
| 006 | `ticket-types-and-purchase` | @Gmoreira346 **(call)** | RF-08, RF-09, RF-18 (ticket information), RNF-05, RNF-06 | 005, Q-01, platform skeleton | 007, 010b |
| 007 | `ticket-validation` | @Gmoreira346 **(call)** | RF-10, RF-11, RF-12, RNF-05 | 006, Q-01, Q-02 | 008, 011 |
| 008 | `occupancy` | @MikeCelos **(call)** | RF-13, RF-14 | 007 events, 003 trips | 010d |
| 009 | `subscriptions-and-notifications` | @MikeCelos **(call)** | RF-16, RF-17, RF-20, RNF-03, RNF-05 | 004, 005, Q-03, event contracts | 010c |
| 010 | `web-passenger-and-staff` | @rodrigomanao | RF-01 to RF-04, RF-07, RF-09, RF-12, RF-14 to RF-16, RF-18, RF-19, RNF-18 | 001, 003 to 009 contracts | final demo |
| 011 | `history` | @Gmoreira346 **(call)** | RF-21 (candidate), RNF-07 | 004, 007, 009 | final report |
| 012 | `integration-and-resilience-tests` | @MikeCelos **(call)** | RNF-03 to RNF-06, RNF-09, RNF-10, RNF-12 | features landing | final delivery |
| 013 | `production-and-observability` | @rodrigomanao (deployment), @Paulo71092 (infrastructure, monitoring) | RNF-08, RNF-13 to RNF-15, RNF-17 | 002, production infrastructure | final delivery |

### Critical path and unblockers

The critical path is **U2 + U6 -> 005 -> 006 -> 007 -> 008 / 010b**: `ticketing` and `notification`
have no code today, and ticket rules (Q-01, Q-02) are still open. These decisions and interim artifacts
let people start in parallel and must be delivered first:

| Unblocker | From | To | By |
| --- | --- | --- | --- |
| Q-01, Q-02, Q-05 and account ownership proposed in writing, decided at the team meeting | @Gmoreira346 | everyone | Nov 25 |
| Event contracts for the five events in `tech-stack.md` | @hramos08, @Gmoreira346 | @MikeCelos | Nov 26 |
| RabbitMQ and gateway in Compose; `ticketing` and `notification` skeletons building in CI | @Paulo71092 with service owners; CI matrix and deploy by @rodrigomanao | @Gmoreira346, @MikeCelos | Nov 26 |
| Shared-database schema and credentials decision | @Paulo71092, @hramos08 | every service owner | Nov 26 |
| Seed network and timetable data (official or demonstration, per Q-08) | @hramos08 | @rodrigomanao, @MikeCelos | Nov 27 |
| Q-03 notification channel and production infrastructure (U8) decided | @MikeCelos, @Paulo71092 | 009, 013 | Nov 26 |

## 3. Timeline

Dates are 2026. Today is Tuesday 24 November; there are 17 days to the final delivery.

| Window | Phase | Goal |
| --- | --- | --- |
| Nov 24 - 25 | Decide | Housekeeping, constitution, ownership, open questions Q-01 to Q-05 and Q-08 |
| Nov 25 - 27 | A. Specify and plan | Spec and Plan for 003 to 007 and 009; contracts frozen; platform skeleton running |
| Nov 27 - Dec 4 | B. Build | Vertical slices: network and disruptions, accounts, purchase, validation, notifications, web pages |
| Dec 1 | Integration checkpoint | Everything on the development deployment; list what will miss the deadline |
| Dec 4 | Feature freeze | Only fixes after this |
| Dec 4 - 7 | C. Production and hardening | Production with the chosen strategy, monitoring, resilience and end-to-end tests |
| Dec 7 - 10 | D. Evidence and report | Metrics, critical analysis, report, video, defense booking |
| Dec 11 | Final delivery | Submission; production running the delivered version |

Priority if time runs out: consultation (RF-01 to RF-04) and disruptions (RF-05 to RF-07), then purchase
and validation (RF-08 to RF-11), then notifications (RF-16, RF-17), then staff consultation of usage
and occupancy (RF-12 to RF-14), then history (RF-21, a candidate requirement). Anything not delivered
is reported as not delivered, with the reason.

## 4. Tasks per person

Each line is a Spec Kit unit of work. "Spec/plan" means steps 1 to 5 of section 1.2, "build" means
steps 6 and 7.

### @hramos08 (core: network, timetables, disruptions)

| Window | Task | Requirements | Validation to include |
| --- | --- | --- | --- |
| Nov 24 - 25 | Housekeeping H3: merge or close `PL7`; finish 001 T002 contract with @rodrigomanao | RF-02 | 001 tests green in CI |
| Nov 25 - 26 | **003 spec/plan:** lines, stops, timetables, trips, day-type variations; seed data per Q-08 | RF-01, 03, 04, 18 | Data source recorded |
| Nov 26 | Event contracts `DisruptionCreated`, `ScheduleChanged` with @Gmoreira346 | RNF-02 | Contract review by @MikeCelos |
| Nov 26 - Dec 1 | **003 build** and **001 T006** REST operation | RF-01 to 04, 18 | Integration tests with Testcontainers PostgreSQL; weekday/weekend timetables |
| Nov 27 - 28 | **004 spec/plan:** disruption scope (line, stop, trip, period), effect on displayed information (Q-04, Q-06) | RF-05 to 07, 19, 20 | Event publication semantics defined |
| Nov 30 - Dec 4 | **004 build:** create and manage disruptions, publish events reliably, reflect them in consultations | RF-05 to 07, 19, 20 | Duplicate-publish and broker-down tests (RNF-04, RNF-05) |
| Dec 4 - 10 | Fixes, review backlog, report sections on domain and data model, defense preparation | | |

### @rodrigomanao (web, CI/CD and deployment)

| Window | Task | Requirements | Validation to include |
| --- | --- | --- | --- |
| Nov 24 - 27 | **002 close-out:** permission tests T006, failed-deploy exercise T016, official Maven Wrapper T017, Dependabot T018 | RNF-11, 15 | Real run URLs and SHAs in `Pipeline.md` |
| Nov 25 - 26 | `ticketing` and `notification` in the CI matrix and in the development deploy, once @Paulo71092's skeletons exist (U6) | RNF-13 | Both services built, published and healthy on `manao-vm01` |
| Nov 24 - 26 | **001 T007:** line selection and ordered stops page; **010 spec/plan:** page map, generated TypeScript clients from OpenAPI | RF-02, RNF-18 | 001 T009 contract test |
| Nov 27 - Dec 1 | **010a:** network, lines, timetables, disruption notices | RF-01 to 04, 07 | Vitest component tests; Playwright against Compose |
| Nov 30 - Dec 3 | **010b:** account, ticket purchase, ticket list | RF-09, 15 | E2E purchase, including a retried purchase |
| Dec 1 - 4 | **010c:** subscriptions and notification preferences | RF-16 | E2E subscription |
| Dec 2 - 4 | **010d:** staff pages (network and timetable maintenance, disruptions, ticket types, validation activity, occupancy) | RF-12, 14, 18, 19 | Permission tests per role (Q-05) |
| Nov 25 - 27 | **013 spec/plan (deployment):** deployment strategy and its justification, production environment with approval gate, secrets in the GitHub environment | RNF-13 to 15, 17 | Decision recorded with trade-offs |
| Dec 1 - 6 | **013 build (deployment):** promotion of the SHA-tagged images tested in development, post-deployment validation, automatic rollback (deferred from D-05) | RNF-13 to 15, 17 | Rollback exercise; not called available before it is exercised |
| Dec 4 - 10 | Error and degraded states (core or notification down), usability pass, demo script | RNF-03, 18 | E2E in the pipeline |
| Dec 6 - 10 | Pipeline evidence for the report: durations, failure rates, SHA to artifact to deployed version mapping | RNF-17 | Taken from real Actions runs |

### @Gmoreira346 (requirements, accounts, ticketing, evidence)

| Window | Task | Requirements | Validation to include |
| --- | --- | --- | --- |
| Nov 24 - 25 | Housekeeping H1, H2; written proposals for Q-01, Q-02, Q-05 and account ownership for the team meeting | Q-01, 02, 05 | Answers recorded in `Structure.md` with source and date |
| Nov 25 - 26 | **005 spec/plan:** account creation, profiles, how identity and role reach each service | RF-15, RNF-11 | Contract review by all service owners |
| Nov 26 - 27 | **006 spec/plan:** ticket types, purchase with an idempotency key, events `TicketPurchased` | RF-08, 09, 18 | Duplicate-request result defined in the spec |
| Nov 27 - Dec 1 | **005 build**, **006 build** | RF-08, 09, 15, 18 | Authorization tests; retry produces one ticket (RNF-05) |
| Nov 30 - Dec 4 | **007 spec/plan/build:** validity decision, record successful validations, staff consultation, `TicketValidated` | RF-10, 11, 12 | Boundary and concurrency tests; repeated validation recorded once |
| Dec 2 - 4 | **011 history:** scope of RF-21 decided by the team, then retrieval of the agreed histories | RF-21, RNF-07 | Retrieval tests |
| Nov 24 - Dec 10 | Evidence and metrics: keep the prompt log complete; compile effort, autonomy, interventions, defects, rework and CI results for the report **(call)** | statement §5 | Every claim backed by a log entry or a run |

### @Paulo71092 (platform, production infrastructure, monitoring)

| Window | Task | Requirements | Validation to include |
| --- | --- | --- | --- |
| Nov 25 - 26 | **U6 platform skeleton:** RabbitMQ and gateway in `infra/dev/compose.yaml`; Spring Boot skeletons for `ticketing` and `notification` with `/health` and Dockerfile, with their owners | RNF-01, 02 | All services healthy locally and on `manao-vm01` |
| Nov 25 - 26 | **U5 shared-database layout** with @hramos08: schemas per service or one schema, per-service credentials | RNF-11, 16 | Decision recorded in `tech-stack.md` |
| Nov 25 - 27 | **U8 and 013 spec/plan (infrastructure):** production host, networks, persistent data, backups, monitoring design | RNF-08, 14 | Decision recorded with trade-offs |
| Nov 27 - Dec 4 | **013 build (infrastructure):** production host provisioned from versioned configuration, ready for @rodrigomanao's deploy | RNF-14 | Reprovision from the repository works |
| Dec 1 - 6 | **013 monitoring:** Prometheus, Grafana, Loki; dashboards for HTTP and event processing, on development and production | RNF-08 | A failure is detected and diagnosed from the dashboards |
| Dec 6 - 10 | Operational evidence for the report: monitoring screenshots, failures diagnosed; help with the video's failure scenarios | RNF-08 | Taken from the real deployment |

### @MikeCelos (notification, occupancy, resilience tests)

| Window | Task | Requirements | Validation to include |
| --- | --- | --- | --- |
| Nov 24 - 26 | Proposal for Q-03 (channel, delivery confirmation); **009 spec/plan:** subscriptions, preferences, matching affected passengers, idempotent consumers | RF-16, 17, Q-03 | Event contracts reviewed with @hramos08 |
| Nov 27 - Dec 2 | **009 build:** subscriptions API, RabbitMQ consumer with processed-event record, notifications on disruptions, then on schedule changes | RF-16, 17, 20 | Redelivery gives one notification; notification down does not affect core (RNF-03) |
| Nov 30 - Dec 4 | **008 spec/plan/build:** occupancy and capacity per trip from validation events, staff view, passenger rule as decided | RF-13, 14 | Capacity boundary tests; event replay is idempotent |
| Dec 1 - 7 | **012:** RNF-09 and RNF-10 targets set with the team; component-down, retry and duplicate tests; end-to-end suite with @rodrigomanao | RNF-03 to 06, 09, 10, 12 | Results recorded as evidence, not claims |
| Dec 7 - 10 | Fix issues the tests find; failure scenarios for the video | RNF-03 | |

### Everyone

| Window | Task |
| --- | --- |
| Nov 25 | Team meeting: H1, H2, U1 to U3, U5, U8 decided and recorded |
| Dec 1 | Integration checkpoint on the development deployment |
| Dec 7 - 10 | Final report sections for your area; team contributions and effort; video recording (passenger flows, component interactions, normal and failure scenarios, proof that it is the deployed version) |
| Before Dec 11 | Book the defense slot in Inforestudante; self- and peer-evaluation form |

## 5. Overload warnings

- **The two supporting services start from zero:** `ticketing` and `notification` have only a README.
  If the platform skeleton (U6) is late, 006 to 009 slip together. It must land by Nov 26.
- **@Gmoreira346 has the widest spread:** decisions, accounts, purchase, validation, history and the
  evidence compilation. If the Dec 1 checkpoint shows slippage, move 011 history to @hramos08 and the
  metrics compilation to @Paulo71092 after the monitoring work.
- **@rodrigomanao now carries the web and CI/CD together:** the web slices start from Plan ticks, so
  late contracts hit the web directly, and the 002 close-out and the production deploy compete for the
  same days (Nov 24 to 27, Dec 1 to 6). Staff pages (010d) are the likely casualty; keep their scope to
  what the staff requirements need. @Paulo71092 has the lightest load after U6 and is the first to help,
  for example with Playwright tests or staff pages.
- **Decisions gate code:** Q-01, Q-02, Q-03, Q-05 and the account-owner question block four features.
  Settling them on Nov 25 matters more than any single build task.
- **Single points of knowledge:** every feature is reviewed at least once by someone outside its
  stream, so everyone can defend the whole system.

## 6. Open items

- @MikeCelos has no role yet in `Pipeline.md` §4; the assignment in section 1.1 is a proposal.
- Production infrastructure (where, who has access, cost) is not decided; 013 cannot start its build
  before U8. The DEI VM `manao-vm01` is the development environment only, and its allocation expires
  on 2027-02-01.
- The statement does not mention payment; whether purchase involves any payment simulation is a team
  decision for 006.
- `tech-stack.md` lists email via SMTP and push notifications, while Q-03 is still open; one of them
  must be corrected.
- Team availability per week (other courses, exams) is not accounted for; durations are estimates,
  not measured effort.
