// SPDX-License-Identifier: Apache-2.0

// Unit tests for how an allocation is shown to a reader, by whether they see start and end dates and
// whom it names.

import { describe, expect, it } from "vitest";
import { allocationShown } from "./allocation-sight.ts";

const today = "2026-06-15";
const filledFrom = { hireId: "hire-1", months: { "2026-06": 50 } };
const current = { startDate: "2024-01-01", endDate: null };
const starting = { startDate: "2026-09-01", endDate: null };
const left = { startDate: "2024-01-01", endDate: "2026-05-31" };
const undated = { startDate: null, endDate: "2026-05-31" };

describe("how an allocation is shown", () => {
  it.each([
    [
      "a reader who sees start and end dates",
      starting,
      filledFrom,
      true,
      { as: "itself" },
    ],
    [
      "a planned hire's allocation",
      undefined,
      undefined,
      false,
      { as: "itself" },
    ],
    ["someone current today", current, undefined, false, { as: "itself" }],
    [
      "someone yet to start whose fill moved it",
      starting,
      filledFrom,
      false,
      { as: "hire", filledFrom },
    ],
    [
      "someone yet to start not from a fill",
      starting,
      undefined,
      false,
      { as: "nothing" },
    ],
    [
      "someone who has left, though from a fill",
      left,
      filledFrom,
      false,
      { as: "nothing" },
    ],
    [
      "someone with no start date who has left",
      undated,
      filledFrom,
      false,
      { as: "nothing" },
    ],
  ] as const)(
    "shows %s as it says",
    (_, person, from, seesEmployment, shown) => {
      expect(allocationShown(person, from, { today, seesEmployment })).toEqual(
        shown,
      );
    },
  );
});
