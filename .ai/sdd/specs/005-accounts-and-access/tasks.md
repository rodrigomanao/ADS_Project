# Tasks — Accounts and Access (005)

**Input**: [spec.md](spec.md), [plan.md](plan.md), [research.md](research.md), [data-model.md](data-model.md),
[contracts/](contracts/), [quickstart.md](quickstart.md)
**Status**: `[x]` = done **and** its completion condition was checked; `[~]` = done but the completion
condition was not checked yet (reason given); `[ ]` = not done.
**Format**: `- [ ] T### [P?] [US#] Action in path — completion condition [requirement ids]`. `[P]` = can run in
parallel with the other `[P]` tasks of the same phase (different files, no open dependency).
**Tests**: required (constitution V, quickstart.md); each story writes its tests before its implementation
and they must fail first.

## Phase 1 — Blockers (open questions)

The other members did not answer O-01 to O-03 by 2026-11-26. The feature owner recorded **assumed**
answers in `plan.md` (section "Open Questions"); the named members adapt their features to them. T001 to
T003 are done in that sense: the answer is recorded, not agreed.

- [x] T001 Record the answer to O-01 in `.ai/sdd/specs/005-accounts-and-access/plan.md` — recorded 2026-11-26 (assumption): 005 enables the datasource and Flyway in `core` with schema `core`, and `V1` also runs there; @hramos08 continues from `V3`. [P-10; TD-02]
- [x] T002 [P] Record the answer to O-02 in `plan.md` — recorded 2026-11-26 (assumption): `HttpOnly` cookie handled by server code (P-06); 005 adds `lib/session.ts`, `app/api/session/` and `proxy.ts`; @rodrigomanao absorbs them into 010. [P-06]
- [x] T003 [P] Record the answer to O-03 in `plan.md` — recorded 2026-11-26 (assumption): the feature owner creates the dev key pair and the `development` secrets `CORE_JWT_PRIVATE_KEY`, `STAFF_SEED_ACCOUNTS` and the variable `METRO_JWT_PUBLIC_KEY`; production in 013. [P-02; P-03; P-07]

## Phase 2 — Foundation (blocks every story)

- [x] T004 Add `spring-boot-starter-security`, `spring-boot-starter-oauth2-resource-server`, `spring-boot-starter-jdbc` (data access with `JdbcClient`, P-11), `spring-boot-starter-validation`, `spring-security-test` and Testcontainers PostgreSQL (test scope) to `Backend/services/core/pom.xml` — `./mvnw verify` still passes with the existing tests. [P-05] **Done 2026-11-26**: Spring Boot 4 names the resource-server starter `spring-boot-starter-security-oauth2-resource-server` and needs `spring-boot-starter-flyway` for Flyway at startup; Testcontainers 2.0.5 artifacts `testcontainers-postgresql` and `testcontainers-junit-jupiter`. `./mvnw verify`: BUILD SUCCESS.
- [x] T005 Enable the datasource and Flyway with schema `core` in `Backend/services/core/src/main/resources/application.properties` (per T001), with a Testcontainers PostgreSQL test that applies the migrations in schema `core` — passes locally (Docker 28.4 available on the developer machine, checked 2026-11-24) and in CI; the existing H2 test of `V1` keeps working. Depends on T001, T004. [TD-02; P-10] **Done 2026-11-26**: `CoreApplicationStartupTest` (Spring Boot with the real properties, PostgreSQL 17 in Testcontainers) and `AccountMigrationTest` pass; the H2 test of `V1` still passes. **Checked in CI 2026-11-26**: run 45853147108 on PR #67 (commit `1d995f2`), job "Backend (core)" green with the Testcontainers tests.
- [x] T006 Create `Backend/services/core/src/main/resources/db/migration/V2__create_account.sql` with table `account`: `id` UUID primary key; `email` "text, max 254", required, stored lower-cased, **unique**; `name` "1 to 100 characters after trimming", required; `password_hash` required; `profile` "`PASSENGER` or `STAFF`" (check constraint), required; `created_at` timestamp with time zone, required — a Testcontainers test applies V1 and V2 in schema `core` and a second insert of the same lower-cased email fails. Depends on T005. [FR-002; FR-004; data-model.md] **Done 2026-11-26**: `AccountMigrationTest` (5 tests) — tables in schema `core`, duplicate email, upper-case email, invalid profile and empty name all rejected.
- [x] T007 [P] Implement RSA key loading from `CORE_JWT_PRIVATE_KEY` (PEM) in `Backend/services/core/src/main/java/metro/core/security/SigningKeys.java`; `core` fails to start with a clear message when the variable is missing — unit test with a generated key pair; startup test without the key fails. Depends on T004. **Must reach `main` in the same pull request as T028** (or after it): without the secret in the development deploy, `core` would stop starting there. [P-03] **Done 2026-11-26**: `SigningKeysTest` (7 tests), including context failure without the key. Not yet on `main`: lands with T028.
- [x] T008 [P] Implement the structured error body `{code, message, correlationId, fieldErrors?}` and the `X-Correlation-Id` handling in `Backend/services/core/src/main/java/metro/core/security/ApiErrorHandler.java`, for `UNAUTHENTICATED`, `INVALID_CREDENTIALS`, `FORBIDDEN`, `VALIDATION_FAILED`, `EMAIL_ALREADY_REGISTERED` — `@WebMvcTest` checks body, status and that no stack trace is returned. Depends on T004. [FR-007; FR-012; contracts/access-token.md §4] **Done 2026-11-26**: `ApiErrorHandlerTest` (5 tests); `CorrelationIdFilter` adds the id to responses and logs. Extra code `INTERNAL_ERROR` (500) for unexpected errors; framework errors keep their status (e.g. `NOT_FOUND`).
- [x] T009 Configure stateless Spring Security in `Backend/services/core/src/main/java/metro/core/security/SecurityConfig.java`: bearer tokens verified with the public key from T007, validators for `iss` = `metro-core`, `aud` = `metro`, `exp` with 60 s skew, `profile` mapped to `ROLE_PASSENGER`/`ROLE_STAFF`, public paths `POST /api/v1/accounts`, `POST /api/v1/auth/login`, `GET /.well-known/jwks.json`, `GET /health`; 401 and 403 answered through T008 — `/health` still answers without a token. Depends on T007, T008. [FR-006; FR-007; FR-008] **Done 2026-11-26**: `SecurityConfigTest` (7 tests) — `/health` public, missing, malformed, foreign-key, wrong issuer/audience and expired tokens give `401 UNAUTHENTICATED`; a valid token passes. `HealthControllerTest` now imports the real security.
- [x] T010 Implement the `Account` record and `AccountRepository` (insert, find by lower-cased email, find by id, update name) in `Backend/services/core/src/main/java/metro/core/account/` — Testcontainers repository test for each method. Depends on T006. [data-model.md] **Done 2026-11-26**: `AccountRepositoryTest` (6 tests) against PostgreSQL.

## Phase 3 — US1: Passenger creates an account (P1)

**Goal**: a visitor registers with name, email and password and gets a passenger account.
**Independent test**: register through the page or `POST /api/v1/accounts`, then find exactly one passenger account for that email.

- [x] T011 [P] [US1] Write `@WebMvcTest` tests in `Backend/services/core/src/test/java/metro/core/account/RegistrationControllerTest.java` for: valid registration -> `201` with profile `PASSENGER` and no password in the body; missing or invalid name, email, password (password "8 to 72 characters") -> `400 VALIDATION_FAILED` with one `fieldErrors` entry per field; existing email (any letter case) -> `409 EMAIL_ALREADY_REGISTERED` — tests fail before T013. [FR-001; FR-002; FR-004; FR-012; C-01; A-01] **Done 2026-11-26**: `RegistrationControllerTest` (6 tests, Spring Boot + PostgreSQL in Testcontainers). Seen failing first on 2026-11-26 (404 before the endpoints existed).
- [x] T012 [P] [US1] Write a Testcontainers test in `Backend/services/core/src/test/java/metro/core/account/ConcurrentRegistrationTest.java` that sends the same registration twice in parallel — exactly one account exists afterwards and the other request gets `409`. [FR-002; SC-005; P-09] **Done 2026-11-26**: 4 parallel identical requests -> one `201`, the rest `409`, one row. Seen failing first on 2026-11-26 (404 before the endpoints existed).
- [x] T013 [US1] Implement `RegistrationService` (trim name, lower-case email, BCrypt hash, profile `PASSENGER`, map the unique-constraint violation to `EMAIL_ALREADY_REGISTERED`) and `AccountController` `POST /api/v1/accounts` in `Backend/services/core/src/main/java/metro/core/account/`, matching `contracts/accounts-api.yaml` — T011 and T012 pass. Depends on T009, T010. [FR-001; FR-002; FR-004; FR-012; P-04; P-09] **Done 2026-11-26**: `RegistrationService`, `AccountController`, `RegistrationRequest` (name and email trimmed before validation), `AccountResponse`, `PasswordConfig` (BCrypt).
- [ ] T014 [P] [US1] Write a Vitest test in `Frontend/apps/web/tests/register.test.tsx` for the registration form: field errors from a `400` are shown next to each field; a `409` shows "email already registered"; success leads to the sign-in page — test fails before T015. [FR-001; FR-002]
- [ ] T015 [US1] Create the registration page `Frontend/apps/web/app/register/page.tsx` (name, email, password) calling `POST /api/v1/accounts` through the web's server code (per T002) — T014 passes. Depends on T013 (contract) and T002. [FR-001; RNF-18]

## Phase 4 — US2: Passenger and staff sign in and out (P1)

**Goal**: passengers and seeded staff sign in, land in their area, and sign out.
**Independent test**: sign in as the seeded staff and as a registered passenger; each reaches their own area; after sign-out a protected page is not reachable.

- [x] T016 [P] [US2] Write tests in `Backend/services/core/src/test/java/metro/core/security/LoginControllerTest.java` for: correct passenger and staff credentials -> `200` with `tokenType` `Bearer`, `expiresIn` 28800 and the right `profile`; the token's claims `iss`, `aud`, `sub`, `profile`, `iat`, `exp` = `iat` + 28800 per `contracts/access-token.md`; wrong password and unknown email -> `401 INVALID_CREDENTIALS` with the same message; an expired token is refused with `401 UNAUTHENTICATED` — tests fail before T018. [FR-003; FR-011; C-02] **Done 2026-11-26**: `LoginControllerTest` (6 tests): claims, `kid`, RS256 signature, 8 h validity, same message for wrong password and unknown email, expired token, JWKS without private part. Seen failing first on 2026-11-26 (404 before the endpoints existed).
- [x] T017 [P] [US2] Write a test in `Backend/services/core/src/test/java/metro/core/account/StaffSeedTest.java` — with `STAFF_SEED_ACCOUNTS` set, the staff account exists after startup with profile `STAFF`, a second startup does not duplicate it, and an empty variable creates nothing. [FR-004; Q-05; P-07] **Done 2026-11-26**: `StaffSeedTest` (4 tests), including a password with colons and a malformed entry whose error does not show the password.
- [x] T018 [US2] Implement `TokenService` (RS256, claims and `kid` `metro-core-1` per `contracts/access-token.md`), `LoginController` `POST /api/v1/auth/login` and `GET /.well-known/jwks.json` in `Backend/services/core/src/main/java/metro/core/security/` — T016 passes. Depends on T009, T010. [FR-003; FR-011; P-01; P-02] **Done 2026-11-26**: `TokenService`; `LoginController` serves both `POST /api/v1/auth/login` and `GET /.well-known/jwks.json`; an unknown email still runs a BCrypt check (same timing as a wrong password).
- [x] T019 [US2] Implement the staff seed at startup from `STAFF_SEED_ACCOUNTS` (`email:name:password` entries) in `Backend/services/core/src/main/java/metro/core/account/StaffSeeder.java` — T017 passes; the seeded password never appears in logs. Depends on T013. [FR-004; FR-012; P-07] **Done 2026-11-26**: `StaffSeeder` (`ApplicationRunner`), property `metro.staff-seed.accounts=${STAFF_SEED_ACCOUNTS:}`; the password may contain `:`, the name may not. The full build log has no seeded or test password.
- [ ] T020 [P] [US2] Write Vitest tests in `Frontend/apps/web/tests/login.test.tsx` for: passenger sign-in redirects to the passenger area, staff sign-in to the staff area, `401` shows one generic message, sign-out clears the session and returns to the home page, and a `401 UNAUTHENTICATED` from a service while signed in (expired session) clears the session and sends the user to the sign-in page with a "please sign in again" message — tests fail before T021. [FR-003; FR-005; FR-010; FR-011; spec edge case "session has expired"]
- [ ] T021 [US2] Create `Frontend/apps/web/app/login/page.tsx`, the session route handlers in `Frontend/apps/web/app/api/session/` (sign in, sign out, current user) and the session helper `Frontend/apps/web/lib/session.ts` (read the `HttpOnly` cookie, call services from server code with `Authorization: Bearer`, per T002), and redirect to sign-in when a service answers `401` — T020 passes. Depends on T018 and T002. [FR-003; FR-005; FR-010; FR-011; P-06]

## Phase 5 — US3: Every operation is limited to its profile (P1)

**Goal**: the access rule is enforced and other services can verify tokens without `core`.
**Independent test**: call a passenger-only and a staff-only operation as anonymous, passenger and staff and compare with the rule.

- [x] T022 [P] [US3] Write tests in `Backend/services/core/src/test/java/metro/core/security/AccessRuleTest.java` with two test-only endpoints (one `passenger`, one `staff`): anonymous -> `401 UNAUTHENTICATED`; wrong profile -> `403 FORBIDDEN` and no change; right profile -> `200`; token signed with another key -> `401` — tests pass with the T009 configuration. Depends on T009, T018. [FR-006; FR-007; SC-002] **Done 2026-11-26**: `AccessRuleTest` (4 tests). Seen failing first: a passenger reached the staff-only operation (200), because method security was not enabled; fixed with `@EnableMethodSecurity` in `SecurityConfig` and an `AccessDeniedException` -> `403 FORBIDDEN` handler (without it the 403 became a 500). This completes T009's access rule.
- [x] T023 [US3] Write a test in `Backend/services/core/src/test/java/metro/core/security/OfflineVerificationTest.java` that verifies a token using only the public key in configuration, with no call to `core`'s endpoints — passes; documents for 006/009 owners how to verify. Depends on T018. [FR-008; TD-01; SC-004] **Done 2026-11-26**: `OfflineVerificationTest` (2 tests) verifies a core token with only an X.509 public-key PEM, through the new public `SecurityConfig.jwtDecoderFor(RSAPublicKey)` and `profileConverter()`; the recipe is in the test's Javadoc and in `contracts/access-token.md` section 2.
- [ ] T024 [US3] Add the route guard for passenger and staff areas in `Frontend/apps/web/proxy.ts` (the Next.js 16 name of the former `middleware.ts`; 010 does not exist yet, so @rodrigomanao absorbs it later, per T002) with a Vitest test: a passenger opening a staff address is redirected and the staff page is not rendered. Depends on T021 and T002. [FR-005; FR-006]

## Phase 6 — US4: Passenger consults and updates their profile (P2)

**Goal**: a passenger sees their data and changes their name.
**Independent test**: change the name on the profile page, sign out and in, and see the new name.

- [x] T025 [P] [US4] Write tests in `Backend/services/core/src/test/java/metro/core/account/OwnAccountControllerTest.java` for: `GET /api/v1/accounts/me` returns only the caller's account; `PATCH` with a valid name ("1 to 100 characters after trimming") -> `200`; empty or too long name -> `400`; `PATCH` with a staff token -> `403`; no token -> `401` — tests fail before T026. [FR-009; P-08] **Done 2026-11-26**: `OwnAccountControllerTest` (6 tests, Spring Boot + PostgreSQL). Seen failing first (404).
- [x] T026 [US4] Implement `GET` and `PATCH /api/v1/accounts/me` in `Backend/services/core/src/main/java/metro/core/account/AccountController.java`, using `sub` from the token as the account id — T025 passes. Depends on T010, T018. [FR-009] **Done 2026-11-26**: `GET /me` for any signed-in profile, `PATCH /me` with `@PreAuthorize("hasRole('PASSENGER')")`, `AccountUpdate` trims the name; a token for an unknown account id answers `401 UNAUTHENTICATED`.
- [ ] T027 [US4] Create the profile page `Frontend/apps/web/app/account/page.tsx` (name editable, email read-only) with a Vitest test in `Frontend/apps/web/tests/account.test.tsx` — the test shows the saved name and a field error for an empty name. Depends on T026, T021. [FR-009; P-08]

## Phase 7 — Integration and validation

- [x] T028 Generate a development RSA key pair outside the repository; create, in the GitHub `development` environment, the secrets `CORE_JWT_PRIVATE_KEY` and `STAFF_SEED_ACCOUNTS` and the variable `METRO_JWT_PUBLIC_KEY` (per T003); pass them to `core` in `infra/dev/compose.yaml` and `.github/workflows/deploy-dev.yml`. Lands in the same pull request as T007 — the workflow change is made or reviewed by @rodrigomanao (CI/CD owner), keeps the rules of `.github/scripts/check-workflows.sh` (Workflow guard green), `docker compose config` is valid, and the next Deploy dev run shows `core` healthy. Depends on T003. [P-03; P-07] **Done 2026-11-26, deploy not yet verified**: secrets `CORE_JWT_PRIVATE_KEY`, `STAFF_SEED_ACCOUNTS` and variable `METRO_JWT_PUBLIC_KEY` created in the `development` environment with the GitHub CLI (key generated outside the repository and deleted locally afterwards); `infra/dev/compose.yaml` and `deploy-dev.yml` pass the two secrets to `core`. Checked: Workflow guard passes locally, `docker compose config` valid (and fails without the key), and the stack built locally from this branch starts healthy (core UP in 10 s, migrations V1–V2 in schema `core`, staff seeded, login/registration/409/401 as in the contract, no secret in the logs). **Checked 2026-11-28**: @rodrigomanao approved and merged PR #67 on 2026-11-26; the Deploy dev run 45866910507 for merge commit `fbc3c46` succeeded and its health step printed "core is UP (version fbc3c46…)". PR #68 later replaced `deploy-dev.yml` with `deploy.yml`, which still passes both secrets to `core`.
- [ ] T029 Check that no password or token appears in `core` logs during the test run (search the test output) and record the result — zero matches. [FR-012; SC-003]
- [ ] T030 Run the quickstart scenarios 1 to 6 on the development deployment and record what was run and the results in `.ai/sdd/specs/005-accounts-and-access/validation.md`, including the measured time for a person to register and sign in for the first time (SC-001) — every scenario has a recorded real result; scenario 5 (SC-004, `core` down) stays "pending 006" until `ticketing` exists, and SC-004 is not marked met before that. Depends on T015, T021, T024, T027, T028. [SC-001 to SC-005]

## Dependencies

`T001 -> T005 -> T006 -> T010`; `T004 -> {T007, T008} -> T009`; `{T009, T010} -> T013 -> T019`;
`{T009, T010} -> T018 -> {T022, T023, T026}`; `T002 -> {T015, T021, T024}`; `T018 -> T021 -> {T024, T027}`;
`T003 -> T028 -> T030`; **T007 and T028 reach `main` together**. Stories: US1 and US2 can proceed in parallel
once Phase 2 is done; US3 needs US2's token (T018); US4 needs T018 and the sign-in page (T021). The web pages
no longer wait for 010 (assumed answer to O-02, 2026-11-26); the backend MVP still comes first.

## Parallel opportunities

- Phase 1: done on 2026-11-26 (assumed answers).
- Phase 2: T007 and T008 together after T004.
- Each story: its backend test task and its web test task (`[P]`) can be written at the same time.
- US1 (T011 to T015) and US2 (T016 to T021) can be built by different sessions after T009 and T010.

## Implementation strategy

1. **MVP** = Phase 2 + US1 + US2 backend (T004 to T013, T016 to T019): registration, sign-in and the token
   contract work, which unblocks 006 and 009 even before the pages exist.
2. Then US3 (access rule and offline verification), so other owners can copy the verification.
3. Then the pages (T015, T021, T024, T027), with the session helper and route guard owned by 005 until 010
   absorbs them (assumed answer to O-02).
4. Finish with T028 to T030 on the development deployment and tick the *Built* and *Dev* boxes in
   `Documentation/Team-Plan.md`.
