#!/usr/bin/env bash
# Local verification with Docker (spec 002, tasks T008 and T010; updated for feature 005).
# Runs:  1) ./mvnw verify for core inside a Java 21 container (tests, Checkstyle, Testcontainers)
#        2) builds core and web from the working tree and starts the full local stack
#           (PostgreSQL, core, web; `make up`), then checks core's /health and the web page
#        3) stops the stack again (the local database is kept; `make reset` deletes it)
# Usage (from anywhere):  bash scripts/verify-local.sh
set -euo pipefail

root="$(cd "$(dirname "$0")/.." && pwd)"
core="$root/Backend/services/core"

step() { printf '\n==> %s\n' "$1"; }
cleanup() { make -C "$root" --no-print-directory down >/dev/null 2>&1 || true; }

command -v docker >/dev/null || { echo "docker not found"; exit 1; }
docker info >/dev/null 2>&1 || { echo "Docker is not running"; exit 1; }
command -v openssl >/dev/null || { echo "openssl not found"; exit 1; }

step "core: ./mvnw verify (tests + Checkstyle)"
# The database tests start PostgreSQL with Testcontainers, so the build container gets the Docker
# socket and reaches the test containers through the host (Docker Desktop: host.docker.internal).
docker run --rm \
  -v "$core":/src -w /src \
  -v metro-m2-cache:/root/.m2 \
  -v /var/run/docker.sock:/var/run/docker.sock \
  -e TESTCONTAINERS_HOST_OVERRIDE=host.docker.internal \
  --add-host host.docker.internal:host-gateway \
  eclipse-temurin:21-jdk \
  sh -c 'command -v curl >/dev/null || command -v wget >/dev/null ||
         { apt-get update -qq && apt-get install -y -qq curl >/dev/null; }
         sh ./mvnw -B -ntp verify'

step "full stack: build and start (make up)"
trap cleanup EXIT
make -C "$root" --no-print-directory up

step "full stack: check core /health and the web page"
if make -C "$root" --no-print-directory health; then
  echo "PASS: all checks succeeded"
else
  echo "FAIL: core or web did not answer"
  docker logs --tail 40 metro-local-core-1 2>&1 || true
  docker logs --tail 20 metro-local-web-1 2>&1 || true
  exit 1
fi
