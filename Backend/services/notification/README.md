# Notification service

Spring Boot service (Java 21, Maven Wrapper) responsible for: Subscriptions, notification preferences and the in-app notification inbox (feature 009; in-app only, Q-03).

It runs on the development and production VMs behind the Nginx gateway, at `/api/notification/`
(see `infra/dev/compose.yaml` and `infra/dev/gateway/nginx.conf`). Specification: `.ai/sdd/specs/009-subscriptions-and-notifications/`.

- Build and test: `./mvnw verify` (needs JDK 21 and Docker; tests with PostgreSQL and RabbitMQ in containers, and Checkstyle).
- Java package: `metro.notification` (as `metro.core` in core).
- Operations (`contracts/notification-api.yaml`): `GET /health` (public), `/api/v1/subscriptions`, `/api/v1/preferences`
  and `/api/v1/notifications`, for passengers only.
- Consumes `DisruptionCreated` from its own queue `notification.disruption-created`
  (`contracts/disruption-consumer.md`). It sends no e-mail or push.

Configuration, from the environment (passed by the compose file):

| Variable | What it is |
|---|---|
| `SPRING_DATASOURCE_URL`, `_USERNAME`, `_PASSWORD` | shared database, schema `notification` (TD-02), migrated by this service; required |
| `SPRING_RABBITMQ_HOST`, `_PORT`, `_USERNAME`, `_PASSWORD` | RabbitMQ; the service answers without it and consumes when it is back |
| `METRO_JWT_PUBLIC_KEY` | verifies tokens (`005 contracts/access-token.md`); without it every token is refused |
| `CORE_API_URL` | `core`, asked only when something new is followed (P-03) |
| `PORT` | default 8080 |
