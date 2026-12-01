# Notification service

Spring Boot service (Java 21, Maven Wrapper) responsible for: Subscriptions, notification preferences and the in-app notification inbox (feature 009; in-app only, Q-03).

Created as the platform skeleton (U6 in `Documentation/Team-Plan.md`): it only answers `GET /health`
with `{"status":"UP"}`. It runs on the development and production VMs behind the Nginx gateway,
at `/api/notification/` (see `infra/dev/compose.yaml` and `infra/dev/gateway/nginx.conf`).

- Build and test: `./mvnw verify` (needs JDK 21; tests and Checkstyle).
- Java package: `metro.notification` (as `metro.core` in core).
- Configuration already passed by the compose file, for the feature that needs it: `SPRING_DATASOURCE_*`
  (shared database, schema `notification`, TD-02), `SPRING_RABBITMQ_*` (RabbitMQ) and `METRO_JWT_PUBLIC_KEY`
  (token verification, `.ai/sdd/specs/005-accounts-and-access/contracts/access-token.md`).
