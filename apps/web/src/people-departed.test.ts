// SPDX-License-Identifier: Apache-2.0

// Tests of who People counts as having left, by the end dates the Draft menu's choice shows.

import type { Person } from "@fathom/shared";
import { describe, expect, it } from "vitest";
import { departedIds } from "./people-departed.ts";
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
