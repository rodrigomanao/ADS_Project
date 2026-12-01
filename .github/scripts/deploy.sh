#!/usr/bin/env bash
# Deployment of one environment on the VM where it runs (Milestone 3, D-07).
#
#   deploy.sh deploy     replace the running images with IMAGE_TAG; if the new
#                        version is not healthy, start the previous one again
#   deploy.sh rollback   run the previous version again (manual rollback)
#
# Strategy: recreate. `docker compose up` replaces core and web with the new
# images, so the environment is unavailable for the seconds it takes them to
# start. The database container and its volume are kept.
#
# Called by .github/workflows/deploy.yml and rollback.yml on the self-hosted
# runner of the environment. Environment variables:
#   METRO_ENV             dev | prod (compose project metro-<env>)
#   IMAGE_TAG             commit SHA of the images to deploy (deploy only)
#   DB_PASSWORD           database password of this environment
#   CORE_JWT_PRIVATE_KEY  RSA private key of core (feature 005)
#   STAFF_SEED_ACCOUNTS   optional staff seed (feature 005)
#   RABBITMQ_PASSWORD     password of the RabbitMQ user `metro` (U6)
#   METRO_JWT_PUBLIC_KEY  optional; public key for the services that verify tokens
#   METRO_STATE_DIR       optional; default ~/metro-state/<env>
#
# core and web exist in every version. ticketing and notification exist from U6
# on: a version whose images do not include them (a rollback to an older commit)
# runs without them, and the gateway answers 502 on their paths.
#
# State (plain files in METRO_STATE_DIR): current_tag, previous_tag.
set -euo pipefail

ACTION="${1:-}"
case "$ACTION" in
  deploy | rollback) ;;
  *) echo "usage: $0 deploy|rollback" >&2; exit 2 ;;
esac

case "${METRO_ENV:-}" in
  dev | prod) ;;
  *) echo "METRO_ENV must be dev or prod" >&2; exit 2 ;;
esac
: "${DB_PASSWORD:?set DB_PASSWORD}"
: "${CORE_JWT_PRIVATE_KEY:?set CORE_JWT_PRIVATE_KEY}"
: "${RABBITMQ_PASSWORD:?set RABBITMQ_PASSWORD}"
if [[ "$ACTION" == deploy ]]; then : "${IMAGE_TAG:?set IMAGE_TAG}"; fi

COMPOSE_FILE="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../infra/dev" && pwd)/compose.yaml"
PROJECT="metro-${METRO_ENV}"
STATE_DIR="${METRO_STATE_DIR:-$HOME/metro-state/$METRO_ENV}"
mkdir -p "$STATE_DIR"

# The compose file keeps the Milestone 2 variable name.
export DEV_DB_PASSWORD="$DB_PASSWORD"
export CORE_JWT_PRIVATE_KEY
export STAFF_SEED_ACCOUNTS="${STAFF_SEED_ACCOUNTS:-}"
export RABBITMQ_PASSWORD
export METRO_JWT_PUBLIC_KEY="${METRO_JWT_PUBLIC_KEY:-}"

# Application images built by CI for every commit, and those that only exist
# for commits from U6 on.
REQUIRED_APPS=(core web)
OPTIONAL_APPS=(ticketing notification)

log() { echo "[deploy:$METRO_ENV] $*"; }
summary() { if [[ -n "${GITHUB_STEP_SUMMARY:-}" ]]; then echo "$*" >>"$GITHUB_STEP_SUMMARY"; fi; }
read_state() { if [[ -f "$STATE_DIR/$1" ]]; then cat "$STATE_DIR/$1"; fi; }
write_state() { printf '%s\n' "$2" >"$STATE_DIR/$1"; }
compose() { docker compose -p "$PROJECT" -f "$COMPOSE_FILE" "$@"; }

# Only one deployment or rollback at a time per environment.
exec 9>"$STATE_DIR/lock"
flock 9

# Tag that is running now. First run (no state yet): read it from the
# running core container, if there is one.
current_tag() {
  local tag id image
  tag="$(read_state current_tag)"
  if [[ -z "$tag" ]]; then
    id="$(compose ps -q core 2>/dev/null || true)"
    if [[ -n "$id" ]]; then
      image="$(docker inspect --format '{{.Config.Image}}' "$id" 2>/dev/null || true)"
      tag="${image##*:}"
    fi
  fi
  echo "$tag"
}

# Wait until core and web answer on the host ports, the gateway answers on port
# 80 (its own health, the web through it) and every optional service that runs
# answers /health through the gateway.
verify() {
  local ok app
  for _ in $(seq 1 30); do
    ok=1
    curl -fsS -o /dev/null http://localhost:8080/health || ok=0
    curl -fsS -o /dev/null http://localhost:3000/ || ok=0
    curl -fsS -o /dev/null http://localhost/gateway/health || ok=0
    curl -fsS -o /dev/null http://localhost/ || ok=0
    for app in "$@"; do
      curl -fsS -o /dev/null "http://localhost/api/$app/health" || ok=0
    done
    if [[ $ok == 1 ]]; then return 0; fi
    sleep 2
  done
  return 1
}

# Run the images of one commit. Returns non-zero if they do not become healthy.
run_tag() {
  local tag="$1" app
  local present=() missing=()
  log "starting images $tag"
  IMAGE_TAG="$tag" compose pull db rabbitmq gateway "${REQUIRED_APPS[@]}" || return 1
  for app in "${OPTIONAL_APPS[@]}"; do
    if IMAGE_TAG="$tag" compose pull "$app" >/dev/null 2>&1; then
      present+=("$app")
    else
      missing+=("$app")
    fi
  done
  if ((${#missing[@]})); then
    log "no ${missing[*]} images for $tag; running without them"
    IMAGE_TAG="$tag" compose rm -sf "${missing[@]}" || true
  fi
  IMAGE_TAG="$tag" compose up -d --remove-orphans --wait --wait-timeout 180 \
    db rabbitmq "${REQUIRED_APPS[@]}" ${present[@]+"${present[@]}"} gateway || return 1
  verify ${present[@]+"${present[@]}"} || return 1
}

CURRENT="$(current_tag)"
PREVIOUS="$(read_state previous_tag)"

if [[ "$ACTION" == deploy ]]; then
  if run_tag "$IMAGE_TAG"; then
    if [[ -n "$CURRENT" && "$CURRENT" != "$IMAGE_TAG" ]]; then
      write_state previous_tag "$CURRENT"
    fi
    write_state current_tag "$IMAGE_TAG"
    docker image prune -f >/dev/null || true
    log "live: $IMAGE_TAG (previous: $(read_state previous_tag))"
    summary "Deployed \`$IMAGE_TAG\` to **$METRO_ENV** (previous: \`$(read_state previous_tag)\`)."
    exit 0
  fi

  log "new version $IMAGE_TAG is not healthy"
  IMAGE_TAG="$IMAGE_TAG" compose logs --tail 50 core web || true
  if [[ -n "$CURRENT" && "$CURRENT" != "$IMAGE_TAG" ]]; then
    log "automatic rollback to $CURRENT"
    if run_tag "$CURRENT"; then
      summary "Deployment of \`$IMAGE_TAG\` to **$METRO_ENV** failed; automatic rollback to \`$CURRENT\` succeeded."
    else
      summary "Deployment of \`$IMAGE_TAG\` to **$METRO_ENV** failed and the automatic rollback to \`$CURRENT\` failed too."
    fi
  else
    summary "Deployment of \`$IMAGE_TAG\` to **$METRO_ENV** failed; no previous version to return to."
  fi
  exit 1
fi

# rollback
if [[ -z "$PREVIOUS" ]]; then
  log "no previous version recorded; nothing to roll back to"
  summary "Rollback of **$METRO_ENV**: no previous version recorded."
  exit 1
fi
if run_tag "$PREVIOUS"; then
  write_state previous_tag "$CURRENT"
  write_state current_tag "$PREVIOUS"
  log "rolled back: live $PREVIOUS (previous: $CURRENT)"
  summary "Rolled back **$METRO_ENV** to \`$PREVIOUS\` (was \`$CURRENT\`)."
  exit 0
fi
log "rollback to $PREVIOUS failed; trying $CURRENT again"
run_tag "$CURRENT" || true
summary "Rollback of **$METRO_ENV** to \`$PREVIOUS\` failed."
exit 1
