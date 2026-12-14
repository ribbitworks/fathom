// SPDX-License-Identifier: Apache-2.0

// Unit tests for the month a planned hire is expected, as each reader is shown it.

import { describe, expect, it } from "vitest";
import { expectedShown } from "./hire-fields.ts";

describe("the month a planned hire is expected, as a reader is shown it", () => {
  const today = "2026-06-15";

  it.each([
    [
      "its person's start month, to a reader who sees start dates",
      { fillerStart: "2026-08-03", targetDate: null },
      true,
      { expected: "2026-08" },
    ],
    [
      "its target month, to a reader who doesn't",
      { fillerStart: "2026-08-03", targetDate: "2026-09-01" },
      false,
      { expected: "2026-09" },
    ],
    [
      "this month, with no date, to a reader who doesn't see the start of one filled without a target date",
      { fillerStart: "2026-08-03", targetDate: null },
      false,
      { expected: "2026-06", undated: true },
    ],
    [
      "its target month, unfilled, to any reader",
      { fillerStart: null, targetDate: "2026-09-01" },
      true,
      { expected: "2026-09" },
    ],
  ])("is %s", (_, hire, seesStart, shown) => {
    expect(expectedShown(hire, today, seesStart)).toEqual(shown);
  });
});
