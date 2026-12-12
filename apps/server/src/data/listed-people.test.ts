// SPDX-License-Identifier: Apache-2.0

// Unit tests for whom People counts as hidden from a reader who doesn't see dates.

import { describe, expect, it } from "vitest";
import { countedHidden } from "./listed-people.ts";

const today = "2026-12-11";

describe("counting a person People hides", () => {
  it("counts someone live yet to start, for a reader who doesn't see dates", () => {
    expect(countedHidden(false, { startDate: "2027-01-04" }, today)).toBe(true);
  });

  it("counts no one for a reader who sees dates", () => {
    expect(countedHidden(true, { startDate: "2027-01-04" }, today)).toBe(false);
  });

  it("counts neither someone current, someone who has left, nor someone only drafted", () => {
    expect([
      countedHidden(false, { startDate: today }, today),
      countedHidden(
        false,
        { startDate: "2020-01-01", endDate: "2021-01-01" },
        today,
      ),
      countedHidden(false, undefined, today),
    ]).toEqual([false, false, false]);
  });
});
