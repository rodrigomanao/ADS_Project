# Core service (`services/core`)

Spring Boot service responsible for the public transport network, lines, stops, schedules,
trips and disruptions. At this stage it is a minimal skeleton with a single `GET /health`
endpoint, used to exercise the CI pipeline (build, test, Checkstyle, image). There is no
database access yet; the team decided on one shared PostgreSQL database for all services
(see `.ai/steering/tech-stack.md`).

Requires Java 21. Maven itself is downloaded by `./mvnw` on first use.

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
