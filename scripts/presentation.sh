#!/usr/bin/env bash
# SPDX-License-Identifier: Apache-2.0

# Builds the new-user presentation's slides to one HTML file, which opens in any browser.
# Usage: presentation.sh [file to build, or else .tmp/presentation/starting-with-fathom.html]

set -euo pipefail
cd "$(dirname "$0")/.."

# Marp would otherwise wait for slides typed into a terminal.
pnpm exec marp --config-file scripts/presentation.config.mjs \
  --output "${1:-.tmp/presentation/starting-with-fathom.html}" \
  docs/presentation/starting-with-fathom.md </dev/null
