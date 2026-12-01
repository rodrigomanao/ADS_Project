# syntax=docker/dockerfile:1
# Multi-stage image for the notification service (same layout as core).

# Same Maven version as .mvn/wrapper/maven-wrapper.properties. Dependabot updates the wrapper but not
# this line: change both together.
FROM maven:3.10.2-eclipse-temurin-21 AS build
WORKDIR /src
# Resolve dependencies in a separate layer so source changes do not re-download them.
COPY pom.xml checkstyle.xml ./
RUN mvn -B -ntp dependency:go-offline
COPY src src
# Tests and Checkstyle already run in the CI "Backend" job; here we only package.
RUN mvn -B -ntp -DskipTests -Dcheckstyle.skip package \
 && cp target/notification-*.jar /src/app.jar

FROM eclipse-temurin:21-jre-alpine AS runtime
WORKDIR /app
RUN addgroup -S app && adduser -S -G app app
COPY --from=build --chown=app:app /src/app.jar app.jar
USER app
ENV PORT=8080
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s --start-period=20s --retries=3 \
  CMD wget -qO- "http://127.0.0.1:${PORT}/health" > /dev/null || exit 1
ENTRYPOINT ["java", "-XX:MaxRAMPercentage=75", "-jar", "/app/app.jar"]
