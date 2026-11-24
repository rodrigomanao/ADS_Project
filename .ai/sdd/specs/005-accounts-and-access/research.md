# Research — Accounts and Access (005)

**Date**: 2026-11-24 | **Spec**: [spec.md](spec.md) | **Plan**: [plan.md](plan.md)

Each item records the decision, why, and what else was considered. Decision ids `P-xx` are local to this
plan; project-wide decisions keep their `Structure.md` ids (Q-05, TD-01, TD-02, TD-06).

## P-01 — Token format and signature

- **Decision**: `core` issues a JWT signed with **RS256** (RSA 2048). Other services verify it locally with
  `core`'s public key. Contract: [contracts/access-token.md](contracts/access-token.md).
- **Rationale**: TD-01 requires local verification without calling `core`; an asymmetric signature means
  only `core` holds the signing key, while the public key can be shared freely. RS256 is supported out of
  the box by Spring Security (Nimbus) on both sides.
- **Alternatives**: HS256 with a shared secret (simpler, but every service could forge tokens and the secret
  must be copied everywhere); opaque tokens checked against `core` (violates TD-01 and RNF-03); EdDSA
  (smaller keys, but less familiar to the team).

## P-02 — Distributing the public key

- **Decision**: the public key is **configuration** of each verifying service (environment variable
  `METRO_JWT_PUBLIC_KEY`, PEM). `core` also serves it at `GET /.well-known/jwks.json` for documentation and
  tests. No service fetches it from `core` at runtime.
- **Rationale**: services start and keep verifying when `core` is down (FR-008, SC-004); no network call,
  no cache logic. The public key is not a secret, so it may sit in deployment configuration.
- **Alternatives**: fetch the JWKS at startup and cache it (fails if `core` is down when a service starts);
  periodic refresh (only needed for key rotation, which is out of scope, see O-03).

## P-03 — Signing key provisioning

- **Decision**: the RSA private key reaches `core` as a secret environment variable `CORE_JWT_PRIVATE_KEY`
  (PEM), stored in the GitHub `development` and `production` environments. Tests generate a key pair in
  memory. `core` refuses to start without a key.
- **Rationale**: keeps secrets out of the repository (RNF-11, constitution VII), same pattern as
  `DEV_DB_PASSWORD`.
- **Alternatives**: generate a key at each start (tokens break on restart and verifiers cannot know the key);
  commit a dev key (forbidden by `AGENTS.md`).

## P-04 — Password storage

- **Decision**: BCrypt through Spring Security's `PasswordEncoder` (default strength 10). Passwords are
  limited to 8 (A-01) to 72 characters (BCrypt input limit).
- **Rationale**: standard slow hash, no extra dependency, never reversible (FR-012).
- **Alternatives**: Argon2 (stronger, needs an extra library); PBKDF2 (fine, no advantage here).

## P-05 — Security framework in `core`

- **Decision**: Spring Security with `spring-boot-starter-oauth2-resource-server` (brings Nimbus JOSE for
  both encoding and decoding). Stateless: no server session, no CSRF tokens for the API, every protected
  request carries `Authorization: Bearer <token>`.
- **Rationale**: one dependency covers issuing, verifying and mapping the `profile` claim to authorities;
  the same starter is used by `ticketing` and `notification` to verify.
- **Alternatives**: a hand-written JWT filter (more code to test, easy to get wrong).

## P-06 — Token handling in the web application

- **Decision (proposal, see O-02)**: the browser never sees the token. Next.js route handlers
  (`/api/session/*`) call `core`, keep the token in an `HttpOnly`, `Secure`, `SameSite=Lax` cookie that
  expires with the token, and add `Authorization: Bearer` when server code calls a service. Sign-out deletes
  the cookie (FR-010).
- **Rationale**: an `HttpOnly` cookie is not readable by page scripts (limits XSS theft); the route guard by
  profile (010) can read the profile on the server.
- **Alternatives**: token in `localStorage` and calls from the browser (simpler, but readable by any script
  on the page); server-side sessions in the web app (adds state).
- **Known limit**: tokens are stateless, so a stolen token stays valid until it expires (8 h, C-02);
  sign-out only removes it from that browser, which is what FR-010 requires.

## P-07 — Staff seed accounts

- **Decision**: at startup, `core` creates the staff accounts listed in configuration
  (`STAFF_SEED_ACCOUNTS`, secret: `email:name:password` entries) if they do not exist yet. Nothing is
  created when the variable is empty.
- **Rationale**: Q-05 says staff come from seed data; a Flyway migration would need a committed password
  hash, which is a credential in the repository.
- **Alternatives**: SQL migration with a fixed hash (credential in Git); an admin page (out of scope, A-02).

## P-08 — Editable profile data

- **Decision**: only the **name** is editable on the profile page. The email is the sign-in identifier and
  is shown read-only.
- **Rationale**: changing the identifier raises uniqueness and re-authentication cases the spec does not
  ask for; keeps FR-009 simple.
- **Alternatives**: editable email and password change (not requested; can be added later).

## P-09 — Duplicate registrations

- **Decision**: emails are stored lower-cased with a unique constraint; a second registration (concurrent or
  repeated after a timeout) fails on the constraint and returns `409 EMAIL_ALREADY_REGISTERED`.
- **Rationale**: the database guarantees one account per identifier (FR-002, SC-005) without an extra
  idempotency key.

## P-10 — Database and migrations

- **Decision**: table `core.account`, created by `core`'s Flyway migration `V2__create_account.sql`, with
  Flyway configured for schema `core` (TD-02).
- **Rationale**: TD-02 (one schema per service). `core` already has `V1` for ordered stops but Flyway and
  the datasource are disabled today (`spring.flyway.enabled=false`); see O-01.

## P-11 — Data access

- **Decision**: Spring `JdbcClient` (from `spring-boot-starter-jdbc`) with plain SQL; no JPA. Added after
  the `/speckit-analyze` run of 2026-11-24 (finding L1).
- **Rationale**: one small table with a handful of queries; plain SQL keeps the lower-cased unique email and
  the constraint-violation mapping (P-09) explicit, and adds no ORM to learn.
- **Alternatives**: Spring Data JPA (more setup and hidden behaviour for one table); Spring Data JDBC
  (fine, but `JdbcClient` is simpler for four queries).
