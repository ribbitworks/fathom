// SPDX-License-Identifier: Apache-2.0

// Unit tests for hiddenFrom, whom a table hides from a reader who doesn't see start and end dates.

import { describe, expect, it } from "vitest";
import { hiddenFrom } from "./listed-people.ts";

const today = "2026-06-15";
const current = { startDate: "2025-01-06", endDate: null };
const left = { startDate: "2025-01-06", endDate: "2026-06-14" };
const notStarted = { startDate: "2026-06-16", endDate: null };

describe("whom a table hides from a reader", () => {
  it.each([
    ["someone current", current, false],
    ["someone who has left", left, true],
    ["someone not yet started", notStarted, true],
    ["someone leaving today", { ...current, endDate: today }, false],
    ["someone with no dates", {}, false],
  ])(
    "on People, hides %s from a reader who doesn't see dates",
    (_, person, hidden) => {
      expect(hiddenFrom(false, person, "people", today)).toBe(hidden);
    },
  );

  it.each([
    ["someone current", current, false],
    ["someone who has left", left, false],
    ["someone not yet started", notStarted, true],
  ])(
    "on another table, hides %s only before they start",
    (_, person, hidden) => {
      expect(hiddenFrom(false, person, "projects", today)).toBe(hidden);
    },
  );

  it.each([left, notStarted])(
    "hides nobody from a reader who sees dates",
    (person) => {
      expect(hiddenFrom(true, person, "people", today)).toBe(false);
      expect(hiddenFrom(true, person, "projects", today)).toBe(false);
    },
  );
});
