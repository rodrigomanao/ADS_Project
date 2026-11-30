# syntax=docker/dockerfile:1
# Multi-stage image for the core service.

# Same Maven version as .mvn/wrapper/maven-wrapper.properties.
FROM maven:3.9.11-eclipse-temurin-21 AS build
WORKDIR /src
# Resolve dependencies in a separate layer so source changes do not re-download them.
COPY pom.xml checkstyle.xml ./
RUN mvn -B -ntp dependency:go-offline
COPY src src
# Tests and Checkstyle already run in the CI "Backend" job; here we only package.
RUN mvn -B -ntp -DskipTests -Dcheckstyle.skip package \
 && cp target/core-*.jar /src/app.jar

FROM eclipse-temurin:21-jre-alpine AS runtime
WORKDIR /app
RUN addgroup -S app && adduser -S -G app app
COPY --from=build --chown=app:app /src/app.jar app.jar
USER app
ENV PORT=8080
EXPOSE 8080
# DELIBERATELY BROKEN for the recovery test (002 T016, T024; Documentation/Pipeline.md).
# The health check asks for a path that does not exist, so the container never becomes
# healthy: CI still passes, the development deployment fails and deploy.sh must start the
# previous version again. Reverted by the next pull request. Never promote this commit.
HEALTHCHECK --interval=30s --timeout=3s --start-period=20s --retries=3 \
  CMD wget -qO- "http://127.0.0.1:${PORT}/health-broken" > /dev/null || exit 1
ENTRYPOINT ["java", "-XX:MaxRAMPercentage=75", "-jar", "/app/app.jar"]
