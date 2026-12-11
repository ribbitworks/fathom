// SPDX-License-Identifier: Apache-2.0

// Tests for what a lookup column may show, and the class of a built-in column it shows.

import { describe, expect, it } from "vitest";
import { columnTables } from "./column-tables.ts";
import { builtInColumnsOf } from "./column-headings.ts";
import { type BuiltInTiers, defaultClasses } from "./data-classes.ts";
import { linkedTableSchema } from "./people.ts";
import {
  addedColumnsOfLinked,
  builtInShownTier,
  isAddedColumnId,
  lookupShowable,
  lookupShownTier,
} from "./lookups.ts";

const tiers: BuiltInTiers = {
  positionTier: "personal",
  stateTier: "confidential",
  dataClasses: { ...defaultClasses, managerHistory: "confidential" },
};

describe("lookupShowable", () => {
  it("offers every table's own built-in columns but People's", () => {
    for (const table of columnTables.filter((name) => name !== "people")) {
      // The table is always one of the fixed tables.
      // eslint-disable-next-line security/detect-object-injection
      expect(lookupShowable[table]).toBe(builtInColumnsOf[table]);
    }
  });

  it("offers a feature's projects and proposals straight after its customers, as the table shows them", () => {
    const keys = [...lookupShowable.features.keys()];
    const after = keys.indexOf("customerIds");
    expect(keys.slice(after, after + 3)).toEqual([
      "customerIds",
      "projectIds",
      "proposalIds",
    ]);
  });

  it("leaves out People's columns seen only with a permission or other columns", () => {
    for (const table of ["people", "planned_hires"] as const) {
      // eslint-disable-next-line security/detect-object-injection -- one of the two just above
      const shown = lookupShowable[table];
      expect(shown.get("preferredName")).toBe("Name");
      expect(shown.has("startDate")).toBe(true);
      expect(shown.has("featureTeams")).toBe(false);
      expect(shown.has("nextChange")).toBe(false);
    }
  });

  it("offers a feature team's name and lead", () => {
    expect([...lookupShowable.feature_teams]).toEqual([
      ["name", "Name"],
      ["leadId", "Feature lead"],
    ]);
  });

  it("names a table holding added columns for every linked table but Feature teams", () => {
    for (const table of linkedTableSchema.options) {
      // eslint-disable-next-line security/detect-object-injection -- one of the fixed linked tables
      expect(addedColumnsOfLinked[table] === null).toBe(
        table === "feature_teams",
      );
    }
  });
});

describe("builtInShownTier", () => {
  it.each([
    ["people", "positionId", "personal"],
    ["planned_hires", "stateId", "confidential"],
    ["people", "startDate", "personal"],
    ["people", "managerFrom", "confidential"],
    ["people", "preferredName", "general"],
    ["features", "estimateHours", "general"],
    ["feature_teams", "leadId", "general"],
  ] as const)("is %s's %s as %s", (table, key, tier) => {
    expect(builtInShownTier(table, key, tiers)).toBe(tier);
  });
});

describe("lookupShownTier", () => {
  const added = "00000000-0000-4000-8000-000000000001";
  const addedTier = (id: string) => (id === added ? "confidential" : undefined);

  it("is an added column's class as given, and a built-in column's own", () => {
    expect(lookupShownTier("people", added, tiers, addedTier)).toBe(
      "confidential",
    );
    expect(lookupShownTier("people", "positionId", tiers, addedTier)).toBe(
      "personal",
    );
  });
});

describe("isAddedColumnId", () => {
  it("tells an added column's identifier from a built-in column's key", () => {
    expect(isAddedColumnId("00000000-0000-4000-8000-000000000001")).toBe(true);
    expect(isAddedColumnId("preferredName")).toBe(false);
  });
});
