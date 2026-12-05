# Feature Specification: Accounts and Access

**Feature Branch**: `005-accounts-and-access`
**Created**: 2026-11-24
**Status**: Reviewed (PR #66, approved by @hramos08, merged 2026-11-24)
**Input**: User description: "Feature 005 accounts-and-access. Passengers create an account and log in (RF-15); staff log in with accounts created by seed data, not by self-registration. Two profiles, passenger and staff; every staff member may perform every operations task (Q-05). Access to every operation is controlled by profile, and each service checks identity and authorization itself (RNF-11; conventions.md). Includes the web pages for register, login and profile (passenger area) and staff login. Follow the decisions recorded in Documentation/Structure.md section 4.1 (Q-05, TD-01) and the steering files; do not invent business rules."

## Scope and Source

- **Goal**: let passengers create an account and sign in, let staff sign in, and make every operation of
  the system available only to the profile allowed to perform it.
- **Source**: [RF-15](../../../../Documentation/Structure.md) (passengers must be able to create an
  account), [RNF-11](../../../../Documentation/Structure.md) (access controlled by profile; credentials
  protected), team decisions [Q-05 and TD-01](../../../../Documentation/Structure.md) (§4.1, 2026-11-24),
  `.ai/steering/principles.md` §9 and `conventions.md` ("check identity and authorization in the service
  that performs the operation").
- **Out of scope**: the operations protected by this feature (buying tickets, subscriptions, staff
  maintenance pages) belong to their own features; this feature only provides identity, profiles and the
  rule each of them applies. Password recovery, email confirmation and staff account management through
  the interface are out of scope (see Assumptions).

## User Scenarios & Testing *(mandatory)*

### User Story 1 — Passenger creates an account (Priority: P1)

As a passenger, I want to create an account so that I can later buy tickets and subscribe to
information about the network.

**Why this priority**: RF-15 is the only functional requirement of this feature, and tickets (006) and
subscriptions (009) need an account.

**Independent Test**: open the registration page, submit valid data, and confirm that the new account
can sign in and has the passenger profile.

**Acceptance Scenarios**:

1. **Given** no account exists for an identifier, **When** a visitor registers with valid data,
   **Then** a passenger account is created, the visitor is signed in with it and reaches their account, which says
   that registration succeeded; if signing in does not work then, the sign-in page says it instead. [FR-001, FR-004;
   C-04]
2. **Given** an account already exists for an identifier, **When** a visitor registers with that
   identifier, **Then** registration is refused with a clear message and no second account is created. [FR-002]
3. **Given** the registration form, **When** required data is missing or invalid, **Then** the visitor
   sees which fields to correct and no account is created. [FR-001]

---

### User Story 2 — Passenger and staff sign in and out (Priority: P1)

As a passenger or a staff member, I want to sign in with my credentials and sign out, so that I can use
the functions of my profile and leave them safely.

**Why this priority**: without signing in, no protected operation of any other feature can be used or
tested.

**Independent Test**: sign in with a seeded staff account and with a registered passenger account;
confirm each lands in its own area, then sign out and confirm protected pages are no longer reachable.

**Acceptance Scenarios**:

1. **Given** a registered passenger, **When** they sign in with correct credentials, **Then** they reach
   the passenger area. [FR-003, FR-005]
2. **Given** a seeded staff account, **When** the staff member signs in, **Then** they reach the staff
   area. [FR-003, FR-004, FR-005]
3. **Given** wrong credentials, **When** someone tries to sign in, **Then** sign-in is refused with a
   message that does not reveal whether the identifier exists. [FR-003]
4. **Given** a signed-in user, **When** they sign out, **Then** their protected pages and operations are
   no longer available until they sign in again. [FR-010]

---

### User Story 3 — Every operation is limited to its profile (Priority: P1)

As the operator of the system, I want each operation to be available only to the profile allowed to
perform it, so that passengers cannot perform staff tasks and nobody acts on another passenger's data.

**Why this priority**: RNF-11 applies to every protected endpoint of the system; the other features
reuse this rule.

**Independent Test**: call a staff-only operation and a passenger-only operation as an anonymous user,
as a passenger and as staff, and compare the results with the access rule.

**Acceptance Scenarios**:

1. **Given** an anonymous user, **When** they call an operation that requires an account, **Then** it is
   refused as "not signed in". [FR-006, FR-007]
2. **Given** a signed-in passenger, **When** they call a staff-only operation, **Then** it is refused as
   "not allowed", and nothing changes. [FR-006, FR-007]
3. **Given** a signed-in passenger, **When** they request another passenger's data, **Then** it is
   refused. [FR-009]
4. **Given** the component that manages accounts is unavailable, **When** an already signed-in user calls
   an operation of another component, **Then** that component still checks identity and profile and
   serves the request. [FR-008; RNF-03; TD-01]

---

### User Story 4 — Passenger consults and updates their profile (Priority: P2)

As a passenger, I want to see and change my account data so that it stays correct.

**Why this priority**: useful for account management (product vision, "profile management"), but no
other feature depends on it.

**Independent Test**: sign in as a passenger, change an editable field on the profile page, sign out and
in again, and confirm the change is kept.

**Acceptance Scenarios**:

1. **Given** a signed-in passenger, **When** they open the profile page, **Then** they see their own
   account data and profile. [FR-009]
2. **Given** a signed-in passenger, **When** they change an editable field with a valid value, **Then**
   the change is saved and shown. [FR-009]

### Edge Cases

- Two registrations with the same identifier arrive at the same time: only one account is created. [FR-002; RNF-05]
- A registration request is repeated after a timeout: the second attempt does not create a second
  account and tells the visitor the account already exists. [FR-002; RNF-05]
- A session has expired while a page is open: the next protected action asks the user to sign in again
  instead of failing silently. [FR-011]
- A passenger tries to reach a staff page by typing its address: the page is not shown. [FR-005, FR-006]
- Identifiers that differ only in letter case are treated as the same identifier. [FR-002]

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: A visitor MUST be able to create a passenger account by providing a name, an email
  address and a password. Invalid or missing data is refused with a message per field. [RF-15; C-01]
- **FR-002**: Each account MUST have a unique sign-in identifier; a registration with an identifier
  already in use MUST be refused and MUST NOT create a second account. [RF-15; RNF-05]
- **FR-003**: Passengers and staff MUST be able to sign in with their identifier and password. A failed
  sign-in MUST NOT reveal whether the identifier exists. [RNF-11]
- **FR-004**: Every account MUST have exactly one profile, passenger or staff. Registration always
  creates a passenger account; staff accounts are created only from seed data. [Q-05]
- **FR-005**: After signing in, a passenger MUST reach the passenger area and a staff member the staff
  area; passengers MUST NOT be able to open staff pages. [Q-05; RNF-11]
- **FR-006**: Every operation of the system MUST state whether it is public, for passengers, or for
  staff. Every staff member may perform every staff operation. Consulting the network, timetables and
  disruptions is public. [Q-05; RNF-11; RNF-03]
- **FR-007**: The component that performs an operation MUST itself check the caller's identity and
  profile, and MUST distinguish "not signed in" from "not allowed" in its answer. [RNF-11; conventions.md]
- **FR-008**: Checking identity and profile MUST NOT require the component that manages accounts to be
  available at the time of each request. [TD-01; RNF-03]
- **FR-009**: A signed-in passenger MUST be able to see their own account data and change the editable
  fields, and MUST NOT be able to see or change another passenger's data. [RF-15; RNF-11]
- **FR-010**: A signed-in user MUST be able to sign out; afterwards their protected pages and
  operations are no longer available from that browser.
- **FR-011**: A sign-in MUST stop being accepted 8 hours after it was made; the user then signs in
  again. [RNF-11; C-02]
- **FR-012**: Passwords MUST never be stored, logged, returned or shown in readable form, including in
  error messages and diagnostic logs. [RNF-11; principles.md §9]
- **FR-013**: Closing or deleting an account is not offered: accounts, and the tickets and history linked
  to them, are kept for the duration of the project. [RF-15; TD-06; C-03]

### Key Entities

- **Account**: a person who can sign in; has a name, a unique email address used as sign-in identifier,
  a protected password, one profile, and a creation date.
- **Profile**: passenger or staff; decides which operations the account may perform (Q-05).
- **Signed-in session**: proof that an account has signed in, carrying the account and its profile, valid
  for 8 hours; other components accept it without asking the account component each time.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A new passenger can register and sign in for the first time in under 2 minutes.
- **SC-002**: In 100% of the access tests, each protected operation refuses anonymous callers and callers
  with the wrong profile, and accepts callers with the right profile.
- **SC-003**: No readable password appears in stored data, logs or responses in any test run.
- **SC-004**: With the account component stopped, a passenger who was already signed in can still use
  the ticket and notification functions that need a sign-in.
- **SC-005**: Repeating a registration request never produces more than one account for the same
  identifier.

## Clarifications

### Session 2026-11-24

Answered by the student (@Gmoreira346), choosing the recommended option in each case.

- **C-01** Q: Which data is required at registration? → A: name, email address and password. (FR-001)
- **C-02** Q: How long does a sign-in stay valid? → A: 8 hours. (FR-011)
- **C-03** Q: Can a passenger close their account? → A: No; out of scope for the final delivery,
  consistent with TD-06 (history kept without deletion). (FR-013)

### Session 2026-12-05

Decided by @rodrigomanao (owner of the web foundation, 010).

- **C-04** Q: After registering, does the passenger sign in by hand? → A: No: the web signs them in with the details
  they registered with (the same `POST /api/v1/auth/login` as the sign-in page) and opens their account. If that
  sign-in does not work, the sign-in page says the account was created, as before. `core` is unchanged.
  (User Story 1, scenario 1)

## Assumptions

- **A-01**: Password recovery, email confirmation and account locking after repeated failures are out of
  scope for the final delivery; they are not in the project statement. A minimum password length of 8
  characters is assumed as a basic protection (RNF-11).
- **A-02**: Staff accounts are created only through seed data (Q-05); there is no page to manage staff
  accounts.
- **A-03**: The email address (C-01) is the sign-in identifier, compared without regard to letter case;
  it is not verified by sending an email.
- **A-04**: Signing in is the same for both profiles; the system sends each user to their area according
  to their profile.
- **Dependencies**: the web foundation (010) provides the layout and the route guard by profile; the
  technical form of the signed-in session and where accounts are stored belong to the plan (TD-01, TD-02).
