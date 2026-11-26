# Contract — Access token and access errors

**Version**: 1 | **Producer**: `core` | **Consumers**: `core`, `ticketing`, `notification`, `web`
**Requirements**: FR-003 to FR-008, FR-011, FR-012; RNF-11; TD-01; C-02

Terminology: "sign in" in the spec and "login" in endpoint and class names mean the same operation.

This is the contract every service follows to know who is calling and what they may do. Breaking changes
need a new version and the approval of every consumer owner.

## 1. Token

A JWT (RFC 7519) signed with **RS256**. Sent on every protected request as:

```
Authorization: Bearer <token>
```

| Claim | Type | Value |
|---|---|---|
| `iss` | string | `metro-core` |
| `aud` | string | `metro` |
| `sub` | string | Account id (UUID) |
| `profile` | string | `PASSENGER` or `STAFF` (Q-05) |
| `iat` | number | Issue time (seconds since epoch, UTC) |
| `exp` | number | `iat` + 28 800 (8 hours, C-02) |

The token carries no name, email or password. Header: `{"alg":"RS256","typ":"JWT","kid":"metro-core-1"}`.

## 2. How a service verifies it

1. Read the public key from its configuration `METRO_JWT_PUBLIC_KEY` (PEM, RSA 2048). The same key is
   published by `core` at `GET /.well-known/jwks.json`, but services **must not** depend on fetching it at
   runtime (TD-01, FR-008).
2. Reject the request with `401` if the header is missing or malformed, the signature does not verify,
   `alg` is not `RS256`, `iss` or `aud` differ, or `exp` has passed (60 s clock skew allowed).
3. Map `profile` to an authority: `PASSENGER` -> `ROLE_PASSENGER`, `STAFF` -> `ROLE_STAFF`.
4. Check the operation's access rule (below). If the profile is not allowed, answer `403`.
5. For passenger-owned data, compare the resource owner with `sub`; if they differ, answer `403` (FR-009).

In Spring Boot this is `spring-boot-starter-oauth2-resource-server` with a `NimbusJwtDecoder` built from the
configured public key and validators for `iss`, `aud` and `exp`. `core` implements it in
`metro.core.security.SecurityConfig` (`jwtDecoderFor(RSAPublicKey)`, `profileConverter()`);
`OfflineVerificationTest` shows how to read `METRO_JWT_PUBLIC_KEY` and verify a token without calling `core`.
Declare each operation's rule with `@PreAuthorize("hasRole('PASSENGER')")` or `hasRole('STAFF')` and enable it
with `@EnableMethodSecurity`; map `AccessDeniedException` to the `403 FORBIDDEN` body. Spring Security 7 also
adds a `FACTOR_BEARER` authority to every bearer token, so check roles, not the exact list of authorities.

## 3. Access rule per operation

Every operation in every OpenAPI file declares one of:

| Access | Who may call | Example |
|---|---|---|
| `public` | Anyone, no token needed | Consult lines, timetables, disruptions (FR-006) |
| `passenger` | Valid token with `profile = PASSENGER` | Buy a ticket, manage subscriptions |
| `staff` | Valid token with `profile = STAFF` | Create a disruption, edit timetables |
| `signed-in` | Valid token with any profile | `GET /api/v1/accounts/me` |

In OpenAPI, protected operations use `security: [{ bearerAuth: [] }]` and state the profile in the
`x-access` extension (`passenger`, `staff` or `signed-in`).

## 4. Errors

All services answer errors with the same body (conventions.md):

```json
{ "code": "FORBIDDEN", "message": "This operation is not allowed for your profile.", "correlationId": "c0a8…" }
```

| Status | `code` | When |
|---|---|---|
| 401 | `UNAUTHENTICATED` | No token, invalid signature, wrong issuer or audience, expired token (FR-007) |
| 401 | `INVALID_CREDENTIALS` | Sign-in with a wrong email or password; the message is the same in both cases (FR-003) |
| 403 | `FORBIDDEN` | Valid token but the profile or owner does not match (FR-007, FR-009) |
| 400 | `VALIDATION_FAILED` | Invalid input; adds `fieldErrors: [{ "field": "...", "message": "..." }]` |
| 409 | `EMAIL_ALREADY_REGISTERED` | Registration with an email already in use (FR-002) |

`correlationId` is taken from the `X-Correlation-Id` request header when present, otherwise generated, and
written to the logs. Messages never contain passwords, tokens or stack traces (FR-012).

## 5. Out of scope (version 1)

Key rotation, token revocation before expiry, refresh tokens. A stolen token stays valid until `exp`.
