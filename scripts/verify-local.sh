#!/usr/bin/env bash
# Local verification of the Milestone 2 components with Docker (spec 002, tasks T008 and T010).
# Runs:  1) ./mvnw verify for core inside a Java 21 container (tests + Checkstyle)
#        2) docker build for core and web
#        3) starts the core container and checks GET /health
# Usage (from anywhere):  bash scripts/verify-local.sh
set -euo pipefail

root="$(cd "$(dirname "$0")/.." && pwd)"
core="$root/Backend/services/core"
web="$root/Frontend/apps/web"
port=18080
name=metro-core-verify

step() { printf '\n==> %s\n' "$1"; }
cleanup() { docker rm -f "$name" >/dev/null 2>&1 || true; }
trap cleanup EXIT

command -v docker >/dev/null || { echo "docker not found"; exit 1; }
docker info >/dev/null 2>&1 || { echo "Docker is not running"; exit 1; }

step "core: ./mvnw verify (tests + Checkstyle)"
docker run --rm \
  -v "$core":/src -w /src \
  -v metro-m2-cache:/root/.m2 \
  eclipse-temurin:21-jdk \
  sh -c 'command -v curl >/dev/null || command -v wget >/dev/null ||
         { apt-get update -qq && apt-get install -y -qq curl >/dev/null; }
         sh ./mvnw -B -ntp verify'

step "core: docker build"
docker build -t metro-core:local "$core"

step "web: docker build"
docker build -t metro-web:local "$web"

step "core: run container and check /health"
docker run -d --name "$name" -p "$port:8080" metro-core:local >/dev/null
body=""
for _ in $(seq 1 30); do
  body="$(curl -fsS "http://localhost:$port/health" 2>/dev/null || true)"
  [ -n "$body" ] && break
  sleep 1
done
echo "response: ${body:-<none>}"
if [ "$body" = '{"status":"UP"}' ]; then
  echo "PASS: all checks succeeded"
else
  echo "FAIL: /health did not return {\"status\":\"UP\"}"
  docker logs "$name" | tail -20
  exit 1
fi
