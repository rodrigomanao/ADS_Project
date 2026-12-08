#!/usr/bin/env bash
# Integration and resilience tests of feature 012 (RNF-03 to RNF-06, RNF-10), run against the local stack (`make up`).
#
# They stop and crash containers, so they need Docker access to the stack. They run locally, or on a VM by someone
# with SSH (PROJECT=metro-dev and the VM's addresses). They write test data: accounts `resilience-…@example.test`,
# tickets, validations, and one short disruption on line-1, which is closed at the end.
#
#   bash tests/resilience/resilience.sh            all tests
#   bash tests/resilience/resilience.sh R3 R5      only these
#
# Environment (defaults suit `make up`):
#   BASE      the gateway, https://localhost:8443   CORE   core's own port, http://localhost:8080
#   PROJECT   the Compose project, metro-local      SEED   staff seed file, .local/staff-seed (email:name:password)
#   MQ_PASSWORD_FILE  RabbitMQ password file, .local/rabbitmq-password (only R4 needs it)
#
# R1  RNF-03  notification stopped: consultation, tickets and sign-in keep working; the inbox says it is unavailable
# R2  RNF-04  ticketing stopped: the tickets page says "temporarily unavailable" plainly; consultation keeps working
# R3  RNF-06  a disruption recorded while notification is stopped reaches the follower once it is back
# R4  RNF-05  the same DisruptionCreated delivered twice more gives still one notification
# R5  RNF-05  a purchase sent again (once, then five at the same time) with the same key gives one ticket
# R6  RNF-05  a validation sent five times at the same time with the same key is decided and recorded once
# R7  RNF-10  core crashes (its process ends); it is back, and passengers can consult, within 15 minutes
# shellcheck disable=SC2016 # wait_until evaluates its check later, so the checks are single-quoted on purpose
set -uo pipefail

root="$(cd "$(dirname "$0")/../.." && pwd)"
BASE="${BASE:-https://localhost:8443}"
CORE="${CORE:-http://localhost:8080}"
PROJECT="${PROJECT:-metro-local}"
SEED="${SEED:-$root/.local/staff-seed}"
MQ_PASSWORD_FILE="${MQ_PASSWORD_FILE:-$root/.local/rabbitmq-password}"
RUN="$(date +%s)"
UNAVAILABLE="temporarily unavailable"

for tool in curl jq docker uuidgen; do command -v "$tool" >/dev/null || { echo "$tool is needed"; exit 2; }; done

passed=0
failed=0
results=()
container() { echo "$PROJECT-$1-1"; }
note() { printf '      %s\n' "$*"; }
pass() { passed=$((passed + 1)); results+=("PASS  $1"); printf 'PASS  %s\n' "$1"; }
fail() { failed=$((failed + 1)); results+=("FAIL  $1: $2"); printf 'FAIL  %s: %s\n' "$1" "$2"; }
wanted() { ((${#SELECTED[@]} == 0)) && return 0; local id; for id in "${SELECTED[@]}"; do [[ "$id" == "$1" ]] && return 0; done; return 1; }
uuid() { uuidgen | tr '[:upper:]' '[:lower:]'; }

# HTTP helpers. code URL [curl args] prints the status; body URL [curl args] prints the body.
code() { local url="$1"; shift; curl -ks -o /dev/null -w '%{http_code}' --max-time 15 "$@" "$url"; }
body() { local url="$1"; shift; curl -ks --max-time 15 "$@" "$url"; }
json() { # method URL token|none [data] [curl args]
  local method="$1" url="$2" token="$3" data="${4:-}" auth=()
  shift 3; (($#)) && shift
  [[ "$token" != none ]] && auth=(-H "Authorization: Bearer $token")
  curl -ks --max-time 15 -X "$method" ${auth[@]+"${auth[@]}"} -H 'Content-Type: application/json' \
    ${data:+-d "$data"} "$@" "$url"; }

# Waits (up to $2 seconds) until `$1` succeeds; prints the seconds it took.
wait_until() {
  local check="$1" limit="$2" start now
  start=$(date +%s)
  while ! eval "$check" >/dev/null 2>&1; do
    now=$(date +%s)
    if ((now - start >= limit)); then return 1; fi
    sleep 2
  done
  echo $(($(date +%s) - start))
}
healthy() { [[ "$(docker inspect -f '{{.State.Health.Status}}' "$(container "$1")" 2>/dev/null)" == healthy ]]; }
restart_if_stopped() {
  local service
  for service in notification ticketing core; do
    if [[ "$(docker inspect -f '{{.State.Running}}' "$(container "$service")" 2>/dev/null)" != true ]]; then
      docker start "$(container "$service")" >/dev/null 2>&1 || true
    fi
  done
}
trap restart_if_stopped EXIT

# --- Accounts ------------------------------------------------------------------------------------------------------
new_passenger() {
  local email="resilience-$RUN-$1@example.test" password="resilience-$RUN-pass"
  json POST "$CORE/api/v1/accounts" none "{\"name\":\"Resilience $1\",\"email\":\"$email\",\"password\":\"$password\"}" >/dev/null
  json POST "$CORE/api/v1/auth/login" none "{\"email\":\"$email\",\"password\":\"$password\"}" | jq -r '.accessToken // empty'
}
staff_token() {
  [[ -f "$SEED" ]] || return 1
  local email password
  email="$(cut -d: -f1 "$SEED")"
  password="$(cut -d: -f3- "$SEED")"
  json POST "$CORE/api/v1/auth/login" none "$(jq -nc --arg e "$email" --arg p "$password" '{email:$e,password:$p}')" |
    jq -r '.accessToken // empty'
}

PASSENGER="$(new_passenger a)"
[[ -n "$PASSENGER" ]] || { echo "could not create a passenger through $CORE (is the stack up?)"; exit 2; }
SELECTED=("$@")

# --- R1 ------------------------------------------------------------------------------------------------------------
if wanted R1; then
  docker stop "$(container notification)" >/dev/null
  problems=()
  for path in / /timetables /tickets /lines/line-1/stops; do
    status="$(code "$BASE$path")"
    [[ "$status" == 200 ]] || problems+=("$path answered $status")
  done
  [[ "$(code "$BASE/api/network")" == 200 ]] || problems+=("/api/network did not answer 200")
  page="$(body "$BASE/timetables")"
  [[ "$page" != *"$UNAVAILABLE"* ]] || problems+=("/timetables says $UNAVAILABLE")
  [[ "$(code "$BASE/api/ticketing/api/v1/ticket-types")" == 200 ]] || problems+=("ticket types did not answer 200")
  [[ -n "$(new_passenger r1)" ]] || problems+=("sign-in failed")
  inbox="$(body "$BASE/account/notifications" -b "metro_session=$PASSENGER")"
  inbox_status="$(code "$BASE/account/notifications" -b "metro_session=$PASSENGER")"
  [[ "$inbox_status" == 200 && "$inbox" == *"$UNAVAILABLE"* ]] || problems+=("inbox answered $inbox_status without saying it is unavailable")
  docker start "$(container notification)" >/dev/null
  took="$(wait_until 'healthy notification' 180)" || problems+=("notification not healthy again after 180 s")
  if ((${#problems[@]} == 0)); then pass "R1 notification stopped: consultation, tickets and sign-in work; inbox says unavailable (back in ${took}s)"
  else fail R1 "${problems[*]}"; fi
fi

# --- R2 ------------------------------------------------------------------------------------------------------------
if wanted R2; then
  docker stop "$(container ticketing)" >/dev/null
  problems=()
  tickets_status="$(code "$BASE/tickets")"
  tickets="$(body "$BASE/tickets")"
  [[ "$tickets_status" == 200 && "$tickets" == *"$UNAVAILABLE"* ]] || problems+=("/tickets answered $tickets_status without saying it is unavailable")
  for path in / /timetables; do
    status="$(code "$BASE$path")"
    [[ "$status" == 200 ]] || problems+=("$path answered $status")
  done
  docker start "$(container ticketing)" >/dev/null
  took="$(wait_until 'healthy ticketing' 180)" || problems+=("ticketing not healthy again after 180 s")
  if ((${#problems[@]} == 0)); then pass "R2 ticketing stopped: tickets page says unavailable, consultation works (back in ${took}s)"
  else fail R2 "${problems[*]}"; fi
fi

# --- R3 and R4 -----------------------------------------------------------------------------------------------------
DISRUPTION=""
STAFF=""
count_notifications() { # passenger token, change id
  json GET "$BASE/api/notification/api/v1/notifications" "$1" | jq --arg c "$2" '[.notifications[]? | select(.changeId == $c)] | length'
}
if wanted R3 || wanted R4; then
  STAFF="$(staff_token || true)"
  FOLLOWER="$(new_passenger follower)"
  if [[ -z "$STAFF" ]]; then
    fail R3 "no staff account ($SEED)"
  else
    json PUT "$BASE/api/notification/api/v1/subscriptions/lines/line-1" "$FOLLOWER" "" >/dev/null
    docker stop "$(container notification)" >/dev/null
    start="$(TZ=Europe/Lisbon date +%Y-%m-%dT%H:%M)"
    end="$(TZ=Europe/Lisbon date -v+30M +%Y-%m-%dT%H:%M 2>/dev/null || TZ=Europe/Lisbon date -d '+30 min' +%Y-%m-%dT%H:%M)"
    created="$(json POST "$CORE/api/v1/disruptions" "$STAFF" "$(jq -nc --arg r "$(uuid)" --arg s "$start" --arg e "$end" --arg n "Resilience test $RUN (012 R3), closed at the end." \
      '{requestId:$r,type:"DELAY",scope:"LINE",lineId:"line-1",periodStart:$s,periodEnd:$e,delayMinutes:5,notice:$n}')")"
    DISRUPTION="$(echo "$created" | jq -r '.disruptionId // empty')"
    CREATED="$created"
    sleep 5 # core's outbox publishes within a second; the event waits in notification's queue
    docker start "$(container notification)" >/dev/null
    if [[ -z "$DISRUPTION" ]]; then
      fail R3 "core did not record the disruption: $(echo "$created" | head -c 200)"
    elif took="$(wait_until '[[ "$(count_notifications "$FOLLOWER" "$DISRUPTION")" == 1 ]]' 120)"; then
      pass "R3 disruption recorded while notification was stopped reached the follower ${took}s after it started again"
    else
      fail R3 "the follower has $(count_notifications "$FOLLOWER" "$DISRUPTION") notifications for $DISRUPTION after 120 s"
    fi
  fi
fi

if wanted R4; then
  if [[ -z "$DISRUPTION" || ! -f "$MQ_PASSWORD_FILE" ]]; then
    fail R4 "needs R3's disruption and $MQ_PASSWORD_FILE"
  else
    # The same disruption, announced twice more (new eventIds, as a producer retry or a redelivery would), published on
    # the broker's management API from inside the stack's network (Prometheus's busybox wget).
    data="$CREATED"
    mq_auth="$(printf 'metro:%s' "$(cat "$MQ_PASSWORD_FILE")" | base64)"
    queue_messages() { docker exec "$(container prometheus)" wget -qO- --header "Authorization: Basic $mq_auth" \
      "http://rabbitmq:15672/api/queues/%2F/$1" | jq '.messages // -1'; }
    dead_before="$(queue_messages notification.disruption-created.dlq)"
    routed=0
    for _ in 1 2; do
      event="$(jq -nc --arg id "$(uuid)" --arg at "$(date -u +%Y-%m-%dT%H:%M:%SZ)" --argjson d "$data" '{eventId:$id,eventType:"DisruptionCreated",version:1,occurredAt:$at,producer:"core",
        data:({disruptionId:$d.disruptionId,type:$d.type,scope:$d.scope,lineId:$d.lineId,periodStart:$d.periodStart,periodEnd:$d.periodEnd,delayMinutes:$d.delayMinutes,notice:$d.notice,createdAt:$d.createdAt} | with_entries(select(.value != null)))}')"
      message="$(jq -nc --arg p "$event" '{properties:{content_type:"application/json",delivery_mode:2},routing_key:"disruption.created.v1",payload:$p,payload_encoding:"string"}')"
      answer="$(docker exec "$(container prometheus)" wget -qO- --header "Authorization: Basic $mq_auth" --header 'Content-Type: application/json' \
        --post-data "$message" 'http://rabbitmq:15672/api/exchanges/%2F/metro.events/publish' 2>&1)"
      [[ "$(echo "$answer" | jq -r '.routed' 2>/dev/null)" == true ]] && routed=$((routed + 1))
    done
    sleep 10
    count="$(count_notifications "$FOLLOWER" "$DISRUPTION")"
    queued="$(queue_messages notification.disruption-created)"
    dead_after="$(queue_messages notification.disruption-created.dlq)"
    # Consumed and acknowledged (queue empty), not rejected (dead letters unchanged), and no second notification.
    if [[ "$routed" == 2 && "$count" == 1 && "$queued" == 0 && "$dead_after" == "$dead_before" ]]; then
      pass "R4 the same disruption delivered twice more: both consumed (not dead-lettered), still 1 notification"
    else fail R4 "routed=$routed, notifications=$count, left in queue=$queued, dead letters $dead_before -> $dead_after"; fi
  fi
fi
if [[ -n "$DISRUPTION" && -n "$STAFF" ]]; then
  json POST "$CORE/api/v1/disruptions/$DISRUPTION/closure" "$STAFF" '{}' >/dev/null
  note "closed the test disruption $DISRUPTION"
fi

# --- R5 ------------------------------------------------------------------------------------------------------------
TICKETING="$BASE/api/ticketing/api/v1"
if wanted R5; then
  buyer="$(new_passenger buyer)"
  price="$(body "$TICKETING/ticket-types" | jq '.[] | select(.code == "SINGLE") | .priceCents')"
  key="$(uuid)"
  purchase="$(jq -nc --arg k "$key" --argjson p "${price:-0}" '{purchaseRequestId:$k,ticketType:"SINGLE",priceCents:$p}')"
  first="$(json POST "$TICKETING/tickets" "$buyer" "$purchase" | jq -r '.id // empty')"
  again="$(json POST "$TICKETING/tickets" "$buyer" "$purchase" | jq -r '.id // empty')"
  dir="$(mktemp -d)"
  for i in 1 2 3 4 5; do json POST "$TICKETING/tickets" "$buyer" "$purchase" -o "$dir/$i" & done
  wait
  concurrent="$(cat "$dir"/* | jq -r '.id // "none"' | sort -u | tr '\n' ' ')"
  owned="$(json GET "$TICKETING/tickets" "$buyer" "" | jq 'length')"
  if [[ -n "$first" && "$again" == "$first" && "$concurrent" == "$first " && "$owned" == 1 ]]; then
    pass "R5 one purchase sent 7 times (1 + 1 + 5 at once): one ticket, the same id every time"
  else
    fail R5 "first=$first again=$again concurrent=[$concurrent] tickets owned=$owned"
  fi
fi

# --- R6 ------------------------------------------------------------------------------------------------------------
if wanted R6; then
  rider="$(new_passenger rider)"
  price="$(body "$TICKETING/ticket-types" | jq '.[] | select(.code == "SINGLE") | .priceCents')"
  ticket="$(json POST "$TICKETING/tickets" "$rider" "$(jq -nc --arg k "$(uuid)" --argjson p "${price:-0}" '{purchaseRequestId:$k,ticketType:"SINGLE",priceCents:$p}')" | jq -r '.id // empty')"
  stop="$(body "$BASE/api/network" | jq -r '.lines[0].stops[0].stopId')"
  trip="$(body "$BASE/api/departures?stopId=$stop" | jq -c '.departures[0] // empty')"
  if [[ -z "$ticket" || -z "$trip" ]]; then
    fail R6 "no ticket ($ticket) or no departure from $stop"
  else
    key="$(uuid)"
    request="$(jq -nc --arg k "$key" --arg t "$ticket" --arg s "$stop" --argjson d "$trip" \
      '{validationRequestId:$k,ticketId:$t,lineId:$d.lineId,directionId:$d.directionId,tripId:$d.tripId,stopId:$s}')"
    dir="$(mktemp -d)"
    for i in 1 2 3 4 5; do json POST "$TICKETING/validations" "$rider" "$request" -o "$dir/$i" & done
    wait
    decisions="$(cat "$dir"/* | jq -r '"\(.result)/\(.validationRequestId)"' | sort -u | tr '\n' ' ')"
    recorded="$(json GET "$TICKETING/history/validations" "$rider" "" | jq --arg k "$key" '[.records[]? | select(.validationRequestId == $k)] | length')"
    other="$(json POST "$TICKETING/validations" "$rider" "$(echo "$request" | jq -c --arg k "$(uuid)" '.validationRequestId = $k')" | jq -r '.result')"
    if [[ "$decisions" == *"/$key " && $(echo "$decisions" | wc -w) -eq 1 && "$recorded" == 1 ]]; then
      pass "R6 one validation sent 5 times at once: one decision (${decisions%%/*}), recorded once; a new request on the used single ticket: $other"
    else
      fail R6 "decisions=[$decisions] recorded=$recorded"
    fi
  fi
fi

# --- R7 ------------------------------------------------------------------------------------------------------------
if wanted R7; then
  before="$(docker inspect -f '{{.RestartCount}}' "$(container core)")"
  docker exec "$(container core)" kill 1 >/dev/null 2>&1 # SIGTERM to the JVM: the process ends, as in a crash
  start=$(date +%s)
  if wait_until '[[ "$(docker inspect -f "{{.RestartCount}}" "$(container core)")" -gt '"$before"' ]]' 120 >/dev/null &&
    wait_until '[[ "$(code "$CORE/health")" == 200 && "$(body "$BASE/api/network" | jq ".lines | length")" -gt 0 ]]' 900 >/dev/null; then
    took=$(($(date +%s) - start))
    if ((took <= 900)); then pass "R7 core's process ended; Docker restarted it and passengers could consult again after ${took}s (target 15 min)"
    else fail R7 "back after ${took}s"; fi
  else
    fail R7 "core not back within 15 minutes"
  fi
fi

echo
printf '%s\n' "${results[@]}"
echo "passed: $passed, failed: $failed"
((failed == 0))
