# Implementation Plan: Accounts and Access

**Branch**: `005-accounts-and-access` | **Date**: 2026-11-24 | **Spec**: [spec.md](spec.md)
**Input**: Feature specification from `.ai/sdd/specs/005-accounts-and-access/spec.md`
**Status**: Merged in PR #66 (approved by @hramos08); open questions answered by assumption on 2026-11-26;
token contract version 1 final for implementation (see "Open Questions")

## Summary

Passengers register and sign in, seeded staff sign in, and every protected operation in the system checks
the caller's profile itself (RF-15, RNF-11, Q-05). `core` owns accounts and issues an RS256-signed JWT
valid for 8 hours; `ticketing` and `notification` verify it locally with `core`'s public key from their own
configuration, so they keep working when `core` is down (TD-01, FR-008). The web application adds register,
sign-in and profile pages and keeps the token in an `HttpOnly` cookie handled by Next.js route handlers.
Details and alternatives: [research.md](research.md).

## Technical Context

**Language/Version**: Java 21 (`core`); TypeScript 5.9 on Node 22 (`web`)
**Primary Dependencies**: Spring Boot 4.1.1 with `spring-boot-starter-security` and
`spring-boot-starter-oauth2-resource-server` (Nimbus JOSE for signing and verifying), `spring-boot-starter-jdbc`
with `JdbcClient` (P-11), Flyway; Next.js 16.4.6, React 19
**Storage**: shared PostgreSQL 17, table `core.account` (TD-02), migration `V2__create_account.sql`
**Testing**: JUnit 5, `@WebMvcTest` with Spring Security test support, Testcontainers PostgreSQL for the
migration and repository (tech-stack.md); Vitest and Testing Library for pages; Playwright when 010 adds it
**Target Platform**: Linux containers on the DEI VMs (development `manao-vm01`, production `10.17.0.243`)
**Project Type**: web service (`core`) and web application (`web`)
**Performance Goals**: registration and first sign-in in under 2 minutes for a person (SC-001); no
technical target beyond TD-05 (sign-in is not a consultation or validation)
**Constraints**: no passwords or tokens in logs or responses (FR-012); private key only from a secret
(P-03); verification must not call `core` (FR-008)
**Scale/Scope**: demonstration scale (TD-05 normal load: 20 concurrent users); 5 operations on 4 paths
(the contract calls the sign-in operation "login"), 3 pages (sign-in is shared by both profiles, A-04)

## Constitution Check

*GATE: checked before research and again after design (2026-11-24). Result: pass.*

| Principle | Check | Result |
|---|---|---|
| I. Traceable requirements | Every FR cites RF-15, RNF-11, Q-05, TD-01 or C-01 to C-03; decisions P-01 to P-10 recorded with rationale | Pass |
| II. Vertical deliveries | Backend, contract and web pages in one feature; demonstrable on the development deployment | Pass |
| III. Distributed boundaries and contracts | Token and API contracts in [contracts/](contracts/); `core` owns the table; others use the token only | Pass |
| IV. Failures, consistency, repetition | Duplicate registration (P-09), `core` down (P-02), expired token, 401 vs 403 | Pass |
| V. Independent verification of AI | Tests listed in [quickstart.md](quickstart.md); results go to `validation.md` | Pass |
| VI. CI and delivery | Uses the existing CI for `core` and `web`; new secrets only in GitHub environments | Pass |
| VII. Observable and reproducible operations | Keys and staff seed from configuration; correlation id in errors and logs | Pass |
| VIII. Evidence and shared knowledge | Prompt-log entries; contract reviewed by all service owners | Pass |

No violations; Complexity Tracking is empty.

## Decisions (local to this plan)

| Id | Decision | Details |
|---|---|---|
| P-01 | RS256 JWT issued by `core` | [research.md](research.md#p-01--token-format-and-signature) |
| P-02 | Public key as configuration of each service (`METRO_JWT_PUBLIC_KEY`); JWKS endpoint for tests only | [research.md](research.md#p-02--distributing-the-public-key) |
| P-03 | Private key from secret `CORE_JWT_PRIVATE_KEY`; `core` does not start without it | [research.md](research.md#p-03--signing-key-provisioning) |
| P-04 | BCrypt; password 8 to 72 characters | [research.md](research.md#p-04--password-storage) |
| P-05 | Spring Security, stateless, bearer tokens | [research.md](research.md#p-05--security-framework-in-core) |
| P-06 | Token in an `HttpOnly` cookie set by Next.js route handlers (assumed answer to O-02, 2026-11-26) | [research.md](research.md#p-06--token-handling-in-the-web-application) |
| P-07 | Staff seed from secret `STAFF_SEED_ACCOUNTS` at startup | [research.md](research.md#p-07--staff-seed-accounts) |
| P-08 | Only the name is editable | [research.md](research.md#p-08--editable-profile-data) |
| P-09 | Unique lower-cased email; duplicate -> `409` | [research.md](research.md#p-09--duplicate-registrations) |
| P-10 | `core.account` via `V2__create_account.sql` in schema `core` | [research.md](research.md#p-10--database-and-migrations) |
| P-11 | Data access with Spring `JdbcClient`, no JPA | [research.md](research.md#p-11--data-access) |
| P-12 | After sign-in, passengers land on `/account` (profile page, T027) and staff on `/staff` (a minimal page that 010 or the staff features fill in later); `proxy.ts` (T024) guards both | Decided by the feature owner (@Gmoreira346), 2026-11-28: the spec names a "passenger area" and a "staff area" but no path |

## Open Questions (answered by assumption, 2026-11-26)

By 2026-11-26 the other members had not answered O-01 to O-03 and had not started 010 or U6. To keep the
critical path moving, the feature owner (@Gmoreira346) took the answers below as **assumptions**. They are
not team agreements: the named members adapt their features to them, or propose a change through a pull
request that also updates this table (constitution, Governance).

| Id | Question | Assumed answer (2026-11-26) | Who adapts |
|---|---|---|---|
| O-01 | Who enables the datasource and Flyway in `core`, and does `V1` move to schema `core`? | **005 enables them** (T005): `spring.flyway.schemas=core`, `spring.flyway.default-schema=core`, datasource from the variables already in `infra/dev/compose.yaml`. `V1` (ordered stops) also runs in schema `core`; it has never been applied in a shared environment, so nothing is lost. | @hramos08 (001, 003): new `core` migrations continue from `V3` |
| O-02 | Does the web keep the token in an `HttpOnly` cookie handled by server code? | **Yes (P-06).** 005 adds the minimum the pages need: session helpers in `Frontend/apps/web/lib/session.ts`, route handlers in `Frontend/apps/web/app/api/session/`, and the route guard in `Frontend/apps/web/proxy.ts`. | @rodrigomanao (010): moves or wraps these into the web foundation; every page calls services from server code with the session helper |
| O-03 | Who provisions the keys and the staff seed? | **Development (005):** the feature owner generates a dev RSA key pair outside the repository and creates, in the GitHub `development` environment, the **secrets** `CORE_JWT_PRIVATE_KEY` and `STAFF_SEED_ACCOUNTS` and the **variable** (not secret) `METRO_JWT_PUBLIC_KEY`. T028 passes them through `infra/dev/compose.yaml` and `deploy-dev.yml`. **Production:** the same three names in the `production` environment, created in 013. | @rodrigomanao (deploy workflow review; production in 013), @Paulo71092 (production host; @rodrigomanao since 2026-12-08), @MikeCelos and @Paulo71092 (`notification`, `ticketing`; for `ticketing` now @Gmoreira346 and @hramos08 read `METRO_JWT_PUBLIC_KEY`) |

**Status of the token contract**: PR #66 was approved by @hramos08 only. [contracts/access-token.md](contracts/access-token.md)
is treated as **version 1, final for implementation**; `ticketing` and `notification` implement it as
written, and any change needs a new contract version agreed by every consumer.

## Project Structure

### Documentation (this feature)

```text
.ai/sdd/specs/005-accounts-and-access/
├── spec.md
├── plan.md              # this file
├── research.md          # decisions P-01 to P-10
├── data-model.md        # core.account
├── quickstart.md        # how to validate
├── contracts/
│   ├── accounts-api.yaml   # OpenAPI of the account endpoints
│   └── access-token.md     # token, verification and error contract for every service
├── checklists/requirements.md
└── tasks.md             # next: /speckit-tasks
```

### Source Code (repository root)

```text
Backend/services/core/
├── pom.xml                                  # + security, oauth2-resource-server, jdbc/jpa, testcontainers
├── src/main/java/metro/core/account/        # Account, repository, registration, profile controller
├── src/main/java/metro/core/security/       # token issuing, key loading, security config, error handler
├── src/main/resources/application.properties
├── src/main/resources/db/migration/V2__create_account.sql
└── src/test/java/metro/core/account/        # controller, repository, token and access tests

Frontend/apps/web/
├── app/register/page.tsx
├── app/login/page.tsx                       # passengers and staff (A-04)
├── app/account/page.tsx                     # profile (passenger)
├── app/api/session/                         # route handlers: sign in, sign out, current user
├── proxy.ts                                 # route guard by profile, unless 010 provides it (Next.js 16 name of middleware.ts)
├── lib/session.ts                           # read the session cookie, call services with the bearer token (O-02)
└── tests (Vitest, next to the components)

infra/dev/compose.yaml                       # + CORE_JWT_PRIVATE_KEY, STAFF_SEED_ACCOUNTS (from secrets)
```

**Structure Decision**: the existing `core` service and `web` application; no new component. Verification
code in `ticketing` and `notification` is written by their owners following
[contracts/access-token.md](contracts/access-token.md).

## Complexity Tracking

No violations to justify.
