#!/usr/bin/env bash
# Chooses the commit to promote to production (decision D-08, .github/workflows/promote.yml).
#
# Only a commit that is on main AND was deployed successfully to development may be promoted. The
# development job of deploy.yml marks such a commit with the commit status `deploy/development` =
# success, so this script asks the GitHub API for that status.
#
#   INPUT_SHA   optional: the full 40-character SHA to promote; empty = the newest commit on main
#               (first-parent history, last 30) that passed development
#   GH_TOKEN    the job's GITHUB_TOKEN (needs `statuses: read`)
#   REPO        owner/name of the repository
#
# Writes `sha=<sha>` to $GITHUB_OUTPUT. Must run in a checkout of main with full history.
set -euo pipefail

: "${GH_TOKEN:?set GH_TOKEN}"
: "${REPO:?set REPO}"
CONTEXT="deploy/development"

# Prints "yes" when the commit's latest `deploy/development` status is success.
passed_development() {
  curl -fsS \
    -H "Authorization: Bearer ${GH_TOKEN}" \
    -H "Accept: application/vnd.github+json" \
    "https://api.github.com/repos/${REPO}/commits/$1/status" |
    python3 -c '
import json, sys
statuses = json.load(sys.stdin).get("statuses", [])
match = [s for s in statuses if s.get("context") == sys.argv[1]]
print("yes" if match and match[0].get("state") == "success" else "no")
' "$CONTEXT"
}

SHA="${INPUT_SHA:-}"
if [[ -n "$SHA" ]]; then
  if [[ ! "$SHA" =~ ^[0-9a-f]{40}$ ]]; then
    echo "::error::The SHA must be the full 40-character commit id (lowercase hex)."
    exit 1
  fi
  if ! git merge-base --is-ancestor "$SHA" HEAD 2>/dev/null; then
    echo "::error::Commit ${SHA} is not on main."
    exit 1
  fi
  if [[ "$(passed_development "$SHA")" != yes ]]; then
    echo "::error::Commit ${SHA} has not passed the development deployment (${CONTEXT} is not success)."
    exit 1
  fi
else
  for candidate in $(git rev-list --first-parent -n 30 HEAD); do
    if [[ "$(passed_development "$candidate")" == yes ]]; then
      SHA="$candidate"
      break
    fi
  done
  if [[ -z "$SHA" ]]; then
    echo "::error::No commit among the last 30 on main has passed the development deployment."
    exit 1
  fi
fi

echo "Promoting ${SHA} (passed development)"
echo "sha=${SHA}" >>"$GITHUB_OUTPUT"
