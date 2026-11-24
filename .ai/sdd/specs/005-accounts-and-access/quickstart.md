# Quickstart — validate Accounts and Access (005)

How to prove the feature works. Record what was actually run, and the results, in `validation.md`; do not
copy expected results as if they were observed.

## Prerequisites

- Docker (PostgreSQL for integration tests and for running the stack), Java 21, Node 22.
- An RSA key pair for local runs (never committed):

  ```powershell
  openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:2048 -out $env:TEMP\metro-jwt.pem
  openssl pkey -in $env:TEMP\metro-jwt.pem -pubout -out $env:TEMP\metro-jwt.pub.pem
  ```

- Environment for `core`: `CORE_JWT_PRIVATE_KEY` (content of `metro-jwt.pem`), `STAFF_SEED_ACCOUNTS`
  (one test staff entry), datasource variables as in `infra/dev/compose.yaml`.

## Automated checks

| Check | Command | Expected |
|---|---|---|
| Core build, Checkstyle, unit and integration tests | `./mvnw verify` in `Backend/services/core` | BUILD SUCCESS |
| Web lint, types, tests, build | `npm ci --ignore-scripts; npm run lint; npm run typecheck; npm test; npm run build` in `Frontend/apps/web` | All pass |

The core tests must cover: registration (valid, invalid fields, duplicate email, concurrent duplicates);
sign-in (passenger, staff, wrong password, unknown email with the same message); token claims and expiry;
`401` vs `403` on a passenger-only and a staff-only test endpoint; no password in responses or logs.

## Manual scenarios (map to the spec)

1. **Register** (US1): `POST /api/v1/accounts` with name, email, password -> `201`, profile `PASSENGER`.
   Repeat the same request -> `409 EMAIL_ALREADY_REGISTERED`; the database has one row for that email.
2. **Sign in** (US2): `POST /api/v1/auth/login` as the passenger and as the seeded staff -> `200` with
   `expiresIn` 28800 and the right profile. Wrong password -> `401 INVALID_CREDENTIALS`.
3. **Profile** (US4): `GET /api/v1/accounts/me` with the passenger token -> own data; `PATCH` the name ->
   saved. Same `PATCH` with the staff token -> `403`.
4. **Access rule** (US3): call `GET /api/v1/accounts/me` with no token -> `401 UNAUTHENTICATED`.
5. **Core down** (US3, SC-004): with a passenger token, stop `core` and call a protected operation of
   `ticketing` once 006 exists -> still accepted. Until then, verify with the token-verification test in
   the consuming service.
6. **Web** (all stories): register, sign in, open the profile, sign out at `http://localhost:3000`;
   sign in as staff and land in the staff area; as a passenger, open a staff page address -> not shown.
