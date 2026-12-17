// SPDX-License-Identifier: Apache-2.0

// The Views menu's choices on Capacity's People that keep the rows over or under a whole month, or
// warned of.

import type { LoadMark } from "@fathom/shared";
import { type AllocationRow, warned } from "./allocation-rows.ts";
import { namedChoice } from "./view-choices.ts";

export const overChoice = namedChoice("over");
export const underChoice = namedChoice("under");
export const warningsChoice = namedChoice("warnings");

// Over and Under, each keeping the rows whose cells show it from the current month on, and
// Warnings, keeping those with work allocated outside employment.
export const loadChoices = (
  marks: ReadonlyMap<AllocationRow, ReadonlySet<LoadMark>>,
) => [
  ...(
    [
      [overChoice, "Over", "over"],
      [underChoice, "Under", "under"],
    ] as const
  ).map(([choice, label, mark]) => ({
    choice,
    label,
    matches: (row: AllocationRow) => marks.get(row)?.has(mark) === true,
  })),
  { choice: warningsChoice, label: "Warnings", matches: warned },
];
