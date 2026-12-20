#!/usr/bin/env bash
# SPDX-License-Identifier: Apache-2.0

# Runs the UI tests in a real browser against this copy's development server, on fresh fictional
# data, in a check's turn on this computer, since the browser, the server and the database they load
# slow any check running beside them. Usage: test-ui.sh [Playwright's arguments, such as a test file]

set -euo pipefail
cd "$(dirname "$0")/.."
# shellcheck source=scripts/lib.sh
source scripts/lib.sh

main() {
  local url="https://localhost:$FATHOM_DEV_PORT" password_file ca_file
  ca_file="$(mkcert -CAROOT)/rootCA.pem"
  curl --silent --max-time 10 --cacert "$ca_file" --output /dev/null "$url/" ||
    fail "Fathom isn't answering at $url; start it with 'pnpm dev', then try again"
  if ! in_turn; then
    exec node scripts/check-turn.mjs bash scripts/test-ui.sh "$@"
  fi
  password_file="$PWD/$(dev_account_password_file)"
  FATHOM_DEV_SHOW_PASSWORD=false bash scripts/dev-db.sh reseed
  # Each run signs its accounts in afresh; their sessions are kept where only this account can read.
  rm -rf .tmp/ui-accounts
  (umask 077 && mkdir -p .tmp/ui-accounts)
  pnpm --filter @fathom/web exec playwright install chromium webkit
  # Node.js, which signs the accounts in, trusts the development certificate as the browser does.
  FATHOM_UI_URL="$url" FATHOM_UI_PASSWORD_FILE="$password_file" NODE_EXTRA_CA_CERTS="$ca_file" \
    pnpm --filter @fathom/web exec playwright test "$@"
}

main "$@"
