// SPDX-License-Identifier: Apache-2.0

// Unit tests for what Capacity calls the project or release an activity belongs to, in each Draft
// view.

import type { Show } from "@fathom/shared";
import { expect, it } from "vitest";
import { namedIn } from "./allocation-rows.ts";

const ownerIn = (show: Show, owners?: { live: string; applied: string }) =>
  namedIn(
    {
      allocations: [],
      features: [],
      activities: [
        {
          id: "activity",
          name: "Fictional Activity",
          meaning: null,
          colour: null,
          owner: "Fictional Renamed",
          ...(owners === undefined ? {} : { owners }),
        },
      ],
    },
    show,
  ).activities[0]?.owner;

const rejected = { live: "Fictional Live", applied: "Fictional Live" };
const waiting = { live: "Fictional Live", applied: "Fictional Renamed" };

it.each([
  ["both", waiting, "Fictional Renamed"],
  ["live", waiting, "Fictional Live"],
  ["drafts", waiting, "Fictional Renamed"],
  ["drafts", rejected, "Fictional Live"],
  ["live", undefined, "Fictional Renamed"],
] as const)("names an activity's owner in %s", (show, owners, owner) => {
  expect(ownerIn(show, owners)).toBe(owner);
});
