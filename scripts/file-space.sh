#!/usr/bin/env bash
# SPDX-License-Identifier: Apache-2.0

# Prints what uses the room for files in the development database, in amounts only.
# Usage: pnpm files:space

set -euo pipefail
cd "$(dirname "$0")/.."
# shellcheck source=scripts/lib.sh
source scripts/lib.sh

run_dev_server_command apps/server/src/file-space.ts "$@"
