# Ticketing service

Spring Boot service (Java 21, Maven Wrapper) responsible for: Tickets, ticket validation and occupancy (features 006, 007 and 008).

It runs on the development and production VMs behind the Nginx gateway, at `/api/ticketing/` (see
`infra/dev/compose.yaml` and `infra/dev/gateway/nginx.conf`).

## What it owns now

- `GET /health` (U6 platform skeleton).
- **Occupancy (feature 008)**, package `metro.ticketing.occupancy`:
  - consumes `TicketValidated` (`ticket.validated.v1`) from the `metro.events` exchange, queue
    `occupancy.ticket-validated` with dead-letter queue `occupancy.ticket-validated.dlq`;
  - counts each validation once per trip and service day (schema `ticketing`, tables `trip_occupancy`,
    `counted_validation`);
  - publishes `OccupancyChanged` (`occupancy.changed.v1`) through the outbox table `outbox_event`;
  - `GET /api/v1/occupancy/trips` (staff only) and `GET /api/v1/occupancy/levels` (public, levels only).
  Contracts: `.ai/sdd/specs/008-occupancy/contracts/`.
- Token verification with core's public key (`METRO_JWT_PUBLIC_KEY`), as
  `.ai/sdd/specs/005-accounts-and-access/contracts/access-token.md`. Without the key the service starts and refuses
  every token.

## Build and test

- `./mvnw verify` (JDK 21; Checkstyle and tests). The Spring tests start PostgreSQL 17 and RabbitMQ 4.1 with
  Testcontainers, so **Docker must be running** (as for `core`'s database tests).
- Java package: `metro.ticketing` (as `metro.core` in core).
- Configuration (passed by the compose file): `SPRING_DATASOURCE_*` (shared database, schema `ticketing`, TD-02),
  `SPRING_RABBITMQ_*`, `METRO_JWT_PUBLIC_KEY`, `CORE_API_URL` (timetables, to check the trip of a validation).
- Until feature 007 publishes validations, publish them by hand: `.ai/sdd/specs/008-occupancy/quickstart.md`.
