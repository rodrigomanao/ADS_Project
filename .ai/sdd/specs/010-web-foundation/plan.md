# Implementation Plan: Web Foundation

**Branch**: `003-staff-ui` | **Date**: 2026-12-04 | **Spec**: [spec.md](spec.md)

**Input**: [spec.md](spec.md); 005's [access-token contract](../005-accounts-and-access/contracts/access-token.md) and plan (O-02); `Documentation/Team-Plan.md` (010).

## Summary

One Next.js application serves the passenger and staff areas. A shared layout (header with the signed-in state,
footer, network backdrop, skip link) wraps every page; the route guard (`proxy.ts`) sends each area to its profile;
hand-written clients call `core` and `ticketing` with time limits and shape checks and report "unavailable" to the
pages; shared not-found, error and loading pages cover the common states; shared components carry the visual
language and the motion, each with a reduced-motion path.

## Technical Context

**Language/Version**: TypeScript 5, Next.js 16 (App Router, `proxy.ts` is the Next.js 16 name of middleware), React 19.

**Primary Dependencies**: `gsap` 3.15 (motion in client components); `next/font` (Nunito, Bricolage Grotesque, self-hosted at build time). No UI library.

**Storage**: none in the web; the session is the `HttpOnly` cookie `metro_session` (005).

**Testing**: Vitest with Testing Library (jsdom; no `matchMedia`, so motion is off in tests); Playwright end-to-end tests in `e2e/` against the local stack (`npm run e2e`).

**Target Platform**: the `web` container of `infra/dev/compose.yaml`, behind the Nginx gateway.

**Project Type**: web front end of a distributed application (`core`, `ticketing`, `notification`).

**Performance Goals**: consultations under 2 seconds (TD-05): each client has a time limit below that where the page can do without the data (1.5 s for disruption effects and occupancy levels) and 5 s for the main reads.

**Constraints**: no secrets in the browser; the token never reaches client JavaScript (`HttpOnly`); services verify every call (TD-01).

## Constitution Check

| Principle | How this plan meets it |
|---|---|
| §1 Traceable requirements | Each module below names its FR; tests name the scenario. |
| §3 Distributed system | The web talks to each service over its REST API only; no shared code with the services. |
| §5 Contain failures | Every client reports "unavailable" instead of throwing; pages keep what they can (FR-007); the error page catches the rest (FR-009). |
| §6 Verify at every level | Unit tests for clients and the guard, component tests for the shared states, Playwright against the local stack. |
| §9 Protect data | Token in an `HttpOnly` cookie; the error page never shows the error's message; the guard is not access control (FR-006). |
| §12 Simple decisions | Hand-written clients (D-1); no UI framework; one stylesheet with tokens. |

Gate: passed.

## Design

### Layout and navigation (FR-001 to FR-003)

- `app/layout.tsx`: skip link, `NetworkBackdrop`, `SiteHeader`, `<main id="content">`, `SiteFooter`; fonts through `next/font`.
- `app/ui/SiteHeader.tsx`: server component; `signedInUser()` from `lib/session.ts` (React `cache`, one call to `GET /api/v1/accounts/me` per request) chooses "Sign in"/"Register", the passenger's first name or the staff area.
- `app/ui/PageIntro.tsx`: the page title (rises once on load) and lead, used by every page.

### Route guard and session (FR-004 to FR-006; D-2)

- `proxy.ts`: matcher `/account/:path*` and `/staff/:path*`; reads the profile with `readSession` (no signature check, FR-006); no session → `/login`; expired cookie → `/api/session/expired` (clears it); other profile → `areaFor(profile)`; form posts (`next-action`) pass through.
- `lib/session.ts`: cookie name and options, `readSession`, `getSession`, `callCore` / `callCoreAsUser` (token from the cookie as a bearer header), `signedInUser`.
- `app/api/session/`: sign-in and sign-out route and the expired-session route.

### Service clients (FR-007; D-1)

| Client | Service | Time limit |
|---|---|---|
| `lib/core-api.ts` | `core` network, lines, timetables | 5 s |
| `lib/disruptions-api.ts` | `core` disruptions and effects | 1.5 s for effects |
| `lib/session.ts` | `core` accounts (as the user) | 5 s |
| `lib/tickets-api.ts` | `ticketing` ticket types and purchases | 5 s |
| `lib/ticketing-api.ts` | `ticketing` occupancy | 1.5 s |

Each returns a result and checks the body's shape before returning data: `success`; `not-found` (404); `unavailable` (no answer in time, network error, 5xx); `error` (another 4xx, an unreadable body or one of the wrong shape). The base URLs come from `CORE_API_URL` and `TICKETING_API_URL`.

### Common states (FR-008 to FR-010; D-3)

- `app/not-found.tsx`: title "This stop is not on the map", links to the map and the timetables; HTTP 404.
- `app/error.tsx`: client component; "Something went wrong", "Try again" (`reset`), the error digest as the reference; the message is logged, not shown.
- `app/loading.tsx`: "Loading…" with three line-coloured dots, shown after 400 ms.
- `app/ui/LostLine.tsx`: the line that runs out, drawn in CSS, used by both pages.

### Visual language and motion (FR-011, FR-012)

- `app/globals.css`: tokens (ink, surfaces, accent amber, line colours, radii, easing), cards (`glass`), buttons, forms; disabled buttons use the not-allowed cursor, the busy cursor only with `aria-busy`.
- Shared components in `app/ui/`: `Segmented`, `ChoiceList` and `useBloom` (choices that bloom), `DatePicker`, `TimeField`, `SavedCard` (drawn tick), `TextInput`, `PasswordInput`, `icons`, `OccupancyTag`, `DisruptionMarks`.
- Motion: GSAP in client components, transform and opacity only, ease-out, nothing on scroll; each checks `prefers-reduced-motion` first; CSS animations have a `prefers-reduced-motion: reduce` block.

### Deployment smoke test (FR-013; D-4)

- `e2e/smoke.spec.ts`: four read-only tests, no account, data from migrations only.
- `playwright.config.ts`: `E2E_CHANNEL=""` uses Playwright's own Chromium (the default stays the installed Chrome for `npm run e2e`).
- `.github/workflows/deploy.yml`: step "Smoke test the deployed site (Playwright)" after `deploy.sh`, in `mcr.microsoft.com/playwright:v1.65.2-noble` with `--network host` against `http://localhost`; a failure fails the job and the `deploy/development` status. Documented in `Documentation/Pipeline.md` §11.

### Validation

- Vitest: `tests/proxy.test.ts` (guard), `tests/core-api.test.ts`, `tests/tickets-api.test.ts`, `tests/ticketing-api.test.ts` (clients), `tests/signed-in.test.tsx` (header), `tests/common-states.test.tsx` (common states).
- Local stack: the routes of SC-001, the 404 of SC-004.

## Project Structure

```text
.ai/sdd/specs/010-web-foundation/   spec.md, plan.md, tasks.md, validation.md
Frontend/apps/web/
  proxy.ts
  app/layout.tsx, app/not-found.tsx, app/error.tsx, app/loading.tsx, app/globals.css
  app/ui/                           shared components
  app/api/session/                  session routes
  lib/session.ts, lib/*-api.ts      session and service clients
  tests/, e2e/
```

## Complexity Tracking

None.
