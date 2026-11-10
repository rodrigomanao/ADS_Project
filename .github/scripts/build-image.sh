#!/usr/bin/env bash
# Build (and optionally push) the container image of one component.
# usage: build-image.sh <component-dir> <image-name> [push]
# Components without a Dockerfile yet are skipped with a notice.
# Images are tagged with the full commit SHA so that every deployed image can be
# traced to the source version that produced it (RNF-17).
set -euo pipefail

dir="${1:?usage: build-image.sh <component-dir> <image-name> [push]}"
name="${2:?missing image name}"
mode="${3:-build}"

if [ ! -f "$dir/Dockerfile" ]; then
  echo "::notice title=$name::No Dockerfile yet in $dir; image build skipped."
  exit 0
fi

repo="${GITHUB_REPOSITORY,,}"
image="ghcr.io/${repo}/${name}"
sha="${GITHUB_SHA:?GITHUB_SHA is not set}"

docker build \
  --label "org.opencontainers.image.source=https://github.com/${GITHUB_REPOSITORY}" \
  --label "org.opencontainers.image.revision=${sha}" \
  -t "${image}:${sha}" "$dir"

if [ "$mode" = "push" ]; then
  echo "${REGISTRY_TOKEN:?missing token}" | docker login ghcr.io -u "${REGISTRY_USER:?missing user}" --password-stdin
  docker push "${image}:${sha}"
  echo "Published ${image}:${sha}" >> "${GITHUB_STEP_SUMMARY:-/dev/null}"
fi
