# Team plan: tasks, owners and timeline

Written 2026-11-24. Derived from [Structure.md](Structure.md) (RF-01 to RF-21, RNF-01 to RNF-18,
Q-01 to Q-08), the [project statement](Automated_Software_Development_Project_Complete.v1.0.pdf),
the [steering files](../.ai/steering/), the [constitution](Constituicao.md),
[Pipeline.md](Pipeline.md) and the repository as it is on `main` (commit `4a1c37e`).
Status on 2026-11-24: the constitution is ratified, ownership is confirmed by the team, and the open
questions Q-01 to Q-08 were answered in [Structure.md](Structure.md) §4.1. Q-08 was amended by the
team decision in §4.2 on 2026-11-30. Rate limiting at the gateway (TD-08) was recorded in §4.3 on
2026-12-08. Dates are still estimates.

**@Paulo71092 left the course on 2026-12-08.** What was his went to who had done it, by the commit and pull-request history (he authored 3 commits, all to `product.md`, and no pull request): 007 ticket validation to @hramos08 (every 007 commit, PR #103); the platform skeleton U6 (PR #81) and 013's infrastructure, production host, monitoring and backups (PRs #107, #110, #113) to @rodrigomanao. Older rows below keep his name where they record what was planned.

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

- [x] H1 Constitution ratified by the team on 2026-11-24 (version 1.0.0 in [Constituicao.md](Constituicao.md)); each member copies it to their `.specify/memory/constitution.md` (all)
- [x] H2 Ownership in section 1.1 confirmed by the team on 2026-11-24 (all)
- [ ] H3 Branch `PL7` (spec 001 T003 to T005 tests, `validation.md`) merged or closed; [specs README](../.ai/sdd/specs/README.md) status updated (@hramos08)
- [ ] H4 Every member's local Spec Kit points to `.ai/sdd/specs` ([Como-usar-Spec-Kit.md](Como-usar-Spec-Kit.md)) (all)
- [x] U1 Q-01 (ticket type rules) and Q-02 (data identifying a validation attempt) answered and recorded ([Structure.md](Structure.md) §4.1) -> unblocks 006, 007, 008
- [x] U2 Q-05 (passenger and staff profiles) answered; accounts and login in `core`, signed JWT verified locally by each service (TD-01) -> unblocks 005, 010 and every protected endpoint
- [x] U3 Q-03 answered: in-app notifications only; `tech-stack.md` corrected -> unblocks 009
- [ ] U4 Event contracts agreed: `DisruptionCreated`, `ScheduleChanged`, `TicketPurchased`, `TicketValidated`, `OccupancyChanged` (name, version, producer, consumers, id, timestamp, fields, delivery semantics, per `conventions.md`) -> unblocks 004, 008, 009
- [x] U5 Shared-database layout decided: one schema per service, shared credentials (TD-02) -> unblocks every new migration
- [x] U6 (taken over by @rodrigomanao on 2026-11-30, @Paulo71092 being busy with other projects; gateway: Nginx; merged in PR #81 and running on the development VM on 2026-12-01, see `Pipeline.md` §11) Platform skeleton: RabbitMQ and the API gateway (Traefik or Nginx) in `infra/dev/compose.yaml`; `ticketing` and `notification` with a Spring Boot skeleton, `/health`, Dockerfile, so CI builds and publishes them -> enables every *Built*/*Dev* box of 006 to 009
- [ ] U7 Q-08 amended (three real Metro Mondego lines and official timetables, 2026-11-30); verified seed dataset still to be delivered by @hramos08 -> unblocks 003 and the passenger pages
- [x] U8 Production infrastructure decided: separate DEI VM `metro-prod` (`10.17.0.243`, `10.17.0.202` since the DEI maintenance of 2026-11-26) (Q-07); credentials kept outside the repository -> unblocks 013

### Features

Owner in brackets. Each feature has four boxes: Spec, Plan, Built, Dev. Features 001 and 002 already
exist; 003 onwards are new Spec Kit features. **Every feature is full stack:** its owner builds the
backend (API, events, migrations) **and** its web pages (passenger and staff), so every member works on
both sides (decision of 2026-11-24). 010 only provides the shared web foundation the pages plug into.

#### Existing
- **001 consulta-paragens-ordenadas** [@hramos08] | Start after: H3
  - [x] Spec (D-01 ratified; A-01 superseded on 2026-11-30)  - [x] Plan (initial T002 contract; direction-aware v2 contract added for 003)  - [x] Built (original one-sequence scope implemented; direction extension pending in 003)  - [ ] Dev
- **002 ci-cd-pipeline** [@rodrigomanao] | Start after: none
  - [x] Spec  - [x] Plan  - [x] Built (all tasks done on 2026-11-30 and 2026-12-01: permission tests, failed-deploy exercise, rollback, Maven Wrapper, Dependabot; T026 for U6 partly done; `Pipeline.md` §6, §9, §11)  - [x] Dev (DEI VM, commit `26de864`, 2026-11-16)

#### Web foundation
- **010 web-foundation** [@rodrigomanao] | Start after: none
  - [x] Spec  - [x] Plan  - [x] Built  - [ ] Dev
  - 2026-12-04: spec written after the code (`.ai/sdd/specs/010-web-foundation/`). Hand-written clients instead of generated ones (D-1); 010 owns `proxy.ts` and the session code from 005 (D-2); common not-found, error and loading pages added (D-3). Playwright smoke test after each deployment to development (D-4, answers O-01). Server actions behind the gateway already work (O-02, fixed in `98f4292`). Open: check on the development deployment (T016, T019).
  - Layout and navigation for the passenger area and the staff area, TypeScript clients generated from each service's OpenAPI, login state and route guard by profile (Q-05), common error and "service unavailable" states (RNF-03, RNF-18). Each feature owner adds their pages on top.

#### Network and history (`core` + web) — @hramos08
- **003 network-and-timetables** [@hramos08] | Start after: 001 Plan, U7
  - [x] Spec  - [x] Plan  - [x] Built (API)  - [x] Built (passenger pages: network, lines, timetables)  - [x] Built (staff pages: network and timetable maintenance)  - [ ] Dev
  - 2026-12-07: staff maintenance merged in PR #101 (2026-12-03); T023 `ScheduleChanged` merged in PR #102 (2026-12-04). T024 (comparison with the official PDFs) removed on 2026-12-08 by team decision, not run. Open: team confirmation of D-1 to D-11 and O-01 to O-03, and Dev (deployments of #101 and #102 green, Deploy runs on `2c1dbd9` and `506f37d`, but the feature's own check on the development VM is not recorded).
  - RF-01, RF-03, RF-04, network part of RF-18. The specification defines weekdays, Saturdays, Sundays/holidays, both directions, and the official sources. A-01 was superseded on 2026-11-30; the feature 003 plan defines the direction-aware extension to feature 001's data and API. Timetable changes follow Q-06.
- **011 history** [@hramos08] | Start after: 004 Built, 007 Built
  - [x] Spec (scope per TD-06)  - [x] Plan  - [x] Built (API)  - [x] Built (staff history page; passenger "my history") (PR #104, 2026-12-05)  - [ ] Dev
  - 2026-12-07: open T029 (scenarios in the browser; checked through the API on 2026-12-05) and Dev.

#### Disruptions and notifications (`core`, `notification` + web) — @MikeCelos
- **004 disruptions** [@MikeCelos] | Start after: 003 Plan, U4
  - [x] Spec  - [ ] Plan (approval of the plan by every affected owner not recorded; T002 open)  - [x] Built (API and `DisruptionCreated`) (PR #99, 2026-12-03)  - [x] Built (passenger notices; staff disruption pages) (PRs #99, #100)  - [ ] Dev (T037)
  - 2026-12-07: built by @Gmoreira346 (ownership, 009 O-02). Open: T002, T036, T037.
  - RF-05 and RF-19 are one requirement (TD-07); the spec cites both. Display rules per disruption type are in Q-04. The code lives in `core`, so @hramos08 reviews its migrations.
- **009 subscriptions-and-notifications** [@MikeCelos] | Start after: U3, U4, U6; matching on disruptions needs 004 Plan
  - [x] Spec  - [ ] Plan (approval of the plan by every affected owner not recorded; T002 open)  - [x] Built (API, consumer, disruption notifications) (PR #102, 2026-12-04)  - [x] Built (subscriptions, preferences and inbox pages) (PR #102)  - [x] Other events wired (schedule changes, after 003 Built) (`ScheduleChanged`, PR #102)  - [ ] Dev (T037)
  - 2026-12-07: built by @Gmoreira346 (ownership, 009 O-02). Open: T002, T036, T037.

#### Accounts and tickets (`core`, `ticketing` + web) — @Gmoreira346
- **005 accounts-and-access** [@Gmoreira346] | Start after: U2
  - [x] Spec (PR #66, reviewed by @hramos08)  - [ ] Plan (merged in PR #66 but approved only by @hramos08; the token contract is final for implementation, see section 6)  - [x] Built (accounts, login and JWT in `core`) (PR #67; Deploy dev run 45866910507)  - [x] Built (register, login and profile pages)  - [ ] Dev (T030)
- **006 ticket-types-and-purchase** [@Gmoreira346] | Start after: U1, U6, 005 Plan
  - [x] Spec  - [ ] Plan (approval of the plan by every affected owner not recorded; T002 open)  - [x] Built (API and `TicketPurchased`) (PR #97, 2026-12-02)  - [x] Built (purchase and "my tickets" pages; staff ticket-type page) (PRs #97, #98)  - [ ] Dev (T026)
  - No payment simulation: a purchase is confirmed immediately, with an idempotency key (TD-03). Ticket types per Q-01.

#### Validation (`ticketing` + web) — @hramos08 (was @Paulo71092 until 2026-12-08)
- **007 ticket-validation** [@hramos08] | Start after: 006 Plan (contract), 006 Built (code)
  - [x] Spec  - [ ] Plan (approval of the plan by every affected owner not recorded)  - [x] Built (API and `TicketValidated`) (PR #103, 2026-12-04)  - [x] Built (validator page; staff validation-activity page) (`/account/validate`, `/staff/validations`, PR #103)  - [ ] Dev (T022)
  - Validation data and idempotency per Q-02.

#### Occupancy (`ticketing` + web) — @rodrigomanao
- **008 occupancy** [@rodrigomanao] | Start after: 007 Plan, U4
  - [x] Spec  - [ ] Plan (approval of the plan by every affected owner not recorded)  - [x] Built (API and `OccupancyChanged`) (PRs #92, #93)  - [x] Built (staff occupancy dashboard; passenger Low/Medium/High label) (PRs #92, #98)  - [ ] Dev (T031)
  - 2026-12-07: counts 007's real `TicketValidated` since PR #103 (T032 checked on `make up`: a validation in 007's page shows on the staff board). Open: T031 (Dev).
  - Occupancy is counted from validations; passengers see Low, Medium or High (TD-04).

#### Operations and verification
- **012 integration-and-resilience-tests** [@hramos08 coordinates; each owner writes the tests for their feature] | Start after: each scenario's features Built
  - [ ] Spec (targets per TD-05)  - [ ] Plan
  - [ ] End-to-end tests (Playwright) for consultation, purchase, validation, subscription Built (RNF-12, RNF-18)
  - [ ] Component-down tests: notification down, core consultation still works Built (RNF-03)
  - [ ] Retry and duplicate tests: no double ticket, validation or notification Built (RNF-04, RNF-05, RNF-06)
  - [ ] Dev (run against the development deployment, results recorded)
  - 2026-12-08 (AI at @rodrigomanao's request; for review by @hramos08 and the feature owners): spec, plan and tasks in `.ai/sdd/specs/012-integration-and-resilience-tests/`; Playwright `e2e/passenger.spec.ts` (consultation, purchase, validation, subscription, notification, error messages) and `tests/resilience/resilience.sh` (notification and ticketing down, event while a consumer is down, duplicate purchase, validation and event, core crash and recovery) pass on `make up`; RNF-09 by `tests/performance/` (PR #107). Not yet run on development.
- **013 production-and-observability** [@rodrigomanao: deployment pipeline, infrastructure and monitoring (the last two were @Paulo71092's until 2026-12-08)] | Start after: U8, 002 Built
  - [x] Spec  - [x] Plan (deployment strategy chosen and justified: rolling, blue-green, canary, shadow or A/B) (recreate with promotion, 002 D-07, justified in 013 `plan.md` D-1; PR #110)
  - [x] Production host provisioned and reproducible: Compose, networks, persistent data, backups (@rodrigomanao) Built (RNF-14) (`infra/dev/compose.yaml` and `deploy.sh` on both VMs; daily dumps and one before each deployment, restore checked; PRs #110, #113)
  - [x] Production environment with approval gate and promotion of the tested SHA-tagged images (@rodrigomanao) Built (RNF-13, RNF-17) (D-08: manual *Promote to production* of a commit that passed development; a failed one is refused, run 46529123215; 002 T025)
  - [x] Post-deployment validation and rollback exercised (@rodrigomanao) Built (RNF-15) (on development, 2026-11-30: failed deployment returned automatically, manual rollback there and back; 002 T016, T024; on production 2026-12-08, runs 48159785043 and 48160774815, 013 T013)
  - [x] Prometheus, Grafana and Loki deployed with dashboards for services and events (@rodrigomanao) Built (RNF-08) (on development and production since 2026-12-08; 013 T011, T012)
  - 2026-12-07 (@rodrigomanao, branch `013-https`): HTTPS at the gateway on both VMs, with a self-signed certificate made on each VM by `deploy.sh`; HTTP redirects (RNF-11; `Pipeline.md` §11). Checked locally; not yet on the VMs.
  - 2026-12-08 (AI at @rodrigomanao's request; review by @Paulo71092 planned, who has since left; reviewer to be named): spec, plan (strategy = 002 D-07, justified) and tasks in `.ai/sdd/specs/013-production-and-observability/`; Prometheus, blackbox probe, Loki with Alloy, and Grafana with *Services* and *Events* dashboards; daily database dumps and one before each deployment, restore checked; all on `make up`. HTTPS and the rate limits checked on the development VM after #107. Not yet on the VMs.
  - [x] Production running the final version (statement, final delivery) (`49094cc`, promoted 2026-12-08, run 48158766781; to be promoted again if code changes before the delivery)

### Milestone gates

- [ ] Contracts frozen, Nov 27: U1 to U6 ticked; Plan ticked for 003 to 007 and 009
- [ ] Integration checkpoint, Dec 1: consultation, disruption, purchase, validation and disruption notification work end to end on the development deployment; list what will miss the final delivery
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

### 1.1 Ownership (full-stack slices, 2026-11-24)

| Member | Features (backend and web pages) | RF | Also |
| --- | --- | --- | --- |
| @hramos08 | 001 ordered stops, 003 network and timetables, 011 history, 007 ticket validation (built by him; owner since 2026-12-08) | RF-01, RF-02, RF-03, RF-04, RF-18 (network), RF-21, RF-10, RF-11, RF-12 | Coordinates 012; reviews every `core` migration |
| @MikeCelos | 004 disruptions, 009 subscriptions and notifications | RF-05, RF-06, RF-07, RF-16, RF-17, RF-19, RF-20 | |
| @Gmoreira346 | 005 accounts and access, 006 ticket types and purchase | RF-08, RF-09, RF-15, RF-18 (ticket information) | Requirements; evidence and metrics compilation; final report coordination |
| @Paulo71092 | left the course on 2026-12-08 | | His 007 went to @hramos08; U6 and 013's infrastructure and monitoring to @rodrigomanao |
| @rodrigomanao | 008 occupancy, 010 web foundation | RF-13, RF-14 | CI/CD (002) and all of 013 (deployment, infrastructure, monitoring, backups); platform skeleton U6 |

Why this split: the team asked that every member does backend **and** the frontend of the same
feature, so that everyone understands a whole slice of the system for the individual defense. The
slices follow the event chain: network (@hramos08) -> disruptions -> notifications (@MikeCelos);
accounts -> purchase (@Gmoreira346) -> validation (@Paulo71092) -> occupancy (@rodrigomanao). The
members who also carry infrastructure or CI/CD (@Paulo71092, @rodrigomanao) get one smaller feature
each. @rodrigomanao also owns the web foundation (010) because he already set up the Next.js app.
Replaces the split confirmed earlier the same day (H2), where backend and frontend had separate owners.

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
| Merge or close `PL7` and update the specs README status (H3) | @hramos08 | Nov 25 |
| Point every local Spec Kit to `.ai/sdd/specs` (H4) | all | Nov 25 |
| Run the permission tests of `Pipeline.md` §6 (002 T006) and the failed-deploy exercise (002 T016) | @rodrigomanao | Nov 27 |

## 2. Feature catalogue and dependencies

| # | Feature (`.ai/sdd/specs/`) | Owner | Requirements | Depends on | Needed for |
| --- | --- | --- | --- | --- | --- |
| 001 | `consulta-paragens-ordenadas` | @hramos08 | RF-02, RF-01 | none | 003 |
| 002 | `ci-cd-pipeline` | @rodrigomanao | RNF-11 to RNF-17 (Milestone 2 baseline) | none | every Dev box, 013 |
| 003 | `network-and-timetables` | @hramos08 | RF-01, RF-03, RF-04, RF-18 (network) | 001, 010, Q-08 | 004, 008, 009 |
| 004 | `disruptions` | @MikeCelos | RF-05, RF-06, RF-07, RF-19, RF-20 (publication) | 003, Q-04, Q-06, event contracts | 009, 011 |
| 005 | `accounts-and-access` | @Gmoreira346 | RF-15, RNF-11 (access by profile) | Q-05, TD-01, 010 | 006, 009, every staff page |
| 006 | `ticket-types-and-purchase` | @Gmoreira346 | RF-08, RF-09, RF-18 (ticket information), RNF-05, RNF-06 | 005, Q-01, TD-03, platform skeleton | 007 |
| 007 | `ticket-validation` | @hramos08 (was @Paulo71092) | RF-10, RF-11, RF-12, RNF-05 | 006, Q-01, Q-02 | 008, 011 |
| 008 | `occupancy` | @rodrigomanao | RF-13, RF-14 | 007 events, 003 trips, TD-04 | |
| 009 | `subscriptions-and-notifications` | @MikeCelos | RF-16, RF-17, RF-20 (notification), RNF-03, RNF-05 | 004, 005, Q-03, event contracts | |
| 010 | `web-foundation` | @rodrigomanao | RNF-18; route guard per Q-05 | 002 | every page of 001, 003 to 009, 011 |
| 011 | `history` | @hramos08 | RF-21, RNF-07 (scope per TD-06) | 004, 007, 009 | final report |
| 012 | `integration-and-resilience-tests` | @hramos08 (coordination), all | RNF-03 to RNF-06, RNF-09, RNF-10, RNF-12 | features landing | final delivery |
| 013 | `production-and-observability` | @rodrigomanao (deployment, infrastructure, monitoring; the last two were @Paulo71092's) | RNF-08, RNF-13 to RNF-15, RNF-17 | 002, production infrastructure | final delivery |

### Critical path and unblockers

The critical path is **U6 + 010 -> 005 -> 006 -> 007 -> 008**: `ticketing` and `notification` have no
code today, and every page needs the web foundation. The decisions were taken on 2026-11-24 (rows
marked done); these interim artifacts let people start in parallel and must be delivered first:

| Unblocker | From | To | By |
| --- | --- | --- | --- |
| Q-01, Q-02, Q-05 and account ownership decided (done, 2026-11-24) | @Gmoreira346 | everyone | Nov 24 |
| Event contracts for the five events in `tech-stack.md` | producers: @MikeCelos (`DisruptionCreated`), @hramos08 (`ScheduleChanged`), @Gmoreira346 (`TicketPurchased`), @Paulo71092 (`TicketValidated`; @hramos08 since 2026-12-08), @rodrigomanao (`OccupancyChanged`) | consumers | Nov 26 |
| RabbitMQ and gateway in Compose; `ticketing` and `notification` skeletons building in CI | @Paulo71092 with service owners (done by @rodrigomanao, U6, PR #81); CI matrix and deploy by @rodrigomanao | @Gmoreira346, @Paulo71092, @rodrigomanao, @MikeCelos | Nov 26 |
| Web foundation: layout, generated clients, route guard (010) | @rodrigomanao | every feature owner | Nov 27 |
| Seed network and timetable data (real Metro Mondego lines and official schedules, per amended Q-08) | @hramos08 | everyone | Nov 27 |
| Q-03 notification channel and production infrastructure (U8) decided (done, 2026-11-24) | @Gmoreira346 | 009, 013 | Nov 24 |

## 3. Timeline

Dates are 2026. Today is Tuesday 24 November; there are 17 days to the final delivery.

| Window | Phase | Goal |
| --- | --- | --- |
| Nov 24 - 25 | Decide | Done on Nov 24: constitution, ownership, open questions Q-01 to Q-08; housekeeping H3, H4 remain |
| Nov 25 - 27 | A. Specify and plan | Spec and Plan for 003 to 007 and 009; contracts frozen; platform skeleton running |
| Nov 27 - Dec 4 | B. Build | Vertical slices: network and disruptions, accounts, purchase, validation, notifications, web pages |
| Dec 1 | Integration checkpoint | Everything on the development deployment; list what will miss the deadline |
| Dec 4 - 7 | C. Production and hardening | Production with the chosen strategy, monitoring, resilience and end-to-end tests |
| Dec 7 - 10 | D. Evidence and report | Metrics, critical analysis, report, video, defense booking |
| Dec 11 | Final delivery | Submission; production running the delivered version |

Priority if time runs out: consultation (RF-01 to RF-04) and disruptions (RF-05 to RF-07), then purchase
and validation (RF-08 to RF-11), then notifications (RF-16, RF-17), then staff consultation of usage
and occupancy (RF-12 to RF-14), then history (RF-21, a candidate requirement). Anything not delivered
is reported as not delivered, with the reason.

## 4. Tasks per person

Each line is a Spec Kit unit of work. "Spec/plan" means steps 1 to 5 of section 1.2, "build" means
steps 6 and 7. "Build" always includes the feature's web pages, with Vitest component tests and a
Playwright test of the main flow.

### @hramos08 (network, timetables, history)

| Window | Task | Requirements | Validation to include |
| --- | --- | --- | --- |
| Nov 24 - 25 | Housekeeping H3: merge or close `PL7`; 001 T002 contract | RF-02 | 001 tests green in CI |
| Nov 25 - 26 | **003 spec/plan:** lines, stops, timetables, trips, service-day variations, both directions, passenger and staff pages; official Metro Mondego sources (amended Q-08) | RF-01, 03, 04, 18 | Source entries and seed data reviewed by the team |
| Nov 26 | Event contract `ScheduleChanged` | RNF-02 | Contract review by @MikeCelos |
| Nov 26 - Dec 1 | **001 build** (T006 API, T007 page) and **003 build:** API, passenger network and timetable pages, staff maintenance pages | RF-01 to 04, 18 | Integration tests with Testcontainers PostgreSQL; official schedules across the specified service days and directions; E2E consultation |
| Dec 1 - 4 | **011 spec/plan/build:** history API and staff history page; passenger "my history" | RF-21, RNF-07 | Retrieval tests |
| Dec 1 - 7 | **012 coordination:** targets per TD-05, component-down and duplicate scenarios, collect each owner's tests into one suite | RNF-03 to 06, 09, 10, 12 | Results recorded as evidence, not claims |
| Dec 7 - 10 | Fixes, review backlog, report sections on domain and data model, defense preparation | | |

### @MikeCelos (disruptions, notifications)

| Window | Task | Requirements | Validation to include |
| --- | --- | --- | --- |
| Nov 25 - 26 | **004 spec/plan:** disruption scope (line, stop, trip, period), display rules (Q-04), staff pages, event `DisruptionCreated` | RF-05 to 07, 19, 20 | Contract reviewed by @hramos08 |
| Nov 26 - 27 | **009 spec/plan:** subscriptions, preferences, matching affected passengers, in-app inbox (Q-03), idempotent consumers | RF-16, 17 | Event contracts reviewed with @hramos08 |
| Nov 27 - Dec 1 | **004 build:** API in `core`, reliable event publication, passenger notices, staff create/edit/close pages | RF-05 to 07, 19, 20 | Duplicate-publish and broker-down tests (RNF-04, RNF-05); E2E disruption shown to passengers |
| Nov 30 - Dec 4 | **009 build:** subscriptions API, RabbitMQ consumer with processed-event record, subscription, preference and inbox pages; then schedule-change notifications | RF-16, 17, 20 | Redelivery gives one notification; notification down does not affect core (RNF-03); E2E disruption -> notification |
| Dec 4 - 10 | Fixes, failure scenarios for the video, report sections on events and notifications | RNF-03 | |

### @Gmoreira346 (accounts, tickets, evidence)

| Window | Task | Requirements | Validation to include |
| --- | --- | --- | --- |
| Nov 24 | Done: H1, H2, decisions Q-01 to Q-08 and TD-01 to TD-07 | Q-01 to 08 | Recorded in `Structure.md` §4.1 with source and date |
| Nov 25 - 26 | **005 spec/plan:** account creation and login in `core`, passenger and staff profiles, signed JWT verified by each service (TD-01), register/login/profile pages | RF-15, RNF-11 | Contract review by all service owners |
| Nov 26 - 27 | **006 spec/plan:** ticket types, purchase with an idempotency key, `TicketPurchased`, purchase and ticket pages | RF-08, 09, 18 | Duplicate-request result defined in the spec |
| Nov 27 - Dec 1 | **005 build:** API and pages | RF-15, RNF-11 | Authorization tests per profile; E2E register and login |
| Nov 30 - Dec 4 | **006 build:** API, purchase and "my tickets" pages, staff ticket-type page | RF-08, 09, 18 | Retry produces one ticket (RNF-05); E2E purchase, including a retried purchase |
| Nov 24 - Dec 10 | Evidence and metrics: keep the prompt log complete; compile effort, autonomy, interventions, defects, rework and CI results for the report | statement §5 | Every claim backed by a log entry or a run |

### @Paulo71092 (validation, platform, production infrastructure, monitoring)

Left the course on 2026-12-08. The rows below are the plan as written; 007 was done by @hramos08, and U6 and the 013 rows by @rodrigomanao.

| Window | Task | Requirements | Validation to include |
| --- | --- | --- | --- |
| Nov 25 - 26 | **U6 platform skeleton:** RabbitMQ and gateway in `infra/dev/compose.yaml`; Spring Boot skeletons for `ticketing` and `notification` with `/health` and Dockerfile | RNF-01, 02 | All services healthy locally and on `manao-vm01` |
| Nov 25 - 27 | **013 spec/plan (infrastructure):** production host `10.17.0.243`, networks, persistent data, backups, monitoring design | RNF-08, 14 | Decision recorded with trade-offs |
| Nov 27 - 28 | **007 spec/plan:** validity decision per Q-01, attempt data and idempotency per Q-02, `TicketValidated`, validator page, staff validation-activity page | RF-10, 11, 12 | Contract reviewed by @Gmoreira346 and @rodrigomanao |
| Nov 30 - Dec 4 | **007 build:** API and pages | RF-10, 11, 12 | Boundary and concurrency tests; repeated request recorded once; E2E validation |
| Nov 27 - Dec 4 | **013 build (infrastructure):** production host provisioned from versioned configuration, ready for @rodrigomanao's deploy | RNF-14 | Reprovision from the repository works |
| Dec 2 - 6 | **013 monitoring:** Prometheus, Grafana, Loki; dashboards for HTTP and event processing | RNF-08 | A failure is detected and diagnosed from the dashboards |
| Dec 6 - 10 | Operational evidence for the report; help with the video's failure scenarios | RNF-08 | Taken from the real deployment |

### @rodrigomanao (occupancy, web foundation, CI/CD and deployment)

| Window | Task | Requirements | Validation to include |
| --- | --- | --- | --- |
| Nov 24 - 27 | **002 close-out:** permission tests T006, failed-deploy exercise T016, official Maven Wrapper T017, Dependabot T018 | RNF-11, 15 | Real run URLs and SHAs in `Pipeline.md` |
| Nov 25 - 27 | **010 spec/plan/build:** layout, navigation, generated TypeScript clients, route guard by profile, common error states | RNF-03, 18 | Vitest tests; one Playwright smoke test in CI |
| Nov 26 | `ticketing` and `notification` in the CI matrix and in the development deploy, once the skeletons exist (U6) | RNF-13 | Both services built, published and healthy on `manao-vm01` |
| Nov 27 - 28 | **013 spec/plan (deployment):** deployment strategy and its justification, production environment with approval gate, secrets in the GitHub environment | RNF-13 to 15, 17 | Decision recorded with trade-offs |
| Nov 30 - Dec 4 | **008 spec/plan/build:** occupancy per trip from `TicketValidated`, `OccupancyChanged`, staff dashboard, passenger level label | RF-13, 14 | Capacity boundary tests; event replay is idempotent; E2E label shown |
| Dec 2 - 7 | **013 build (deployment):** promotion of the SHA-tagged images tested in development, post-deployment validation, automatic rollback (deferred from D-05) | RNF-13 to 15, 17 | Rollback exercise; not called available before it is exercised |
| Dec 7 - 10 | Pipeline evidence for the report: durations, failure rates, SHA to artifact to deployed version mapping | RNF-17 | Taken from real Actions runs |

### Everyone

| Window | Task |
| --- | --- |
| Nov 24 | Done: H1, H2, U1 to U3, U5, U8 decided and recorded |
| Nov 27 - Dec 4 | Failure tests for your own feature (timeouts, retries, duplicates), handed to @hramos08 for 012 |
| Dec 1 | Integration checkpoint on the development deployment |
| Dec 7 - 10 | Final report sections for your area; team contributions and effort; video recording (passenger flows, component interactions, normal and failure scenarios, proof that it is the deployed version) |
| Before Dec 11 | Book the defense slot in Inforestudante; self- and peer-evaluation form |

## 5. Overload warnings

- **The two supporting services start from zero:** `ticketing` and `notification` have only a README.
  If the platform skeleton (U6) is late, 006 to 009 slip together. It must land by Nov 26.
- **Every page needs the web foundation:** 010 must land by Nov 27, before the feature builds start;
  until then owners can build their APIs first.
- **@rodrigomanao and @Paulo71092 carry infrastructure as well as a feature:** if the Dec 1 checkpoint
  shows slippage, @hramos08 (whose 001 is mostly done) helps with 008 or 007 pages.
- **@MikeCelos has the longest chain:** 004 must reach Plan by Nov 26 so that 009 can match on
  disruptions; if 009 slips, schedule-change notifications are dropped first.
- **@Gmoreira346 also carries the evidence compilation:** if 006 slips, move the metrics compilation to
  @Paulo71092 after the monitoring work (he has left; the team to decide who, if needed).
- **Decisions are taken, contracts are next:** with Q-01 to Q-08 answered, the event contracts (U4) and
  the platform skeleton (U6) are what now gate the build. They must land by Nov 26.
- **Single points of knowledge:** every feature is reviewed at least once by someone outside its
  slice, so everyone can defend the whole system.

## 6. Open items

- **Assumptions of 005 that other owners adapt to (2026-11-26).** O-01 to O-03 were not answered, so the
  005 owner recorded assumed answers in `.ai/sdd/specs/005-accounts-and-access/plan.md`:
  - @hramos08: 005 enables the datasource and Flyway in `core` (schema `core`, `V1` included); new `core`
    migrations continue from `V3`.
  - @rodrigomanao: the web keeps the token in an `HttpOnly` cookie handled by server code; 005 adds
    `lib/session.ts`, `app/api/session/` and `proxy.ts`, which 010 absorbs. Please review the change to
    `deploy-dev.yml` that passes the new secrets (005 T028).
  - the owners of `ticketing` and `notification` (@Paulo71092 then; now @Gmoreira346, @hramos08 and @MikeCelos): they verify tokens as in
    `contracts/access-token.md` (version 1), with the public key from the `METRO_JWT_PUBLIC_KEY`
    configuration; production gets the same three names in 013.
  A change to any of these goes through a pull request that also updates that plan.
- `Pipeline.md` §4 still shows the roles proposed on 2026-11-10; it should be aligned with section 1.1.
- Production runs on the DEI VM `metro-prod` (`10.17.0.202` since 2026-11-26; DHCP address). Its access credentials must stay out of the repository;
  the deploy will use secrets of a GitHub `production` environment. The development VM `manao-vm01`
  allocation expires on 2027-02-01.
- The decisions of 2026-11-24 were chosen for simplicity; any later change follows the constitution
  (reason, impact, recorded decision).
- Team availability per week (other courses, exams) is not accounted for; durations are estimates,
  not measured effort.
