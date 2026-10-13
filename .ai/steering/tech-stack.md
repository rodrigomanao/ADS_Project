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
- **Database:** PostgreSQL, dedicated to the service
- **Migrations:** Flyway
- **Responsibilities:** Network, lines, stops, schedules, trips, and disruptions
- **Published events:** `DisruptionCreated`, `ScheduleChanged`

### services/ticketing (Backend)
- **Framework:** Spring Boot (Java 21 or Kotlin)
- **Build:** Gradle or Maven
- **Database:** PostgreSQL, dedicated to the service
- **Migrations:** Flyway
- **Responsibilities:** Tickets, validation, and occupancy
- **Published events:** `TicketPurchased`, `TicketValidated`, `OccupancyChanged`
- **Synchronous integration:** REST calls to `core-service` with timeout, retry,
  and circuit breaker

### services/notification (Backend)
- **Framework:** Spring Boot (Java 21 or Kotlin)
- **Build:** Gradle or Maven
- **Database:** PostgreSQL, dedicated to the service
- **Migrations:** Flyway
- **Responsibilities:** Subscriptions and notification preferences
- **Consumers:** RabbitMQ events, processed idempotently
- **External providers:** Email via SMTP and push notifications

### Infrastructure
- **API Gateway:** Traefik or Nginx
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
Each service owns its own PostgreSQL database. This provides relational integrity,
transactional guarantees, and clear data ownership without shared tables between
services.

### Why one database per service?
Database-per-service keeps service boundaries explicit and allows each service to
evolve and scale its persistence independently. Cross-service communication uses
REST or events instead of direct database access.

### Why RabbitMQ?
RabbitMQ provides asynchronous AMQP messaging for domain events such as schedule
changes, ticket purchases, and occupancy updates. Consumers must be idempotent so
events can be safely retried.

### Why REST and OpenAPI?
REST/JSON keeps synchronous service communication simple and interoperable.
OpenAPI documents the contracts and supports generated TypeScript clients for
type-safe frontend integration.

### Why an API Gateway?
Traefik or Nginx provides a single entry point for the web application, routing
requests to internal services while centralizing concerns such as TLS termination
and traffic management.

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
