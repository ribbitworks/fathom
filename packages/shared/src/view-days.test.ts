// SPDX-License-Identifier: Apache-2.0

// Tests for the day a page shows a reader, and the day or month a saved view keeps as a reader is
// sent it.

import { describe, expect, it } from "vitest";
import { permissionSchema, startingRoles, withImplied } from "./access.ts";
import { defaultClasses } from "./data-classes.ts";
import {
  dayShown,
  type DaysSeen,
  daysSeenBy,
  keptDaySent,
  keptTimeOf,
} from "./view-days.ts";

const today = "2026-06-15";
const earlier = "2026-03-31";
const later = "2027-01-01";
const everyDay: DaysSeen = { otherDates: true, futureDates: true };
const pastDays: DaysSeen = { otherDates: true, futureDates: false };
const todayAlone: DaysSeen = { otherDates: false, futureDates: false };

describe("the day a page shows", () => {
  it.each([
    ["no day asked", undefined, everyDay, undefined],
    ["today", today, everyDay, undefined],
    ["an earlier day", earlier, everyDay, earlier],
    ["a later day", later, everyDay, later],
    [
      "an earlier day, to a role seeing no later one",
      earlier,
      pastDays,
      earlier,
    ],
    ["a later day, to a role seeing no later one", later, pastDays, undefined],
    [
      "an earlier day, to a role seeing today alone",
      earlier,
      todayAlone,
      undefined,
    ],
  ])("shows %s as asked or as today", (_case, asked, sees, shown) => {
    expect(dayShown(asked, today, sees)).toBe(shown);
  });

  it("sees other and later days by the classes the role sees", () => {
    const seen = (permissions = permissionSchema.options) =>
      daysSeenBy({ permissions, dataClasses: defaultClasses });
    expect([
      seen(),
      seen(withImplied(startingRoles["team-member"].permissions)),
    ]).toEqual([everyDay, todayAlone]);
  });
});

describe("the day a saved view keeps, as sent", () => {
  it.each([
    ["people", "day"],
    ["org-chart", "day"],
    ["capacity", "month"],
    ["feature-assignments", "month"],
    ["features", undefined],
    ["private-00000000-0000-4000-8000-0000000000d1", undefined],
  ] as const)("keeps on %s a %s", (table, time) => {
    expect(keptTimeOf(table)).toBe(time);
  });

  it.each([
    ["a later day to a role seeing it", "people", later, everyDay, later],
    [
      "a later day to a role seeing no later one",
      "org-chart",
      later,
      pastDays,
      undefined,
    ],
    [
      "an earlier day to a role seeing today alone",
      "people",
      earlier,
      todayAlone,
      undefined,
    ],
    [
      "the day that is today to a role seeing today alone",
      "people",
      today,
      todayAlone,
      today,
    ],
    [
      "a month to a role seeing today alone",
      "capacity",
      "2027-03-01",
      todayAlone,
      "2027-03-01",
    ],
    [
      "a day other than a month's first on a table keeping months",
      "feature-assignments",
      "2027-03-15",
      everyDay,
      undefined,
    ],
    ["a day on a table keeping none", "features", later, everyDay, undefined],
    ["no day", "people", undefined, everyDay, undefined],
  ] as const)(
    "sends %s as the day kept, or none",
    (_case, table, day, sees, sent) => {
      expect(keptDaySent(table, day, today, sees)).toBe(sent);
    },
  );
});
