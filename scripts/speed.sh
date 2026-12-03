#!/usr/bin/env bash
# SPDX-License-Identifier: Apache-2.0

# Builds and serves a change and its base, each with its own database, and times both with speed.mjs.
# Runs only on GitHub, for the Speed workflow, since it makes development secrets and databases.
# Usage: scripts/speed.sh <base commit>

set -euo pipefail
cd "$(dirname "$0")/.."
# shellcheck source=scripts/lib.sh
source scripts/lib.sh
# Each copy reads its own ports and commit.
unset FATHOM_DEV_PORT FATHOM_DEV_API_PORT FATHOM_DEV_DB_PORT FATHOM_STACK_PORT
unset FATHOM_VERSION FATHOM_COMMIT FATHOM_COMMIT_DATE

base=".tmp/speed-base"
head_url="https://localhost:8443"
base_url="https://localhost:8453"
password=".dev/secrets/dev_account_password"

# The base is served by this change's dev.sh, so both are served alike.
prepare_base() {
  git worktree add --detach "$base" "$1"
  cp scripts/dev.sh "$base/scripts/dev.sh"
  (cd "$base" && pnpm install --frozen-lockfile --prefer-offline)
}

# Each copy's seed data comes from its own code, so it fits its own schema.
serve() {
  cd "$1"
  FATHOM_DEV_SHOW_PASSWORD=false bash scripts/dev-db.sh seed
  FATHOM_DEV_OPEN=false exec bash scripts/dev.sh --built
}

# Long enough to build, seed and start, however busy the runner.
wait_for() {
  local url="$1" process="$2" deadline=$((SECONDS + 300))
  until curl --silent --insecure --fail --output /dev/null --max-time 5 "$url/api/auth/get-session"; do
    if [ "$SECONDS" -ge "$deadline" ] || ! kill -0 "$process" 2>/dev/null; then return 1; fi
    sleep 1
  done
}

main() {
  [ -n "${GITHUB_ACTIONS:-}" ] || fail "This runs only on GitHub; see Development Setup"
  [ -n "${1:-}" ] || fail "Usage: scripts/speed.sh <base commit>"
  mkdir -p .tmp
  prepare_base "$1"
  bash scripts/dev-setup.sh 1
  bash "$base/scripts/dev-setup.sh" 2
  (serve .) >.tmp/speed-head.log 2>&1 &
  local head_process=$!
  (serve "$base") >.tmp/speed-base.log 2>&1 &
  local base_process=$!
  # Stopping the servers isn't needed on a runner that's thrown away.
  if ! wait_for "$head_url" "$head_process" || ! wait_for "$base_url" "$base_process"; then
    cat .tmp/speed-head.log .tmp/speed-base.log >&2
    fail "Fathom couldn't be served"
  fi
  node scripts/speed.mjs "$base_url" "$base/$password" "$head_url" "$password"
}

main "$@"
