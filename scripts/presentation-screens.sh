#!/usr/bin/env bash
# SPDX-License-Identifier: Apache-2.0

# Takes the new-user presentation's screenshots from this copy's development server, on fresh
# fictional data, into docs/presentation/screens/. Usage: presentation-screens.sh

set -euo pipefail
cd "$(dirname "$0")/.."

exec bash scripts/test-ui.sh --config=playwright.presentation.config.ts
