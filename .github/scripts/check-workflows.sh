#!/usr/bin/env bash
# Static guard for the PL8 rules. Fails the build if a workflow:
#  1. uses a privileged trigger that is the root of "pwn requests"
#     (pull_request_target is always forbidden; workflow_run is allowed ONLY in
#     deploy-dev.yml, and only if it is limited to branch main, a successful
#     conclusion and a push event, so it can never run for PRs or forks);
#  2. has no top-level `permissions:` block (token would default to the repo setting);
#  3. uses a third-party action not pinned to a full 40-character commit SHA;
#  4. puts attacker-controllable PR/issue text directly into the workflow (script injection).
# Comment lines are ignored so rules can be explained in the workflows themselves.
set -uo pipefail

status=0
fail() { echo "::error file=$1::$2"; status=1; }

shopt -s nullglob
files=(.github/workflows/*.yml .github/workflows/*.yaml)
[ ${#files[@]} -gt 0 ] || { echo "No workflows found."; exit 0; }

for f in "${files[@]}"; do
  body="$(sed -E 's/^[[:space:]]*#.*$//; s/[[:space:]]#.*$//' "$f")"

  if grep -Eq 'pull_request_target' <<<"$body"; then
    fail "$f" "Privileged trigger pull_request_target is forbidden; use pull_request."
  fi

  if grep -Eq 'workflow_run' <<<"$body"; then
    if [ "$(basename "$f")" != "deploy-dev.yml" ]; then
      fail "$f" "workflow_run is only allowed in deploy-dev.yml."
    else
      grep -Eq 'conclusion == .success.' <<<"$body" \
        || fail "$f" "workflow_run must require conclusion == 'success'."
      grep -Eq 'workflow_run\.event == .push.' <<<"$body" \
        || fail "$f" "workflow_run must require event == 'push' (never pull_request)."
      grep -Eq 'branches: \[main\]' <<<"$body" \
        || fail "$f" "workflow_run must be limited to branches: [main]."
    fi
  fi

  if ! grep -Eq '^permissions:' <<<"$body"; then
    fail "$f" "Missing top-level 'permissions:' block (least privilege)."
  fi

  while IFS= read -r line; do
    ref="${line##*@}"
    if ! grep -Eq '^[0-9a-f]{40}$' <<<"${ref%% *}"; then
      fail "$f" "Action not pinned to a commit SHA: ${line}"
    fi
  done < <(grep -E '^\s*-?\s*uses:\s*[^./ ]' <<<"$body" | sed -E 's/^\s*-?\s*uses:\s*//')

  if grep -Eq '\$\{\{\s*github\.(event\.(pull_request\.(title|body|head\.(ref|label))|issue\.(title|body)|comment\.body|review\.body|head_commit\.message)|head_ref)' <<<"$body"; then
    fail "$f" "Untrusted PR/issue text used in an expression. Pass it through env: and quote it."
  fi
done

[ $status -eq 0 ] && echo "All ${#files[@]} workflow file(s) follow the security rules."
exit $status
