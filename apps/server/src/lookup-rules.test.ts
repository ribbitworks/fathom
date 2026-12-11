// SPDX-License-Identifier: Apache-2.0

// Tests for what a lookup may follow and show, against the columns as drafts make them, the table
// it keeps, and the columns its changes name.

import { describe, expect, it } from "vitest";
import type { ColumnsState } from "./data/column-state.ts";
import type { Recorded } from "./data/draft-records.ts";
import type { StoredChange } from "./data/changes.ts";
import {
  type Facts,
  nameLookupsShown,
  referencedIds,
  shown,
} from "./data/history-names.ts";
import { emptyLists } from "./data/list-state.ts";
import {
  refuseUnusableLookup,
  withLookupTable,
} from "./data/lookup-columns.ts";

const ids = {
  mentor: "8a1c3e52-6f0b-4c1d-9a7e-1b2c3d4e5f60",
  team: "8a1c3e52-6f0b-4c1d-9a7e-1b2c3d4e5f61",
  note: "8a1c3e52-6f0b-4c1d-9a7e-1b2c3d4e5f62",
  featureNote: "8a1c3e52-6f0b-4c1d-9a7e-1b2c3d4e5f63",
  start: "8a1c3e52-6f0b-4c1d-9a7e-1b2c3d4e5f64",
  name: "8a1c3e52-6f0b-4c1d-9a7e-1b2c3d4e5f65",
  featureSponsor: "8a1c3e52-6f0b-4c1d-9a7e-1b2c3d4e5f66",
};

const column = (fields: Recorded): Recorded => ({
  tableName: "people",
  visibility: "general",
  linkedTable: null,
  ...fields,
});

const state: ColumnsState = {
  fields: new Map([
    [
      ids.mentor,
      column({ name: "Mentor", type: "record", linkedTable: "people" }),
    ],
    [
      ids.team,
      column({ name: "Team", type: "record", linkedTable: "feature_teams" }),
    ],
    [ids.note, column({ name: "Desk", type: "text" })],
    [
      ids.featureNote,
      column({ tableName: "features", name: "Theme", type: "text" }),
    ],
    [ids.start, column({ name: "Award", type: "date" })],
    [
      ids.featureSponsor,
      column({
        tableName: "features",
        name: "Sponsor",
        type: "record",
        linkedTable: "people",
      }),
    ],
    [
      ids.name,
      column({
        name: "Mentor's name",
        type: "lookup",
        linkedTable: "people",
        lookupVia: ids.mentor,
        lookupShows: "preferredName",
      }),
    ],
  ]),
  fieldDrafts: new Map(),
  liveOrder: [],
  lists: emptyLists(),
};

const lookup = (via: string, shows: string) =>
  withLookupTable(
    state,
    column({
      name: "Lookup",
      type: "lookup",
      lookupVia: via,
      lookupShows: shows,
    }),
  );

const refusalOf = (via: string, shows: string) => {
  try {
    refuseUnusableLookup(state, lookup(via, shows));
    return undefined;
  } catch (error) {
    return (error as Error).message;
  }
};

describe("withLookupTable", () => {
  it("gives a lookup its Record column's table, and none for anything else it follows", () => {
    expect(lookup(ids.mentor, "preferredName").linkedTable).toBe("people");
    expect(lookup(ids.start, "preferredName").linkedTable).toBeNull();
    expect(
      withLookupTable(state, column({ name: "Lookup", type: "lookup" }))
        .linkedTable,
    ).toBeNull();
  });

  it("leaves any other column as it is", () => {
    const desk = column({ name: "Desk", type: "text" });
    expect(withLookupTable(state, desk)).toBe(desk);
  });
});

describe("refuseUnusableLookup", () => {
  it.each([
    ["a built-in column of the linked table", ids.mentor, "startDate"],
    ["an added column of the linked table", ids.mentor, ids.note],
    ["a feature team's lead", ids.team, "leadId"],
  ])("takes %s", (_which, via, shows) => {
    expect(refusalOf(via, shows)).toBeUndefined();
  });

  it.each([
    ["a key the linked table has no column for", ids.mentor, "fictionalKey"],
    [
      "People's Feature teams, which needs a permission",
      ids.mentor,
      "featureTeams",
    ],
    [
      "People's Next change, which needs other columns",
      ids.mentor,
      "nextChange",
    ],
    ["another lookup", ids.mentor, ids.name],
    ["a Record column", ids.mentor, ids.mentor],
    ["a column of another table", ids.mentor, ids.featureNote],
    ["an added column of Feature teams, which have none", ids.team, ids.note],
  ])("refuses showing %s", (_which, via, shows) => {
    expect(refusalOf(via, shows)).toBe(
      "Choose a column of the table it links to",
    );
  });

  it.each([
    ["a column that isn't a Record column", ids.start],
    ["a Record column on another table", ids.featureSponsor],
  ])("refuses following %s", (_which, via) => {
    expect(refusalOf(via, "preferredName")).toBe(
      "Choose a Record column on this table",
    );
  });

  it("checks nothing for a column that isn't a lookup", () => {
    expect(() => {
      refuseUnusableLookup(state, column({ name: "Desk", type: "text" }));
    }).not.toThrow();
  });
});

describe("a lookup's change", () => {
  it("names the added columns it follows or shows, but no built-in column's key", () => {
    const change = (field: string, oldValue: unknown, newValue: unknown) =>
      ({
        recordType: "field",
        field,
        oldValue,
        newValue,
      }) as StoredChange;
    expect(
      referencedIds(change("lookupShows", "preferredName", ids.note)),
    ).toEqual([ids.note]);
    expect(referencedIds(change("lookupVia", ids.mentor, null))).toEqual([
      ids.mentor,
    ]);
  });
});

describe("a lookup's change in the history", () => {
  const facts = (): Facts => ({
    names: new Map([[ids.note, "Desk"]]),
    lists: new Map(),
    pages: new Map(),
    visibilities: new Map(),
    linkedTables: new Map([[ids.name, "people"]]),
  });
  const change = (oldValue: unknown, newValue: unknown) =>
    ({
      id: 1,
      changeSetId: "s1",
      recordType: "field",
      recordId: ids.name,
      field: "lookupShows",
      oldValue,
      newValue,
    }) as StoredChange;

  it("names a built-in column by its heading on the table the lookup last linked to", () => {
    const known = facts();
    const row = change("preferredName", "startDate");
    nameLookupsShown([row], known);
    const name = (id: string) => known.names.get(id);
    expect(shown(row, row.oldValue, name)).toBe("Name");
    expect(shown(row, row.newValue, name)).toBe("Start");
  });

  it("names an added column by its name, and nothing it can't name", () => {
    const known = facts();
    const row = change(ids.note, null);
    nameLookupsShown([row], known);
    const name = (id: string) => known.names.get(id);
    expect(shown(row, row.oldValue, name)).toBe("Desk");
    expect(shown(row, row.newValue, name)).toBeNull();
  });

  it("names each key on the table it linked to at the time of the change", () => {
    const known = facts();
    const row = change("preferredName", "statusId");
    const moved = {
      ...row,
      id: 2,
      field: "linkedTable",
      oldValue: "people",
      newValue: "features",
    } as StoredChange;
    nameLookupsShown([moved, row], known);
    const name = (id: string) => known.names.get(id);
    expect(shown(row, row.oldValue, name)).toBe("Name");
    expect(shown(row, row.newValue, name)).toBe("Status");
    expect(shown(row, "unknown", name)).toBeNull();
  });
});
