// SPDX-License-Identifier: Apache-2.0

// The classes tinting a row or card with a draft, as draftTint and partsTint decide, so tables, lists'
// panels, the Board and the org chart draw one tint.

import type { DraftTint } from "./draft-marks.ts";
import { recordTableClasses } from "./page-styles.ts";

export const draftTintClass = (tint: DraftTint | undefined): string =>
  tint === undefined
    ? ""
    : [
        recordTableClasses.draftRow,
        tint === "rejected" ? recordTableClasses.rejectedRow : "",
      ].join(" ");
