# Core service (`services/core`)

Spring Boot service responsible for accounts and sign-in (feature 005), the network, lines, stops and
timetables (001 to 003) and disruptions (004). It owns schema `core` of the shared PostgreSQL database (TD-02),
migrated by Flyway at startup.

## Disruptions (feature 004)

Package `metro.core.disruptions`. Contract:
[disruptions-api.yaml](../../../.ai/sdd/specs/004-disruptions/contracts/disruptions-api.yaml).

| Operation | Who | What |
|---|---|---|
| `POST /api/v1/disruptions` | staff | Records a disruption; the same `requestId` records it once |
| `GET /api/v1/disruptions` | staff | All, in any state, newest first |
| `POST /api/v1/disruptions/{disruptionId}/closure` | staff | Closes before the end; the first closure is kept |
| `GET /api/v1/disruptions/effects?serviceDate=` | everyone | Changes of today's or yesterday's service day |

Recording writes `DisruptionCreated` to `outbox_event` in the same transaction. `metro.core.events` publishes it to
the exchange `metro.events`, key `disruption.created.v1`, at least once
([disruption-created.md](../../../.ai/sdd/specs/004-disruptions/contracts/disruption-created.md)). `core` starts and
works without RabbitMQ: events wait in the table. Settings: `SPRING_RABBITMQ_HOST`, `_PORT`, `_USERNAME`,
`_PASSWORD`; `metro.outbox.interval` (milliseconds) and `metro.outbox.enabled`.

Requires Java 21, and Docker for the tests (PostgreSQL and RabbitMQ containers). Maven itself is downloaded by `./mvnw` on first use.

## Build, test and run locally

```bash
./mvnw verify            # Checkstyle (validate phase), compile, tests, package
./mvnw spring-boot:run   # starts on http://localhost:8080 (PORT overrides it)
curl http://localhost:8080/health   # {"status":"UP"}
```

Checkstyle rules live in `checkstyle.xml`; any violation fails the build.

## Container

```bash
docker build -t metro-core .
docker run --rm -p 8080:8080 metro-core
```

The runtime image is `eclipse-temurin:21-jre-alpine`, running as the unprivileged `app` user,
with a health check on `/health`. In CI it is built by `.github/scripts/build-image.sh` and
published from `main` tagged with the commit SHA.
