// SPDX-License-Identifier: Apache-2.0

// Tests for what a lookup may follow and show, against the columns as drafts make them, on a table
// or a private page, the table it keeps, and the columns its changes name.

import {
  defaultClasses,
  type Permission,
  permissionSchema,
  named,
} from "@fathom/shared";
import { describe, expect, it } from "vitest";
import {
  refuseClassGap,
  refuseRemovingUsed,
} from "./data/calculated-columns.ts";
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
import { checkedPageField } from "./data/private-lookups.ts";

const ids = {
  mentor: "8a1c3e52-6f0b-4c1d-9a7e-1b2c3d4e5f60",
  team: "8a1c3e52-6f0b-4c1d-9a7e-1b2c3d4e5f61",
  note: "8a1c3e52-6f0b-4c1d-9a7e-1b2c3d4e5f62",
  featureNote: "8a1c3e52-6f0b-4c1d-9a7e-1b2c3d4e5f63",
  start: "8a1c3e52-6f0b-4c1d-9a7e-1b2c3d4e5f64",
  name: "8a1c3e52-6f0b-4c1d-9a7e-1b2c3d4e5f65",
  featureSponsor: "8a1c3e52-6f0b-4c1d-9a7e-1b2c3d4e5f66",
  headcount: "8a1c3e52-6f0b-4c1d-9a7e-1b2c3d4e5f67",
  feature: "8a1c3e52-6f0b-4c1d-9a7e-1b2c3d4e5f6a",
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
    [
      ids.feature,
      column({ name: "Feature", type: "record", linkedTable: "features" }),
    ],
    [ids.note, column({ name: "Desk", type: "text" })],
    [
      ids.featureNote,
      column({ tableName: "features", name: "Theme", type: "text" }),
    ],
    [ids.start, column({ name: "Award", type: "date" })],
    [ids.headcount, column({ name: "Headcount", type: "number" })],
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
    ["a feature's release", ids.feature, "release"],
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
    ["a feature's Team size", ids.feature, "teamSize"],
    ["another lookup", ids.mentor, ids.name],
    ["a Record column", ids.mentor, ids.mentor],
    ["a column of another table", ids.mentor, ids.featureNote],
    ["an added column of Feature teams, which have none", ids.team, ids.note],
  ])("refuses showing %s", (_which, via, shows) => {
    expect(refusalOf(via, shows)).toBe(
      "Choose a column of the table it links to.",
    );
  });

  it.each([
    ["a column that isn't a Record column", ids.start],
    ["a Record column on another table", ids.featureSponsor],
  ])("refuses following %s", (_which, via) => {
    expect(refusalOf(via, "preferredName")).toBe(
      "Choose a Record column on this table.",
    );
  });

  it("refuses showing a column its editor doesn't see, as though it weren't there", () => {
    expect(() => {
      refuseUnusableLookup(state, lookup(ids.mentor, ids.note), undefined, {
        has: (id) => id === ids.note,
      });
    }).toThrow("Choose a column of the table it links to.");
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
    approvedNames: new Map(),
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

  it("names a lookup's change on a private page as one on a table", () => {
    const known = facts();
    const row = {
      ...change("preferredName", ids.note),
      recordType: "private-column",
    };
    nameLookupsShown([row], known);
    const name = (id: string) => known.names.get(id);
    expect(shown(row, row.oldValue, name)).toBe("Name");
    expect(shown(row, row.newValue, name)).toBe("Desk");
    expect(referencedIds(row)).toEqual([ids.note]);
  });
});

describe("a lookup or calculated column on a private page", () => {
  const page = {
    mentor: "8a1c3e52-6f0b-4c1d-9a7e-1b2c3d4e5f70",
    name: "8a1c3e52-6f0b-4c1d-9a7e-1b2c3d4e5f71",
    confidential: "8a1c3e52-6f0b-4c1d-9a7e-1b2c3d4e5f72",
    award: "8a1c3e52-6f0b-4c1d-9a7e-1b2c3d4e5f73",
    due: "8a1c3e52-6f0b-4c1d-9a7e-1b2c3d4e5f74",
    mentorAward: "8a1c3e52-6f0b-4c1d-9a7e-1b2c3d4e5f76",
    estimate: "8a1c3e52-6f0b-4c1d-9a7e-1b2c3d4e5f77",
  };
  const otherPageDue = "8a1c3e52-6f0b-4c1d-9a7e-1b2c3d4e5f75";
  const onPage = (fields: Recorded) =>
    column({ tableName: "private", ...fields });
  const pageLookup = (shows: unknown, visibility = "general") =>
    onPage({
      name: "Mentor's desk",
      type: "lookup",
      visibility,
      lookupVia: page.mentor,
      lookupShows: shows,
    });
  const pageState: ColumnsState = {
    ...state,
    fields: new Map([
      ...state.fields,
      [
        page.mentor,
        onPage({ name: "Mentor", type: "record", linkedTable: "people" }),
      ],
      [page.name, { ...pageLookup(ids.note), linkedTable: "people" }],
      [
        page.confidential,
        column({
          name: "Fictional Confidential",
          type: "text",
          visibility: "confidential",
        }),
      ],
      [
        page.award,
        column({
          name: "Fictional Award",
          type: "text",
          visibility: "personal",
        }),
      ],
      [page.due, onPage({ name: "Due", type: "date" })],
      [otherPageDue, onPage({ name: "Due", type: "date" })],
      [
        page.mentorAward,
        onPage({
          name: "Mentor's award",
          type: "lookup",
          linkedTable: "people",
          lookupVia: page.mentor,
          lookupShows: ids.start,
        }),
      ],
      [page.estimate, onPage({ name: "Estimate", type: "effort" })],
    ]),
  };
  const everything = permissionSchema.options;
  const withoutConfidential = everything.filter(
    (permission) => !permission.startsWith("confidential:"),
  );
  const access = (permissions: readonly Permission[] = everything) => ({
    permissions,
    dataClasses: defaultClasses,
  });
  const checked = (
    id: string,
    field: Recorded,
    options: {
      viaOnPage?: boolean;
      permissions?: readonly Permission[];
      hiddenUsers?: ReadonlySet<string>;
      keptHidden?: boolean;
    } = {},
  ) =>
    checkedPageField(pageState, id, field, {
      viaOnPage: options.viaOnPage ?? true,
      pageColumnIds: new Set(Object.values(page)),
      access: access(options.permissions),
      dataClasses: defaultClasses,
      hiddenUsers: options.hiddenUsers ?? new Set(),
      keptHidden: options.keptHidden ?? false,
    });
  const refusalOfPage = (...args: Parameters<typeof checked>) => {
    try {
      checked(...args);
      return undefined;
    } catch (error) {
      return (error as Error).message;
    }
  };
  const added = "8a1c3e52-6f0b-4c1d-9a7e-1b2c3d4e5f7f";

  const twoWeeksAfter = (start: string) =>
    onPage({
      name: "Kick-off",
      type: "calculated_date",
      calculation: {
        start: { column: start },
        add: { length: { amount: 2, unit: "wk" } },
      },
    });

  it("takes a calculated date working out from a Date column on the page", () => {
    expect(checked(added, twoWeeksAfter(page.due)).type).toBe(
      "calculated_date",
    );
  });

  it.each([
    ["another page's Date column", otherPageDue],
    ["People's own Start date", "startDate"],
    ["a Date column of People", ids.start],
  ])("refuses a calculated date working out from %s", (_, start) => {
    expect(refusalOfPage(added, twoWeeksAfter(start))).toBe(
      "Start needs to be a Date column.",
    );
  });

  const endDateFrom = (start: string, effort: string, team: object) =>
    onPage({
      name: "Done by",
      type: "calculated_end_date",
      calculation: {
        start: { column: start },
        effort: { column: effort },
        team,
      },
    });

  it.each([
    [
      "a plan's own Effort",
      endDateFrom(page.due, "estimateHours", { people: 2 }),
      "Effort needs to be an Effort column.",
    ],
    [
      "a plan's own Start cycle",
      endDateFrom("startCycle", page.estimate, { people: 2 }),
      "Start needs to be a date, month or cycle column.",
    ],
    [
      "a Date column of People",
      endDateFrom(ids.start, page.estimate, { people: 2 }),
      "Start needs to be a date, month or cycle column.",
    ],
    [
      "a Number column of People as its team",
      endDateFrom(page.due, page.estimate, { column: ids.headcount }),
      "Team size needs to be a Number or Calculated team size column.",
    ],
  ])("refuses an end date working from %s", (_, field, refusal) => {
    expect(refusalOfPage(added, field)).toBe(refusal);
  });

  it("takes a team size from the page's lookup showing a Date column of the linked table", () => {
    const sized = onPage({
      name: "Team",
      type: "calculated_team_size",
      calculation: {
        start: { column: page.mentorAward },
        end: { column: page.due },
        effort: { column: page.estimate },
      },
    });
    expect(checked(added, sized).type).toBe("calculated_team_size");
  });

  it("takes a lookup following the page's Record column, keeping the table it links to", () => {
    expect(checked(added, pageLookup("preferredName")).linkedTable).toBe(
      "people",
    );
  });

  it("refuses following a Record column that isn't on its page", () => {
    expect(
      refusalOfPage(added, pageLookup("preferredName"), { viaOnPage: false }),
    ).toBe("Choose a Record column on this page.");
  });

  it.each([
    ["nothing", null],
    ["a column that isn't live", "8a1c3e52-6f0b-4c1d-9a7e-1b2c3d4e5f7e"],
    ["a column a lookup can't show", ids.featureNote],
  ])("refuses showing %s", (_which, shows) => {
    expect(refusalOfPage(added, pageLookup(shows))).toBe(
      "Choose a column of the table it links to.",
    );
  });

  it("refuses showing a column its maker doesn't see, without naming it", () => {
    expect(
      refusalOfPage(added, pageLookup(page.confidential, "confidential"), {
        permissions: withoutConfidential,
      }),
    ).toBe("Choose a column of the table it links to.");
  });

  it("refuses a looser class than the column it shows", () => {
    expect(refusalOfPage(added, pageLookup(page.award))).toBe(
      `${named("Fictional Award")} is Personal, so ${named("Mentor's desk")} needs that class or a stricter one.`,
    );
  });

  const movedMentor = onPage({
    name: "Mentor",
    type: "record",
    linkedTable: "people",
    visibility: "personal",
  });

  it("refuses moving the page's Record column to a stricter class than a lookup following it", () => {
    expect(refusalOfPage(page.mentor, movedMentor)).toBe(
      `${named("Mentor's desk")} uses ${named("Mentor")}, so give ${named("Mentor's desk")} that class first.`,
    );
  });

  it("names no lookup its maker no longer sees in refusing a move of its Record column", () => {
    expect(
      refusalOfPage(page.mentor, movedMentor, {
        hiddenUsers: new Set([page.name]),
      }),
    ).toBe(
      `A column on this page uses ${named("Mentor")}, so remove ${named("Mentor")} first.`,
    );
  });

  it("puts back a lookup kept hidden without checking what it shows", () => {
    const gone = "8a1c3e52-6f0b-4c1d-9a7e-1b2c3d4e5f7d";
    const hidden = checked(added, pageLookup(gone), {
      permissions: withoutConfidential,
      keptHidden: true,
    });
    expect(hidden.linkedTable).toBe("people");
  });

  it("refuses putting back a lookup kept hidden looser than its Record column", () => {
    const strictMentor = new Map(pageState.fields).set(
      page.mentor,
      movedMentor,
    );
    expect(() =>
      checkedPageField(
        { ...pageState, fields: strictMentor },
        added,
        pageLookup(page.confidential),
        {
          viaOnPage: true,
          pageColumnIds: new Set(Object.values(page)),
          access: access(),
          dataClasses: defaultClasses,
          hiddenUsers: new Set(),
          keptHidden: true,
        },
      ),
    ).toThrow(
      `${named("Mentor")} is Personal, so ${named("Mentor's desk")} needs that class or a stricter one.`,
    );
  });

  it("checks only the class of a column no lookup follows", () => {
    const desk = onPage({ name: "Desk", type: "text" });
    expect(checked(added, desk)).toBe(desk);
  });

  it("holds back removing the page's own Record column, naming no hidden lookup", () => {
    expect(() => {
      refuseRemovingUsed(pageState, page.mentor, "Mentor");
    }).toThrow(`${named("Mentor's desk")} uses ${named("Mentor")}`);
    expect(() => {
      refuseRemovingUsed(pageState, page.mentor, "Mentor", {
        hiddenUsers: new Set([page.name]),
      });
    }).toThrow(
      `A column on this page uses ${named("Mentor")}, so remove ${named("Mentor")} first.`,
    );
  });

  it("holds back no removal or move of a shared column a page's lookup shows", () => {
    expect(() => {
      refuseRemovingUsed(pageState, ids.note, "Desk");
    }).not.toThrow();
    expect(() => {
      refuseClassGap(
        pageState,
        ids.note,
        column({ name: "Desk", type: "text", visibility: "confidential" }),
        defaultClasses,
      );
    }).not.toThrow();
  });
});

describe("a column several others work out from", () => {
  const earlier = "8a1c3e52-6f0b-4c1d-9a7e-1b2c3d4e5f68";
  const later = "8a1c3e52-6f0b-4c1d-9a7e-1b2c3d4e5f69";
  const fromAward = (name: string) =>
    column({
      name,
      type: "calculated_date",
      calculation: {
        start: { column: ids.start },
        add: { length: { amount: 2, unit: "wk" } },
      },
    });
  // Placed against the order of their identifiers, so only the table's order puts Chase by first.
  const followed: ColumnsState = {
    ...state,
    fields: new Map([
      ...state.fields,
      [earlier, fromAward("Open for")],
      [later, fromAward("Chase by")],
    ]),
    liveOrder: [ids.start, later, earlier],
  };

  it("names the left-most of them by the table's order, whatever their identifiers", () => {
    const refusal = `${named("Chase by")} uses ${named("Award")}, so change or remove ${named("Chase by")} first.`;
    expect(() => {
      refuseRemovingUsed(followed, ids.start, "Award");
    }).toThrow(refusal);
    expect(() => {
      refuseRemovingUsed({ ...followed, liveOrder: [] }, ids.start, "Award", {
        order: [later, earlier],
      });
    }).toThrow(refusal);
  });
});
