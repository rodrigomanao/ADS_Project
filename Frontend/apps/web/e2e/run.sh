#!/bin/sh
# Runs the Playwright journeys against the local stack (`make up`). The staff account comes from the local seed
# file that `make up` creates (.local/staff-seed: email:name:password); it is read here and never printed.
set -eu
SEED="$(dirname "$0")/../../../../.local/staff-seed"
if [ -z "${E2E_STAFF_EMAIL:-}" ] && [ -f "$SEED" ]; then
  E2E_STAFF_EMAIL="$(cut -d: -f1 "$SEED")"
  E2E_STAFF_PASSWORD="$(cut -d: -f3- "$SEED")"
  export E2E_STAFF_EMAIL E2E_STAFF_PASSWORD
fi
exec npx playwright test "$@"
