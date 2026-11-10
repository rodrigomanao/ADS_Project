#!/usr/bin/env bash
# Build and test one component using whatever build tool it declares.
# Components without a manifest yet (only a README) are skipped with a notice,
# so the pipeline can exist before the code does.
set -euo pipefail

dir="${1:?usage: build-component.sh <component-dir>}"
cd "$dir"

if [ -f gradlew ]; then
  sh ./gradlew --no-daemon build
elif [ -f mvnw ]; then
  sh ./mvnw -B -ntp verify
elif [ -f pom.xml ]; then
  mvn -B -ntp verify
elif [ -f build.gradle ] || [ -f build.gradle.kts ]; then
  gradle --no-daemon build
elif [ -f package.json ]; then
  # --ignore-scripts: dependency install scripts must not run in CI.
  npm ci --ignore-scripts
  npm run lint --if-present
  npm test --if-present
  npm run build --if-present
else
  echo "::notice title=$dir::No build manifest yet (pom.xml, build.gradle, package.json); nothing to build."
fi
