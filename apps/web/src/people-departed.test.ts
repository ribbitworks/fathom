// SPDX-License-Identifier: Apache-2.0

// Tests of who People counts as having left, by the end dates the Draft menu's choice shows, and of
// the rows shown as they are live.

import type { Person } from "@fathom/shared";
import { describe, expect, it } from "vitest";
import { departedIds, departedOn, liveAmong } from "./people-departed.ts";
import { person } from "./test-people-grid.tsx";

const day = "2026-06-01";

// Someone whose draft changes their end date, from the live one given.
const drafted = (
  id: string,
  endDate: string | null,
  liveEnd: string | null,
): Person =>
  person(id, {
    endDate,
    draft: {
      action: "changed",
      changed: ["endDate"],
      live: { endDate: liveEnd, values: {}, links: {} },
      state: "waiting",
      madeBy: null,
      madeAt: null,
    },
  });

const people = [
  person("stays"),
  person("gone", { endDate: "2026-01-31" }),
  drafted("leaving", "2026-01-31", null),
  drafted("staying", null, "2026-01-31"),
];

describe("departedIds", () => {
  it.each([
    ["Drafts & Live", "both", ["gone", "leaving"]],
    ["Drafts applied", "drafts", ["gone", "leaving"]],
    ["Live only", "live", ["gone", "staying"]],
  ] as const)("goes by the end dates %s shows", (_, show, ids) => {
    expect([...departedIds(people, show, day)]).toEqual(ids);
  });
});

describe("departedOn", () => {
  const todays = [
    person("gone", { endDate: "2026-05-31" }),
    person("ending", { endDate: "2026-06-01" }),
    person("starting", { startDate: "2026-07-01" }),
  ];

  it.each([
    ["left by the day", "GONE", day, "gone"],
    ["ending on the day itself", "ending", day, undefined],
    ["not yet started", "starting", day, undefined],
    ["left only after a later day", "ending", "2026-06-02", "ending"],
    ["nobody with the ID", "unknown", day, undefined],
    ["no day given", "gone", undefined, undefined],
  ] as const)("finds someone %s, or nobody", (_, id, on, found) => {
    expect(departedOn(todays, id, on)?.id).toBe(found);
  });
});

describe("liveAmong", () => {
  const everyone = [drafted("a", "2026-01-01", null), person("b")];

  it("undoes the drafts of everyone's own records", () => {
    expect(
      liveAmong(everyone, [...everyone]).map(({ endDate }) => endDate),
    ).toEqual([null, null]);
  });

  it("undoes the drafts of the records given in place of everyone's", () => {
    const given = drafted("a", "2026-01-01", "2025-12-31");
    expect(liveAmong(everyone, [given])).toEqual([
      expect.objectContaining({ id: "a", endDate: "2025-12-31" }),
    ]);
  });
});
