// SPDX-License-Identifier: Apache-2.0

// Tests for the Capacity page's tabs: which a role sees, from its permissions and the data it sees,
// the tab shown for the one asked for, an old address's tab, and the table each grid tab keeps.

import { defaultClasses, type Permission } from "@fathom/shared";
import { describe, expect, it } from "vitest";
import {
  capacityModeOfTable,
  capacityModeSchema,
  capacityModes,
  capacityTables,
  shownCapacityMode,
} from "./capacity.ts";

const access = (permissions: readonly Permission[]) => ({
  permissions,
  dataClasses: defaultClasses,
});

const seesAllocations: Permission[] = [
  "allocations:view",
  "feature-teams:view",
  "people:view",
  "personal:view",
];

describe("the tabs a role sees", () => {
  it("gives both tabs, People first, to a role that sees allocations", () => {
    expect(capacityModes(access(seesAllocations))).toEqual([
      "people",
      "features",
    ]);
  });

  it("gives both tabs without Personal details", () => {
    expect(
      capacityModes(
        access(seesAllocations.filter((one) => one !== "personal:view")),
      ),
    ).toEqual(["people", "features"]);
  });

  it.each([
    ["allocations", "allocations:view"],
    ["feature teams", "feature-teams:view"],
    ["people", "people:view"],
  ] as const)("gives no tab without %s", (_, missing) => {
    expect(
      capacityModes(access(seesAllocations.filter((one) => one !== missing))),
    ).toEqual([]);
  });
});

describe("the tab shown", () => {
  it("is the one asked for, where the role sees it", () => {
    expect(shownCapacityMode("features", access(seesAllocations))).toBe(
      "features",
    );
  });

  it("is the first the role sees, when none is asked for", () => {
    expect(shownCapacityMode(undefined, access(seesAllocations))).toBe(
      "people",
    );
  });

  it("is the first of all for a role that sees no tab", () => {
    expect(shownCapacityMode("features", access([]))).toBe("people");
  });
});

describe("an address's tab", () => {
  it.each([
    ["allocations", "people"],
    ["feature-teams", "features"],
    ["people", "people"],
  ])("opens %s, from before the tabs were renamed, as %s", (asked, shown) => {
    expect(capacityModeSchema.parse(asked)).toBe(shown);
  });

  it("refuses a tab Capacity doesn't have", () => {
    expect(capacityModeSchema.safeParse("work").success).toBe(false);
  });
});

describe("each grid tab's table", () => {
  it("names the tab of each table it keeps views for", () => {
    expect([
      capacityModeOfTable(capacityTables.people),
      capacityModeOfTable(capacityTables.features),
    ]).toEqual(["people", "features"]);
  });

  it("names no tab for a table on another page", () => {
    expect(capacityModeOfTable("people")).toBeUndefined();
  });
});
