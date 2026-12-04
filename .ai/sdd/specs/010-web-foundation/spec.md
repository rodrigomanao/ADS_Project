# Feature Specification: Web Foundation

**Feature Branch**: `003-staff-ui` (written with the 003 staff redesign, at the owner's request, 2026-12-04)

**Created**: 2026-12-04

**Status**: Built — written after the code; it records what every feature's pages already stand on, the decisions taken, and what is still open

**Input**: `Documentation/Team-Plan.md` (010: layout and navigation for the passenger and staff areas, API clients, login state and route guard by profile per Q-05, common error and "service unavailable" states, RNF-03, RNF-18); Q-05 (two profiles, passenger and staff); the 005 assumption that 010 absorbs the session code and the route guard; decisions of @rodrigomanao on 2026-12-04 recorded under Clarifications.

## Context

The web application (`Frontend/apps/web`, Next.js) was built feature by feature from 2026-11-25. Each owner built
the pages of their feature (decision of 2026-11-24: every feature is full stack). 010 is the shared base those pages
stand on. Most of it already exists; this specification describes it so that it can be reviewed and tested as one
feature, and adds the common states that were missing (a page that does not exist, a page that failed, a page that
is loading).

## User Scenarios & Testing

### User Story 1 - Find your way around the site (Priority: P1)

A passenger or a staff member sees the same header, footer and visual language on every page, can reach the main
areas from the header, and knows whether they are signed in and as whom.

**Why this priority**: RNF-18 asks that passengers can use the main features clearly. Every feature's pages rely on
this shared frame.

**Independent Test**: Open the home page signed out, as a passenger and as staff, and follow the header to the
tickets page and to the account or staff area.

**Acceptance Scenarios**:

1. **Given** a visitor who is not signed in, **When** they open any page, **Then** the header shows the brand (a link
   home), "Tickets", "Sign in" and "Register". [FR-001, FR-003]
2. **Given** a signed-in passenger, **When** they open any page, **Then** the header shows their first name, which
   leads to their account, instead of "Sign in" and "Register". [FR-003]
3. **Given** a signed-in staff member, **When** they open any page, **Then** the header leads to the staff area,
   marked with a shield. [FR-003; Q-05]
4. **Given** a keyboard user, **When** the page opens, **Then** the first Tab stop is "Skip to content", which moves
   the focus to the page's content. [FR-002]

---

### User Story 2 - Only the right profile reaches each area (Priority: P1)

The account pages are for passengers and the staff pages are for staff (Q-05). Someone who is not signed in, or is
signed in with the other profile, is sent where they belong before the page is shown.

**Why this priority**: RNF-11 access by profile; every staff feature (003, 004, 006, 008) depends on it.

**Independent Test**: Request `/staff/...` and `/account/...` signed out, as a passenger and as staff, and with an
expired session, and check where each request ends.

**Acceptance Scenarios**:

1. **Given** no session, **When** someone opens a page under `/account` or `/staff`, **Then** they are sent to the
   sign-in page. [FR-004]
2. **Given** a passenger session, **When** they open a page under `/staff`, **Then** they are sent to their account;
   a staff session opening `/account` is sent to the staff area. [FR-004; Q-05]
3. **Given** a session cookie that has expired, **When** a protected page is opened, **Then** the cookie is cleared
   and the sign-in page is shown. [FR-005]
4. **Given** a forged cookie that names the staff profile, **When** a staff page asks a service for data, **Then**
   the service refuses it: the guard only chooses pages, it never grants data. [FR-006; RNF-11; TD-01]

---

### User Story 3 - A failure is said plainly, and the rest keeps working (Priority: P1)

When a service does not answer, the page says so in plain words and keeps showing what it can. A page that does
not exist, or that fails unexpectedly, shows a page of the site with a way on, never a blank or a framework page.

**Why this priority**: RNF-03 (partial failure tolerance) and RNF-18 (appropriate error messages).

**Independent Test**: Open an address that does not exist; stop `core` or `ticketing` on the local stack and open
the pages that read from it; force a page to throw.

**Acceptance Scenarios**:

1. **Given** an address the site does not have, **When** it is opened, **Then** the answer is HTTP 404 with the
   site's header and footer, a plain message and links to the network map and the timetables. [FR-008]
2. **Given** a page that throws while it is being shown, **When** it is opened, **Then** the header and footer stay,
   the page says that it could not be shown, offers "Try again", and shows a reference that matches the server log,
   never the error's own message. [FR-009; RNF-11]
3. **Given** a service that does not answer within its time limit, **When** a page reads from it, **Then** the page
   shows "… is temporarily unavailable" where that data would be and keeps the rest. [FR-007; RNF-03]
4. **Given** a page that takes a moment to prepare, **When** it is opened, **Then** a short "Loading…" shows after
   a brief wait, and a fast page never flashes it. [FR-010]

---

### User Story 4 - Motion helps and never gets in the way (Priority: P2)

Pages use short, purposeful motion (a choice that blooms, a card that settles, a tick that is drawn). Someone who
asks their system for reduced motion gets the same pages without it.

**Why this priority**: RNF-18 usability; accessibility of the shared components.

**Independent Test**: Open the tickets page, the occupancy board and the staff maintenance pages with
`prefers-reduced-motion: reduce` and check that every state is reached without animation.

**Acceptance Scenarios**:

1. **Given** reduced motion, **When** a choice is made or a card opens, **Then** it shows its end state at once.
   [FR-011]
2. **Given** a disabled button, **When** the pointer is over it, **Then** it shows the not-allowed cursor; only a
   button waiting for an answer shows the busy cursor. [FR-012]

### Edge Cases

- A server action (form post) whose session has expired is not redirected by the guard (a redirect would repeat the
  post and leave the form without an answer); the action finds no session and asks the user to sign in again.
- Behind the gateway, server actions need the host with its port: the gateway forwards it (`$http_host`, commit
  `98f4292` of 2026-12-02), so forms work through the gateway as on the web's own port (O-02).
- A service answering with a body of the wrong shape, or one that cannot be read, is reported as an error and never
  shown as data.

## Requirements

### Functional Requirements

- **FR-001**: Every page MUST share one layout: the header, the page content and the footer, with the network
  backdrop behind them. [RNF-18]
- **FR-002**: Every page MUST offer "Skip to content" as its first focusable element. [RNF-18]
- **FR-003**: The header MUST show the signed-in state: signed out ("Sign in", "Register"), a passenger (their first
  name, to the account) or staff (the staff area). The name comes from `core`'s current-account operation and is
  read once per request. [Q-05; 005]
- **FR-004**: Pages under `/account` MUST be shown only to a passenger session and pages under `/staff` only to a
  staff session; others are redirected (no session: sign-in; the other profile: its own area). [Q-05; RNF-11]
- **FR-005**: An expired or unreadable session cookie MUST be cleared on the way to the sign-in page.
- **FR-006**: The route guard MUST NOT be the access control for data: every service verifies the token on every
  call (TD-01); the guard reads the profile without checking the signature and only chooses which page is shown.
- **FR-007**: Every call from the web to a service MUST have a time limit and MUST check the answer's shape. A
  timeout, a network error or a 5xx answer MUST be reported to the page as "unavailable", which the page shows in
  plain words; a body of the wrong shape or one that cannot be read MUST be reported as an error and never shown as
  data. [RNF-03, RNF-04]
- **FR-008**: An address the site does not have MUST answer HTTP 404 with the site's not-found page.
- **FR-009**: An unexpected error while a page is shown MUST show the site's error page with "Try again" and the
  error reference, and MUST NOT show the error's message.
- **FR-010**: While a page is prepared on the server, a loading state MUST show only after a short wait.
- **FR-011**: Every animation of the shared components MUST have a reduced-motion path that reaches the same end
  state.
- **FR-012**: A disabled button MUST NOT look or behave as if it were loading.
- **FR-013**: Each deployment to development MUST be checked as a visitor sees it, through the gateway: the home page
  with `core`'s lines, the tickets page without "temporarily unavailable", the 404 page, and the staff area sending a
  visitor to sign in. A failure MUST stop the version from being promoted. [RNF-12, RNF-15]

### Key Entities

- **Session**: the access token of 005 in the `HttpOnly` cookie `metro_session`; the web reads its profile
  (`PASSENGER` or `STAFF`), account and expiry.
- **Service result**: what a client gives a page: success with data, not found, unavailable, or error.

## Success Criteria

### Measurable Outcomes

- **SC-001**: Every page of 001, 003, 004, 005, 006 and 008 renders inside the shared layout (checked by opening
  each route on the local stack).
- **SC-002**: The route guard's eight cases (no session, each profile on each area, expired cookie, form posts) pass
  in `tests/proxy.test.ts`.
- **SC-003**: With `core` stopped, the passenger pages show "temporarily unavailable" and no page shows an error
  page or a blank page.
- **SC-004**: An unknown address answers 404 with the not-found page at 1440 and 390 pixels wide.
- **SC-005**: The smoke test passes on the development VM after a deployment of `main`, and fails when a service it
  checks is down.

## Assumptions

- The session code (`lib/session.ts`, `app/api/session/`) and the route guard (`proxy.ts`) were written by 005
  (T024, T025); 005 assumed 010 would absorb them (005 plan, O-02). They stay where they are and are now owned by
  010 (Clarifications D-2).
- The visual language (tokens, fonts, cards, the line colours) was set while building the passenger pages and is
  kept; it is documented in the plan, not redesigned here.

## Clarifications

### Session 2026-12-04 (@rodrigomanao)

- **D-1 API clients are written by hand.** The Team-Plan said the web would use TypeScript clients generated from
  each service's OpenAPI. The clients are written by hand (`lib/*-api.ts`, `lib/session.ts`), one per service
  area, each with a time limit and a runtime check of the answer's shape (FR-007). Reasons: the services do not all
  publish an OpenAPI document; a generated client would still need the runtime checks, because TypeScript types do
  not check what arrives; and the contracts in each feature's `contracts/` are the agreed source. Accepted by the
  010 owner on 2026-12-04.
- **D-2 010 owns the session code and the route guard.** `proxy.ts`, `lib/session.ts` and `app/api/session/` are
  part of 010 from 2026-12-04, without moving files; 005 keeps the sign-in and registration pages. This answers the
  005 assumption O-02.
- **D-3 Common states.** A shared not-found page, error page and loading state are added (FR-008 to FR-010).
- **D-4 Smoke test after each deployment to development (answers O-01).** Not in CI (CI does not start the whole
  stack), but in `deploy.yml` after the deployment: `e2e/smoke.spec.ts` checks the deployed site through the gateway
  (FR-013). A failure marks the commit failed on development, so it cannot be promoted. Decided by the 010 owner on
  2026-12-04.

### Open

- **O-01** Answered by D-4.
- **O-02** Answered: server actions through the gateway were fixed by @hramos08 on 2026-12-02 (`98f4292`, the
  gateway forwards the host with its port). Checked on 2026-12-04 on `make up`: the staff timetable page's server
  action answers 200 and the grid loads through the gateway (port 8000) as on port 3000.
