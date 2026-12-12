// SPDX-License-Identifier: Apache-2.0

// Tests for which of a user's unpublished changes go with those chosen: the changes they use when
// publishing, the changes that use them when discarding, each the whole way along, and the changes
// of a fill, or saved together, always together.

import { withNeeded, withUsers } from "@fathom/shared";
import { describe, expect, it } from "vitest";
import { type ColumnsState, emptyColumns } from "./column-state.ts";
import type { Draft, Recorded } from "./draft-records.ts";
import { emptyLists, type ListsState } from "./list-state.ts";
import { emptyRecords, type RecordsState } from "./record-state.ts";
import { fillKeys, type OwnDrafts, usesAmong } from "./unpublished-uses.ts";

describe("which of a user's changes use which", () => {
  // Only fills are read for the kinds below, with no draft of the person or hire.
  const own: OwnDrafts = {
    lists: {} as ListsState,
    columns: {} as ColumnsState,
    records: {} as RecordsState,
    people: new Map(),
    hires: new Map(),
    together: [
      ...fillKeys([
        {
          hireId: "h",
          personId: "p",
          people: ["p"],
          personFields: [],
          plannedHires: ["h", "report"],
        },
      ]),
      ["list saved", "person p"],
    ],
  };

  it("has the changes of a fill, or saved together, use one another, among the user's own", () => {
    const found = usesAmong(own, [
      { recordType: "person", recordId: "p" },
      { recordType: "planned-hire", recordId: "h" },
      { recordType: "list", recordId: "saved" },
      { recordType: "feature-team", recordId: "t" },
      { recordType: "a kind Fathom no longer has", recordId: "x" },
    ]);
    expect(Object.fromEntries(found)).toEqual({
      "person p": ["planned-hire h", "list saved"],
      "planned-hire h": ["person p"],
      "list saved": ["person p"],
      "feature-team t": [],
      "a kind Fathom no longer has x": [],
    });
  });

  it("links a large group through its first change, not every pair", () => {
    const keys = ["person a", "person b", "person c", "person d"];
    const found = usesAmong(
      { ...own, together: [["person gone", ...keys]] },
      keys.map((key) => ({
        recordType: "person",
        recordId: key.slice("person ".length),
      })),
    );
    expect(Object.fromEntries(found)).toEqual({
      "person a": ["person b", "person c", "person d"],
      "person b": ["person a"],
      "person c": ["person a"],
      "person d": ["person a"],
    });
    expect([...withNeeded(found, ["person d"])].sort()).toEqual(keys);
    expect([...withUsers(found, ["person d"])].sort()).toEqual(keys);
  });

  it("links a person's change to a choice the user added, with the lists read and no columns", () => {
    // Given the user's choice drafted to be added, and a person given it in a live column, the
    // columns unread since the user changed none
    const draft = (
      action: Draft["action"],
      fields: Recorded,
      sequence: number,
    ): Draft => ({
      action,
      fields,
      state: "waiting",
      reason: null,
      sequence,
      unpublished: true,
    });
    const lists = {
      ...emptyLists(),
      choiceDrafts: new Map([
        ["north", draft("created", { listId: "sites" }, 1)],
      ]),
    };
    const found = usesAmong(
      {
        lists,
        columns: emptyColumns(lists),
        records: emptyRecords(),
        people: new Map([
          ["avery", draft("changed", { "value:site": ["north"] }, 2)],
        ]),
        hires: new Map(),
        together: [],
      },
      [
        { recordType: "person", recordId: "avery" },
        { recordType: "list-item", recordId: "north" },
      ],
    );

    // Then the person's change uses the choice
    expect(found.get("person avery")).toEqual(["list-item north"]);
  });
});
