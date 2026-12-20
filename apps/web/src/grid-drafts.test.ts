// SPDX-License-Identifier: Apache-2.0

// Tests for the waiting drafts a shared table offers to decide, the draft marking a cell, a row's
// state, and the drafts renaming choices a value holds.

import type { Choice, Field, List, Show } from "@fathom/shared";
import { describe, expect, it } from "vitest";
import { recordMark, notYetLive, discardRemoves } from "./draft-marks.ts";
import { type DraftSelection, decidable, noDrafts } from "./drafts.ts";
import {
  cellDraftOf,
  changedIn,
  choiceRenamings,
  draftColumn,
  fromShared,
  liveRowDraft,
  markedFor,
  markingDraft,
  ownChanges,
  renamedValue,
  renamedWas,
  rowState,
  sharedChanges,
  overShared,
  waitingDrafts,
  waitingName,
  heldBack,
  heldBackWhy,
} from "./grid-drafts.ts";
import type { AnyColumn, GridDraft, GridRecord } from "./record-table.ts";
import type { CellValue } from "./table-view.ts";

const waiting = { state: "waiting" as const, madeBy: null };
const record = (id: string, more: Partial<GridRecord> = {}): GridRecord => ({
  id,
  draft: { ...waiting, action: "changed", changed: ["name"] },
  ...more,
});
const field = (id: string, draft?: Field["draft"]) =>
  ({ id, draft }) as unknown as Field;
const columnDraft: NonNullable<Field["draft"]> = {
  ...waiting,
  madeAt: null,
  action: "changed",
  changed: [],
  live: {},
};

// A table whose rows are records of one kind, approved by a role approving the kinds given.
const deciding = ({
  approves = true,
  approvesColumns = true,
  draftsOf = (ids: string[]): DraftSelection => ({
    ...noDrafts(),
    people: ids,
  }),
}: {
  approves?: boolean;
  approvesColumns?: boolean;
  draftsOf?: (ids: string[]) => DraftSelection;
} = {}) => ({
  decidableRow: decidable,
  approvesRecord: () => approves,
  approvesColumn: () => approvesColumns,
  draftsOf,
});

describe("the waiting drafts a table offers to decide", () => {
  it("takes each record's and column's waiting draft", () => {
    expect(
      waitingDrafts(
        [record("p1"), record("p2")],
        [field("f1", columnDraft)],
        deciding(),
      ),
    ).toEqual({ ...noDrafts(), people: ["p1", "p2"], columns: ["f1"] });
  });

  it.each([
    [
      "not yet published",
      {
        draft: {
          ...waiting,
          action: "changed" as const,
          changed: [],
          unpublished: true,
        },
      },
    ],
    [
      "rejected",
      {
        draft: {
          ...waiting,
          state: "rejected" as const,
          action: "changed" as const,
          changed: [],
        },
      },
    ],
    ["with no draft", { draft: undefined }],
  ])("leaves out a record's draft %s", (_case, more) => {
    expect(waitingDrafts([record("p1", more)], [], deciding()).people).toEqual(
      [],
    );
  });

  it("leaves out records and columns of kinds the role doesn't approve", () => {
    expect(
      waitingDrafts(
        [record("p1")],
        [field("f1", columnDraft)],
        deciding({ approves: false, approvesColumns: false }),
      ),
    ).toEqual(noDrafts());
  });
});

describe("the draft that marks a cell", () => {
  const drafts = new Map([
    ["release", "the release's draft"],
    ["releaseColour", "the colour's draft"],
  ]);

  it("is the one by the column's key, else by the column its values follow from", () => {
    expect([
      cellDraftOf(drafts, { key: "release", changesWith: ["releaseColour"] }),
      cellDraftOf(new Map([["releaseColour", "the colour's draft"]]), {
        key: "release",
        changesWith: ["releaseColour"],
      }),
    ]).toEqual(["the release's draft", "the colour's draft"]);
  });

  it("is none for a column no other record's draft changes", () => {
    expect([
      cellDraftOf(drafts, { key: "name" }),
      cellDraftOf(undefined, { key: "release" }),
    ]).toEqual([undefined, undefined]);
  });
});

describe("a row's state", () => {
  const rejected = { state: "rejected" as const };

  it("waits while its own draft, or one marking its values, waits", () => {
    expect([
      rowState(rejected, new Map([["code", waiting]])),
      rowState(waiting, new Map([["code", rejected]])),
    ]).toEqual(["waiting", "waiting"]);
  });

  it("is rejected only once every draft was", () => {
    expect([
      rowState(rejected, undefined),
      rowState(rejected, new Map([["code", rejected]])),
      rowState(undefined, undefined),
    ]).toEqual(["rejected", "rejected", undefined]);
  });
});

describe("the drafts renaming choices", () => {
  const renaming = (
    id: string,
    more: Partial<NonNullable<Choice["draft"]>> = {},
  ): Choice => ({
    id,
    label: `Renamed ${id}`,
    description: "",
    retired: false,
    draft: {
      ...waiting,
      madeAt: null,
      action: "changed",
      changed: ["label"],
      live: { label: id },
      ...more,
    },
  });
  const listOf = (choices: Choice[]) =>
    ({ id: "l1", choices }) as unknown as List;

  it("are each choice's draft changing its name, with who changed it and its live name", () => {
    const renamings = choiceRenamings([
      listOf([
        renaming("c1", { changedBy: { label: "Fictional Editor" } }),
        renaming("c2", { changedBy: { label: null } }),
        renaming("c3"),
        renaming("c4", { changed: ["description"] }),
        { ...renaming("c5"), draft: undefined },
      ]),
    ]);
    expect([...renamings]).toEqual([
      [
        "c1",
        {
          draft: { action: "changed", state: "waiting" },
          by: "Fictional Editor",
          live: "c1",
        },
      ],
      [
        "c2",
        {
          draft: { action: "changed", state: "waiting" },
          by: "Fathom",
          live: "c2",
        },
      ],
      [
        "c3",
        {
          draft: { action: "changed", state: "waiting" },
          by: undefined,
          live: "c3",
        },
      ],
    ]);
  });

  const renamings = new Map([
    [
      "c1",
      {
        draft: { state: "rejected" as const },
        by: "Fictional Editor",
        live: "Teal",
      },
    ],
    [
      "c2",
      { draft: { state: "waiting" as const }, by: undefined, live: "Sea" },
    ],
    [
      "c4",
      {
        draft: { state: "waiting" as const },
        by: "Fictional Planner",
        live: "Rust",
      },
    ],
  ]);
  const choiceOf = (id: string, label: string) => ({
    id,
    label,
    description: "",
    retired: false,
  });
  const column = {
    key: "f1",
    choices: [
      choiceOf("c1", "Sea teal"),
      choiceOf("c2", "Ocean"),
      choiceOf("c3", "Coral"),
      choiceOf("c4", "Ember"),
    ],
  };
  const named = (value: CellValue, marked?: GridDraft, shown: Show = "both") =>
    renamedValue(renamings, column, value, marked, shown);

  it("mark a value holding one choice, or several, by a waiting one first", () => {
    expect([
      named("c1")?.by,
      named(["c1", "c2"])?.draft.state,
      named(["c3"]),
      named(null),
    ]).toEqual(["Fictional Editor", "waiting", undefined, undefined]);
  });

  it("credit every one who renamed a choice the value holds", () => {
    expect(named(["c1", "c2", "c4"])?.by).toBe(
      "Fictional Editor and Fictional Planner",
    );
  });

  it("mark nothing in a column with no choices", () => {
    expect(
      renamedValue(
        renamings,
        { key: "f1", choices: [] },
        "c1",
        undefined,
        "both",
      ),
    ).toBeUndefined();
  });

  it("mark a value another record's draft changes in a column with no choices", () => {
    const elsewhere = {
      draft: { state: "waiting" as const },
      by: "Fictional Planner",
      live: undefined,
      was: "Northmere",
    };
    expect(
      renamedValue(
        renamings,
        { key: "f2", choices: [] },
        "Harbourside",
        undefined,
        "both",
        elsewhere,
      ),
    ).toBe(elsewhere);
  });

  it("say what a value was with each renamed choice under its live name", () => {
    expect(
      renamedWas({ ...column, kind: "choice" }, ["c1", "c3"], renamings),
    ).toBe("“Teal, Coral”");
  });

  it("leave a value its record's draft changes, or a cell marking its own parts, to those", () => {
    const changing = (state: "waiting" | "rejected"): GridDraft => ({
      ...waiting,
      state,
      action: "changed",
      changed: ["f1"],
    });
    expect([
      named("c1", changing("waiting")),
      named("c1", changing("rejected")),
      renamedValue(
        renamings,
        { ...column, marksParts: true },
        "c1",
        undefined,
        "both",
      ),
    ]).toEqual([undefined, undefined, undefined]);
  });

  it("mark a value whose record's rejected draft the view leaves out", () => {
    const rejected: GridDraft = {
      ...waiting,
      state: "rejected",
      action: "changed",
      changed: ["f1"],
    };
    expect([
      named("c4", rejected, "drafts")?.by,
      named("c4", rejected, "live")?.by,
    ]).toEqual(["Fictional Planner", "Fictional Planner"]);
  });
});

describe("the Draft filter's state of a record", () => {
  it("is its row's state, waiting while a draft marking one of its values waits", () => {
    const rejectedOwn = record("r1", {
      draft: { ...waiting, state: "rejected", action: "changed", changed: [] },
      cellDrafts: new Map([
        ["code", { ...waiting, action: "changed", changed: ["code"] }],
      ]),
    });
    expect([
      draftColumn.value(rejectedOwn),
      draftColumn.value(record("r2", { draft: undefined })),
    ]).toEqual([["waiting"], []]);
  });
});

describe("a private change over a published draft", () => {
  type Rec = GridRecord & { site: string; level: string };
  const site = { value: (record: Rec): CellValue => record.site };
  const level = { value: (record: Rec): CellValue => record.level };
  const record = (values: { site: string; level: string }): Rec => ({
    id: "kai",
    ...values,
  });
  const live = record({ site: "Leeds", level: "L3" });
  const shared = record({ site: "Porto", level: "L4" });

  it("takes a value from the published draft where the private change leaves it", () => {
    const mine = record({ site: "Porto", level: "L5" });
    expect(fromShared(site, mine, shared, live)).toBe(true);
    expect(fromShared(level, mine, shared, live)).toBe(false);
  });

  it("takes nothing from it where it leaves the live value", () => {
    const sharedLive = record({ site: "Leeds", level: "L4" });
    const mine = record({ site: "Leeds", level: "L5" });
    expect(fromShared(site, mine, sharedLive, live)).toBe(false);
  });

  it("names in the record's menu a rename only the private change makes, in a column of identifiers", () => {
    // Given a column naming each record by its site, holding its identifier
    const named = {
      key: "named",
      value: (one: Rec): CellValue => one.id,
      recordName: (one: Rec) => one.site,
    };
    const changed = [{ key: "named" }];
    const own = (site: string) =>
      ownChanges(changed, [named], record({ site, level: "L5" }), shared, live);

    // Then a rename kept from the published draft is not the change's own, and its own rename is
    expect([own("Porto"), own("Lisbon")]).toEqual([[], changed]);
  });

  it("names in the record's menu only the private change's own values, and those with no column", () => {
    const mine = record({ site: "Porto", level: "L5" });
    const columns = [
      { key: "site", ...site },
      { key: "level", ...level },
    ];
    const changed = ["site", "level", "comingLevel"].map((key) => ({ key }));
    expect(ownChanges(changed, columns, mine, shared, live)).toEqual([
      { key: "level" },
      { key: "comingLevel" },
    ]);
    expect(ownChanges(changed, columns, mine, undefined, live)).toEqual(
      changed,
    );
  });

  it("names in the menu of a record the published draft adds only the private change's own values", () => {
    const mine = record({ site: "Porto", level: "L5" });
    const columns = [
      { key: "site", ...site },
      { key: "level", ...level },
    ];
    const changed = ["site", "level"].map((key) => ({ key }));
    expect(ownChanges(changed, columns, mine, shared, undefined)).toEqual([
      { key: "level" },
    ]);
  });

  it("marks as live the values a published draft changes under a private discard of it", () => {
    const published = {
      action: "changed" as const,
      state: "waiting" as const,
      fields: {},
      changed: ["site", "level"],
    };
    const discarding: GridDraft = {
      ...waiting,
      action: "changed",
      changed: [],
      takesBack: true,
      unpublished: true,
      shared: published,
    };
    const marking = liveRowDraft(discarding);
    expect(marking.changed).toEqual(["site", "level"]);
    expect(recordMark(marking, new Set(["site", "level"]))).toBeUndefined();
    const changing: GridDraft = {
      ...waiting,
      action: "changed",
      changed: ["site", "level"],
      unpublished: true,
      shared: published,
    };
    expect(liveRowDraft(changing).changed).toEqual(["site", "level"]);
    const plain: GridDraft = {
      ...waiting,
      action: "changed",
      changed: ["level"],
    };
    expect(liveRowDraft(plain)).toBe(plain);
  });

  it("marks values live only by the drafts the Live row does, and otherwise by the draft itself", () => {
    const discarding: GridDraft = {
      ...waiting,
      action: "changed",
      changed: [],
      takesBack: true,
      unpublished: true,
      shared: {
        action: "changed",
        state: "waiting",
        fields: {},
        changed: ["site"],
      },
    };
    expect(markingDraft(discarding, "live")?.changed).toEqual(["site"]);
    expect(markingDraft(discarding, "both")).toBe(discarding);
    expect(markingDraft(undefined, "live")).toBeUndefined();
  });

  it("marks in the published draft's row only the values it changes", () => {
    expect(sharedChanges(site, shared, live)).toBe(true);
    expect(
      sharedChanges(site, record({ site: "Leeds", level: "L4" }), live),
    ).toBe(false);
  });
  describe("a value under it, as a panel or a column's name shows it", () => {
    const over = (fields: object): GridDraft => ({
      ...waiting,
      action: "changed",
      changed: ["hours"],
      unpublished: true,
      shared: {
        action: "changed",
        state: "waiting",
        fields,
        changed: ["hours"],
      },
    });

    it("waits between the user's own value and live where the published draft gives another", () => {
      const own = over({ hours: 7.5 });
      const { draft, waiting: under } = overShared(own, "hours", {
        value: 7,
        live: 8,
      });
      expect(draft).toBe(own);
      expect(under?.value).toBe(7.5);
      expect(under?.draft).toMatchObject({
        state: "waiting",
        unpublished: undefined,
        shared: undefined,
      });
    });

    it("is marked by the published draft where the user's own value is the one it gives", () => {
      const { draft, waiting: under } = overShared(
        over({ hours: 7.5 }),
        "hours",
        { value: 7.5, live: 8 },
      );
      expect(draft).toMatchObject({ unpublished: undefined });
      expect(under).toBeUndefined();
    });

    it("is the private change's alone where the published draft leaves it live, or changes nothing of it", () => {
      const own = over({ hours: 8 });
      expect(overShared(own, "hours", { value: 7, live: 8 })).toEqual({
        draft: own,
      });
      expect(overShared(own, "days", { value: 4, live: 5 })).toEqual({
        draft: own,
      });
      const plain = { ...own, unpublished: undefined };
      expect(overShared(plain, "hours", { value: 7, live: 8 })).toEqual({
        draft: plain,
      });
      expect(overShared(undefined, "hours", { value: 7, live: 8 })).toEqual({
        draft: undefined,
      });
    });

    it("names a column the published draft renames otherwise, only where its live name shows", () => {
      const named = (name: string, draft: Field["draft"]) =>
        ({ key: "f1", field: { name, draft } }) as unknown as AnyColumn;
      const renaming: NonNullable<Field["draft"]> = {
        ...columnDraft,
        changed: ["name"],
        live: { name: "Work pattern" },
        unpublished: true,
        shared: {
          action: "changed",
          state: "waiting",
          fields: { name: "Schedule" },
          changed: ["name"],
        },
      };
      expect(waitingName(named("Work rhythm", renaming), "both")).toMatchObject(
        {
          name: "Schedule",
          draft: { state: "waiting", unpublished: undefined },
        },
      );
      expect(waitingName(named("Schedule", renaming), "both")).toBeUndefined();
      expect(
        waitingName(named("Work rhythm", renaming), "drafts"),
      ).toBeUndefined();
    });
  });
});

describe("whether a record is only drafted to be added", () => {
  it("is, under a draft adding it or the user's private discard of a waiting addition, and not otherwise", () => {
    const discarding = (action: "created" | "changed") => ({
      action: "changed",
      takesBack: true,
      shared: { action },
    });
    expect(notYetLive({ action: "created" })).toBe(true);
    expect(notYetLive(discarding("created"))).toBe(true);
    expect(notYetLive(discarding("changed"))).toBe(false);
    expect(notYetLive({ action: "changed" })).toBe(false);
    expect(notYetLive(undefined)).toBe(false);
  });
});

describe("a record whose waiting addition the user's private discard takes back", () => {
  const discarding: GridRecord = {
    id: "g1",
    draft: {
      action: "changed",
      changed: [],
      state: "waiting",
      madeBy: null,
      unpublished: true,
      takesBack: true,
      shared: { action: "created", state: "waiting", fields: {}, changed: [] },
    },
  };

  it("can't be changed, having nothing of the user's own to change", () => {
    expect(heldBack(discarding)).toBe(true);
    expect(
      heldBack({
        id: "g2",
        draft: {
          action: "changed",
          changed: [],
          state: "waiting",
          madeBy: null,
        },
      }),
    ).toBe(false);
  });

  it("goes once discarded, as the user's own addition and a submitted one do", () => {
    expect(discardRemoves(discarding.draft)).toBe(true);
    expect(discardRemoves({ action: "created", unpublished: true })).toBe(true);
    expect(discardRemoves({ action: "created" })).toBe(true);
    expect(
      discardRemoves({
        action: "created",
        unpublished: true,
        shared: { action: "created" },
      }),
    ).toBe(true);
    expect(discardRemoves({ action: "changed" })).toBe(false);
  });

  it("stays once a private change over an addition only others made is discarded", () => {
    expect(
      discardRemoves({
        action: "changed",
        unpublished: true,
        shared: { action: "created", othersOnly: true },
      }),
    ).toBe(false);
  });
});

describe("a column as it marks a record's cell", () => {
  // A column following Start, whose value a record named "kept" keeps as it is live.
  type Named = { name: string } | undefined;
  const column = {
    key: "f1",
    changesWith: ["start"],
    keepsLive: (record: Named) => record?.name === "kept",
  };

  it("follows its columns for a record whose draft changes its value, or none given", () => {
    // When it marks a record whose draft changes it, and no record
    const marking = [
      markedFor(column, { name: "moved" }),
      markedFor(column, undefined as Named),
    ];

    // Then it is the column itself
    expect(marking).toEqual([column, column]);
  });

  it("is marked by none of its fields for a record whose draft keeps its value, as one copy", () => {
    // When it marks two records whose drafts keep its value
    const first = markedFor(column, { name: "kept" });
    const again = markedFor(column, { name: "kept" });

    // Then each is the same copy, marked by neither its own field nor those it follows
    const draft = { changed: ["f1", "start"] } as unknown as GridDraft;
    expect(changedIn(draft, first)).toBe(false);
    expect(again).toBe(first);
  });
});

describe("why a record held back can't be changed", () => {
  const removal = (state: "waiting" | "rejected"): GridRecord => ({
    id: "g3",
    draft: { action: "deleted", changed: [], state, madeBy: null },
  });

  it("says its removal was rejected, while the draft stays", () => {
    expect(heldBackWhy(removal("rejected"))).toBe(
      "Its removal was rejected. Discard the draft to change it.",
    );
  });

  it("says nothing of a removal still waiting, or a record with no draft", () => {
    expect(heldBackWhy(removal("waiting"))).toBeUndefined();
    expect(heldBackWhy({ id: "g4" })).toBeUndefined();
  });
});
