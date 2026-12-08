# Tech Stack — Public Transport Platform

## Apps

### apps/web (Frontend)
- **Framework:** Next.js + TypeScript
- **Users:** Passengers and back-office staff
- **Communication:** HTTPS and REST/JSON through the API Gateway
- **E2E tests:** Playwright

**Why:** Next.js provides the frontend foundation for passenger and staff
experiences, while TypeScript and generated API clients keep the UI aligned with
the backend contracts.

### services/core (Backend)
- **Framework:** Spring Boot (Java 21 or Kotlin)
- **Build:** Gradle or Maven
- **Database:** shared PostgreSQL database (see "Why one shared database?")
- **Migrations:** Flyway
- **Responsibilities:** Network, lines, stops, schedules, trips, and disruptions;
  passenger and staff accounts, login, and signed JWTs (TD-01)
- **Published events:** `DisruptionCreated`, `ScheduleChanged`

### services/ticketing (Backend)
- **Framework:** Spring Boot (Java 21 or Kotlin)
- **Build:** Gradle or Maven
- **Database:** shared PostgreSQL database (see "Why one shared database?")
- **Migrations:** Flyway
- **Responsibilities:** Tickets, validation, and occupancy
- **Published events:** `TicketPurchased`, `TicketValidated`, `OccupancyChanged`
- **Synchronous integration:** REST calls to `core-service` with timeout, retry,
  and circuit breaker

### services/notification (Backend)
- **Framework:** Spring Boot (Java 21 or Kotlin)
- **Build:** Gradle or Maven
- **Database:** shared PostgreSQL database (see "Why one shared database?")
- **Migrations:** Flyway
- **Responsibilities:** Subscriptions, notification preferences, and the in-app
  notification inbox
- **Consumers:** RabbitMQ events, processed idempotently
- **Delivery channel:** in-app only, shown in the web application; no email or push
  (Q-03, decided 2026-11-24)

### Infrastructure
- **API Gateway:** Nginx (chosen 2026-11-30 for U6 over Traefik: a static, readable
  configuration in `infra/dev/gateway/nginx.conf`, and no access to the Docker socket)
- **Message broker:** RabbitMQ (AMQP)
- **API contracts:** OpenAPI with `springdoc-openapi` and generated TypeScript 
clients
- **Observability:** Prometheus, Grafana, and Loki

## Versions (majors)

Next.js · TypeScript · Spring Boot · Java 21 · Kotlin · PostgreSQL · Flyway ·
RabbitMQ · OpenAPI · Traefik/Nginx · Prometheus · Grafana · Loki

The exact versions and build configuration live in each application or service
manifest. When a major version changes, update this file with the decision-relevant
impact on the platform.

## Architectural Decisions

### Why Spring Boot?
Spring Boot provides a mature foundation for independently deployable services,
with strong support for REST APIs, operational tooling, validation, testing, and
the Java/Kotlin ecosystem.

### Why PostgreSQL?
PostgreSQL provides relational integrity and transactional guarantees for network,
timetable, ticket, and subscription data.

### Why one shared database?
Diagram: [`Documentation/Architecture-Diagram-v2.svg`](../../Documentation/Architecture-Diagram-v2.svg).

**Team decision, 2026-11-10** (replaces the earlier database-per-service choice).
All services use a single PostgreSQL database. This reduces the infrastructure the
team must provision and operate in the development and production environments
(one database container, one backup, one set of credentials to manage) and allows
transactions across tables owned by different services.

Trade-offs accepted by the team:
- Services are coupled through the shared schema: a migration in one service can
  break another, so every migration is reviewed by the owners of the affected tables.
- A database failure affects all services at once (relevant to RNF-03 and RNF-10).
- Services can no longer scale or evolve their persistence independently (RNF-16).

To keep service boundaries visible, each table has one owning service, recorded in
the feature design. Only the owner writes to its tables; other services use the
owner's REST API or events, as before.

**Team decision, 2026-11-24** (TD-02 in `Documentation/Structure.md` §4.1): one
schema per service (`core`, `ticketing`, `notification`), each migrated by that
service's Flyway; all services share the same database credentials, and the
table-ownership rule is enforced by review.

### Why RabbitMQ?
RabbitMQ provides asynchronous AMQP messaging for domain events such as schedule
changes, ticket purchases, and occupancy updates. Consumers must be idempotent so
events can be safely retried.

### Why REST and OpenAPI?
REST/JSON keeps synchronous service communication simple and interoperable.
OpenAPI documents the contracts and supports generated TypeScript clients for
type-safe frontend integration.

### Why an API Gateway?
Nginx (Traefik was the alternative) provides a single entry point for the web application, routing
requests to internal services while centralizing concerns such as TLS termination
and traffic management. Since 2026-12-07 it terminates HTTPS on each VM with a self-signed certificate made
on the VM (the VMs have no public domain); see `Documentation/Pipeline.md` §11.

### Why Flyway?
Flyway versions database schema changes alongside the service code, making
migrations repeatable, reviewable, and consistent across environments.

### Why these quality and testing tools?
Checkstyle and SpotBugs enforce Java code quality; SonarQube and JaCoCo provide
quality and coverage reporting; PIT measures test effectiveness through mutation
testing. JUnit 5 covers unit and integration tests, Testcontainers provides
realistic PostgreSQL and RabbitMQ dependencies, and Playwright validates complete
user flows.

### Why Prometheus, Grafana, and Loki?
Prometheus collects service metrics, Grafana provides operational dashboards, and
Loki centralizes container logs. Together they support monitoring both synchronous
requests and asynchronous event processing.
