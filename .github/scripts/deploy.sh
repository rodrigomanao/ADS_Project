#!/usr/bin/env bash
# Deployment of one environment on the VM where it runs (Milestone 3, D-07).
#
#   deploy.sh deploy     replace the running images with IMAGE_TAG; if the new
#                        version is not healthy, start the previous one again
#   deploy.sh rollback   run the previous version again (manual rollback)
#
# Strategy: recreate (002 D-07). `docker compose up` replaces core and web with the new
# images, so the environment is unavailable for the seconds it takes them to
# start. The database container and its volume are kept; a dump of the database
# is taken first (013).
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
# State (plain files in METRO_STATE_DIR): current_tag, previous_tag; tls/ (HTTPS certificate), backups/ (database
# dumps, 013) and grafana-admin-password (013), made on the VM the first time and kept.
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

# HTTPS (013, 2026-12-07). The gateway serves the site on GATEWAY_TLS_PORT (443 unless the environment says
# otherwise, for a network that drops 443) with this VM's certificate in $STATE_DIR/tls, and port 80 redirects.
export GATEWAY_TLS_PORT="${GATEWAY_TLS_PORT:-443}"
if [[ "$GATEWAY_TLS_PORT" == 443 ]]; then export HTTPS_PORT_SUFFIX=""; else export HTTPS_PORT_SUFFIX=":$GATEWAY_TLS_PORT"; fi
export TLS_DIR="$STATE_DIR/tls"

# Monitoring and backups (013). Alloy sends only this project's logs; the dumps are written as the runner's user.
export METRO_PROJECT="$PROJECT"
export BACKUP_DIR="$STATE_DIR/backups"
BACKUP_UID="$(id -u)"
BACKUP_GID="$(id -g)"
export BACKUP_UID BACKUP_GID
mkdir -p "$BACKUP_DIR"
chmod 700 "$BACKUP_DIR"

# The gateway's configuration is a mounted file: its hash, as a label of the service (compose.yaml), makes
# `compose up` recreate the gateway when the file changes, instead of keeping the old one running.
GATEWAY_CONFIG_HASH="$(sha256sum "$(dirname "$COMPOSE_FILE")/gateway/nginx.conf" | cut -c1-16)"
export GATEWAY_CONFIG_HASH

# Grafana's admin password (013): made once on the VM, readable by the runner's user only, never a GitHub secret.
# Grafana reads it when it creates its database (the first start); later changes are made in Grafana.
GRAFANA_PASSWORD_FILE="$STATE_DIR/grafana-admin-password"
if [[ ! -s "$GRAFANA_PASSWORD_FILE" ]]; then
  (umask 077 && openssl rand -hex 16 >"$GRAFANA_PASSWORD_FILE")
fi
GRAFANA_ADMIN_PASSWORD="$(cat "$GRAFANA_PASSWORD_FILE")"
export GRAFANA_ADMIN_PASSWORD

# Monitoring and backup services (013). They are started after the application is verified, and their failure is
# reported but does not fail the deployment: the passengers' service does not depend on them.
MONITORING=(backup prometheus blackbox loki alloy grafana)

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

# The VM's self-signed certificate, made once and kept across deployments and rollbacks (the key never leaves
# the VM). Named for localhost, the VM's host name and its addresses, so browsers on the DEI network can accept it.
ensure_certificate() {
  if [[ -s "$TLS_DIR/cert.pem" && -s "$TLS_DIR/key.pem" ]]; then return 0; fi
  if ! command -v openssl >/dev/null; then
    log "openssl is needed to make the HTTPS certificate"
    return 1
  fi
  local san address
  san="DNS:localhost,DNS:$(hostname),IP:127.0.0.1"
  for address in $(hostname -I 2>/dev/null); do
    if [[ "$address" != *:* ]]; then san+=",IP:$address"; fi
  done
  mkdir -p "$TLS_DIR"
  chmod 700 "$TLS_DIR"
  openssl req -x509 -newkey rsa:2048 -nodes -sha256 -days 825 \
    -subj "/CN=MetroIsJustABus $METRO_ENV" -addext "subjectAltName=$san" \
    -keyout "$TLS_DIR/key.pem" -out "$TLS_DIR/cert.pem" 2>/dev/null || return 1
  chmod 600 "$TLS_DIR/key.pem"
  chmod 644 "$TLS_DIR/cert.pem"
  log "made a self-signed HTTPS certificate for $san"
}

# Wait until core and web answer on the host ports, the gateway answers on port
# 80 (its own health) and over HTTPS (the web through it), and every optional
# service that runs answers /health through it. -k: the certificate is self-signed.
verify() {
  local ok app
  local site="https://localhost:$GATEWAY_TLS_PORT"
  for _ in $(seq 1 30); do
    ok=1
    curl -fsS -o /dev/null http://localhost:8080/health || ok=0
    curl -fsS -o /dev/null http://localhost:3000/ || ok=0
    curl -fsS -o /dev/null http://localhost/gateway/health || ok=0
    curl -fsSk -o /dev/null "$site/" || ok=0
    for app in "$@"; do
      curl -fsSk -o /dev/null "$site/api/$app/health" || ok=0
    done
    if [[ $ok == 1 ]]; then return 0; fi
    sleep 2
  done
  return 1
}

# A dump of the database before a deployment changes it (013, RNF-14): Flyway migrations run when the new images
# start, and a rollback does not undo them. Skipped when the database is not running (first deployment).
backup_before() {
  local tag="$1"
  if [[ -z "$(compose ps -q --status running db 2>/dev/null || true)" ]]; then
    log "no running database; no backup before $tag"
    return 0
  fi
  IMAGE_TAG="$tag" compose run --rm --no-deps -T backup once "before-${tag:0:7}"
}

# Every deployment pulls the application images of a new commit, tagged with its SHA. Only the live version and
# the previous one (for a quick rollback) are kept; older ones are removed so the VM's disk does not fill up
# (2026-12-08: 158 images, 16 GB, filled the development VM's 23 GB disk). An older version is still in GHCR: a
# deployment or rollback to it pulls it again. Images in use by a container are never removed.
APP_IMAGES="ghcr.io/rodrigomanao/ads_project"
remove_old_images() {
  local ref tag keep removed=0
  while read -r ref; do
    tag="${ref##*:}"
    for keep in "$@"; do
      if [[ -n "$keep" && "$tag" == "$keep" ]]; then continue 2; fi
    done
    if docker image rm "$ref" >/dev/null 2>&1; then removed=$((removed + 1)); fi
  done < <(docker image ls --format '{{.Repository}}:{{.Tag}}' | grep "^$APP_IMAGES/" || true)
  docker image prune -f >/dev/null 2>&1 || true
  log "removed $removed old application image(s); kept ${*:-none}"
}

start_monitoring() {
  if IMAGE_TAG="$1" compose up -d "${MONITORING[@]}"; then
    log "monitoring: ${MONITORING[*]} started"
  else
    log "monitoring did not start (the application is not affected)"
    summary "Monitoring did not start on **$METRO_ENV**; see the job log."
  fi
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
  start_monitoring "$tag"
}

ensure_certificate || { log "no HTTPS certificate; nothing was changed"; exit 1; }

CURRENT="$(current_tag)"
PREVIOUS="$(read_state previous_tag)"

if [[ "$ACTION" == deploy ]]; then
  backup_before "$IMAGE_TAG" || { log "the backup before $IMAGE_TAG failed; nothing was changed"; exit 1; }
  if run_tag "$IMAGE_TAG"; then
    if [[ -n "$CURRENT" && "$CURRENT" != "$IMAGE_TAG" ]]; then
      write_state previous_tag "$CURRENT"
    fi
    write_state current_tag "$IMAGE_TAG"
    remove_old_images "$IMAGE_TAG" "$(read_state previous_tag)"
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
  remove_old_images "$PREVIOUS" "$CURRENT"
  log "rolled back: live $PREVIOUS (previous: $CURRENT)"
  summary "Rolled back **$METRO_ENV** to \`$PREVIOUS\` (was \`$CURRENT\`)."
  exit 0
fi
log "rollback to $PREVIOUS failed; trying $CURRENT again"
run_tag "$CURRENT" || true
summary "Rollback of **$METRO_ENV** to \`$PREVIOUS\` failed."
exit 1
