// SPDX-License-Identifier: Apache-2.0

// Unit tests for who changed a draft: the changes standing on it, the order they count in, and the
// drafts a user changed, which need another approver.

import { describe, expect, it } from "vitest";
import {
  type DraftChange,
  draftsChangedBy,
  draftsNeedingAnother,
  draftKey,
  inCountedOrder,
  standingChanges,
  withoutUndoneDecisions,
} from "./drafts.ts";

const kinds = {
  resets: new Set(["approval", "discard"]),
  changesNothing: new Set(["rejection", "resubmission"]),
};

describe("the changes standing on a draft, by every way change sets arise", () => {
  // Dan adds the record; Uma changes it. A change counts for the reader once published, or while it
  // is the reader's own, held: "own" is Uma reading her own, "other" anyone else.
  // A change at its place among a scenario's, which a change taking it back names by that place.
  const row = (
    makerId: string,
    kind: string,
    counts: boolean,
    field = "name",
    recordId = "r1",
  ) => ({
    recordType: "person",
    recordId,
    field,
    draft: kind !== "approval",
    kind,
    makerId,
    keepsDraft: false,
    counts,
    endsField: false,
    takes: undefined as number | undefined,
  });
  // A change given up, taking back the scenario's change at the place given.
  const givenUp = (takes: number, field = "name") => ({
    ...row("uma", "given-up", false, field),
    takes,
  });
  const placed = (rows: readonly ReturnType<typeof row>[]): DraftChange[] =>
    rows.map(({ takes, ...change }, place) => ({
      ...change,
      id: place,
      takesBack: takes ?? null,
    }));
  const added = row("dan", "edit", true);
  const scenarios: [string, ReturnType<typeof row>[], string[]][] = [
    ["a published change", [added, row("uma", "edit", true)], ["dan", "uma"]],
    [
      "a discard that took out one field and left the rest",
      [
        added,
        row("uma", "edit", true, "leadId"),
        { ...row("lee", "discard", true), keepsDraft: true, endsField: true },
      ],
      ["uma"],
    ],
    [
      "another's private discard that would take out one field",
      [
        added,
        { ...row("lee", "discard", false), keepsDraft: true, endsField: true },
      ],
      ["dan"],
    ],
    [
      "a private change, own",
      [added, row("uma", "edit", true)],
      ["dan", "uma"],
    ],
    ["a private change, other", [added, row("uma", "edit", false)], ["dan"]],
    [
      "a private change given up, then published",
      [added, row("uma", "edit", true), givenUp(1)],
      ["dan"],
    ],
    [
      "a private change given up, still held",
      [added, row("uma", "edit", false), givenUp(1)],
      ["dan"],
    ],
    [
      "a whole record given up",
      [
        added,
        row("uma", "edit", true, "name"),
        row("uma", "edit", true, "site"),
        givenUp(1, "name"),
        givenUp(2, "site"),
      ],
      ["dan"],
    ],
    [
      "a private removal of a live record, other",
      [added, row("uma", "edit", false)],
      ["dan"],
    ],
    [
      "a private removal of a draft-only record, own",
      [added, row("uma", "discard", true)],
      [],
    ],
    [
      "a private removal of a draft-only record, other",
      [added, row("uma", "discard", false)],
      ["dan"],
    ],
    [
      "that removal given up, its set published since",
      [added, row("uma", "discard", true), givenUp(1)],
      ["dan"],
    ],
    [
      "that removal given up, its set still held",
      [added, row("uma", "discard", false), givenUp(1)],
      ["dan"],
    ],
    [
      "that removal discarded by choice, its sets published since",
      [
        added,
        row("uma", "discard", true),
        givenUp(1),
        row("uma", "edit", true),
      ],
      ["dan", "uma"],
    ],
    [
      "that removal discarded with everything, never published",
      [added, row("uma", "discard", false)],
      ["dan"],
    ],
    [
      "a removal given up on publishing, after the same field of another record",
      [
        added,
        row("uma", "discard", true, "name"),
        row("uma", "edit", true, "name", "r2"),
        givenUp(1),
      ],
      ["dan"],
    ],
    [
      "a removal discarded by choice, after the same field of another record",
      [
        added,
        row("uma", "discard", true, "name"),
        row("uma", "edit", true, "name", "r2"),
        givenUp(1),
        row("uma", "edit", true, "name"),
      ],
      ["dan", "uma"],
    ],
    [
      "a private removal undone, then published",
      [
        added,
        row("uma", "discard", true, "name"),
        givenUp(1),
        row("uma", "edit", true, "name"),
      ],
      ["dan", "uma"],
    ],
    [
      "a change withdrawn because its record went",
      [row("uma", "edit", false), row("uma", "gone", false)],
      [],
    ],
    [
      "a change left for a role that may publish it",
      [added, row("uma", "edit", false)],
      ["dan"],
    ],
    ["an undo, held", [added, row("dan", "edit", false)], ["dan"]],
    [
      "an approval, then a change",
      [added, row("ann", "approval", true), row("uma", "edit", true)],
      ["uma"],
    ],
    [
      "a rejection and resubmission, which change nothing",
      [added, row("ann", "rejection", true), row("dan", "resubmission", true)],
      ["dan"],
    ],
  ];

  it.each(scenarios)("after %s", (_, rows, counted) => {
    const standing =
      standingChanges(placed(rows), kinds).get(draftKey("person", "r1")) ?? [];
    expect(
      [
        ...new Set(
          standing.filter(({ counts }) => counts).map(({ makerId }) => makerId),
        ),
      ].sort(),
    ).toEqual(counted);
  });
});

describe("who changed a draft, counting each change from when others could see it", () => {
  // A change set's change to Kai, made at a moment, and published at one, or still private.
  const at = (
    makerId: string | null,
    kind: string,
    madeAtMicros: number,
    publishedAtMicros: number | null,
    recordId = "kai",
  ) => ({
    id: madeAtMicros,
    recordType: "person",
    recordId,
    field: "name",
    counts: true,
    takesBack: null,
    kind,
    makerId,
    draft: kind !== "approval",
    keepsDraft: false,
    madeAtMicros,
    publishedAtMicros,
  });
  // Everyone who changed Kai's draft, of those who might have.
  const changedBy = (rows: ReturnType<typeof at>[]) =>
    ["ana", "ann", "dan", "uma"].filter((userId) =>
      draftsChangedBy(inCountedOrder(rows, kinds), userId, kinds).has("kai"),
    );
  const cases: [string, ReturnType<typeof at>[], string[]][] = [
    [
      "a change saved privately before an approval of another's change, published after it",
      [
        at("ana", "edit", 1, 1),
        at("dan", "edit", 2, 4),
        at("ann", "approval", 3, 3),
      ],
      ["dan"],
    ],
    [
      "a change saved privately before another's change and its approval, published after both",
      [
        at("dan", "edit", 1, 4),
        at("ana", "edit", 2, 2),
        at("ann", "approval", 3, 3),
      ],
      ["dan"],
    ],
    [
      "another's private discard published before an earlier-saved change is",
      [
        at("dan", "edit", 1, 5),
        at("uma", "edit", 2, 4),
        at("uma", "discard", 3, 4),
      ],
      ["dan"],
    ],
    [
      "a maker's own change, covered by their own discard published with it",
      [
        at("dan", "edit", 1, 3),
        at("dan", "discard", 2, 3),
        at("ana", "edit", 4, 4),
      ],
      ["ana"],
    ],
    [
      "another's change, published before a maker's stale private discard is",
      [
        at("dan", "edit", 1, 4),
        at("dan", "discard", 2, 4),
        at("ana", "edit", 3, 3),
      ],
      ["ana"],
    ],
    [
      "a change, not covered by its maker's discard of another record",
      [
        at("dan", "edit", 1, 3),
        at("dan", "discard", 2, 3, "lee"),
        at("ann", "approval", 0, 0),
      ],
      ["dan"],
    ],
    [
      "a fill taken out of the record by its maker's discard that keeps the record's draft",
      [
        at("dan", "edit", 1, 3),
        { ...at("dan", "discard", 2, 3), keepsDraft: true },
      ],
      ["dan"],
    ],
    [
      "a fill taken out of the record by another's discard that ends the record's draft",
      [at("dan", "edit", 1, 1), at("uma", "discard", 2, 2)],
      [],
    ],
    [
      "a change approved since it was published",
      [at("dan", "edit", 1, 2), at("ann", "approval", 3, 3)],
      [],
    ],
  ];

  it.each(cases)("after %s", (_, rows, changed) => {
    expect(changedBy(rows)).toEqual(changed);
  });

  it("never covers a change Fathom itself made with a decision of its own", () => {
    const rows = [
      at(null, "edit", 1, 5),
      at(null, "discard", 2, 5),
      at("ann", "approval", 3, 3),
    ];
    expect(inCountedOrder(rows, kinds).map(({ id }) => id)).toEqual([2, 3, 1]);
  });

  it("leaves a published change where it was published, uncovered by its maker's later discard still private", () => {
    const rows = [
      at("dan", "discard", 5, null),
      at("ann", "approval", 3, 3),
      at("dan", "edit", 2, 4),
    ];
    expect(inCountedOrder(rows, kinds).map(({ id }) => id)).toEqual([3, 2, 5]);
  });

  it("counts the reader's own changes still private last, then as made", () => {
    const rows = [
      at("dan", "edit", 1, null),
      at("ann", "approval", 3, 3),
      at("ana", "edit", 2, 2),
      { ...at("ana", "edit", 2, 2), id: 0 },
    ];
    expect(inCountedOrder(rows, kinds).map(({ id }) => id)).toEqual([
      0, 2, 3, 1,
    ]);
  });
});

describe("the drafts a user changed, which need another approver", () => {
  const change = (
    recordId: string,
    makerId: string | null,
    kind = "change",
    draft = true,
    field = "name",
    counts = true,
    keepsDraft = false,
  ) => ({
    recordType: "person",
    recordId,
    field,
    draft,
    kind,
    makerId,
    keepsDraft,
    counts,
    takesBack: null as number | null,
  });
  // A change given up, taking back the change at the place given.
  const givenUp = (recordId: string, field: string, takes: number) => ({
    ...change(recordId, "u1", "given-up", true, field, false),
    takesBack: takes,
  });
  // The changes given, each at its place in the history.
  const placed = (rows: readonly ReturnType<typeof change>[]) =>
    rows.map((row, id) => ({ ...row, id }));
  const changedBy = (rows: readonly ReturnType<typeof change>[]) =>
    draftsChangedBy(placed(rows), "u1", kinds);

  it("names a record whose draft the user changed", () => {
    expect(changedBy([change("r1", "u1")])).toEqual(new Set(["r1"]));
  });

  it("leaves out drafts others or Fathom itself changed", () => {
    expect(changedBy([change("r1", "u2"), change("r2", null)])).toEqual(
      new Set(),
    );
  });

  it("leaves out a change the user made that drafted nothing", () => {
    expect(changedBy([change("r1", "u1", "change", false)])).toEqual(new Set());
  });

  it("starts again once a draft is approved or discarded", () => {
    expect(
      changedBy([
        change("r1", "u1"),
        change("r1", "u2", "approval"),
        change("r2", "u1"),
        change("r2", "u2", "discard"),
      ]),
    ).toEqual(new Set());
  });

  it("counts a change made after the last approval", () => {
    expect(
      changedBy([change("r1", "u2", "approval"), change("r1", "u1")]),
    ).toEqual(new Set(["r1"]));
  });

  it("counts a change in a discard that keeps the draft, leaving its makers, as taking a fill out of it does", () => {
    expect(
      changedBy([
        change("r1", "u1"),
        change("r1", "u2", "discard", true, "name", true, true),
        change("r2", "u2"),
        change("r2", "u1", "discard", true, "name", true, true),
      ]),
    ).toEqual(new Set(["r1", "r2"]));
  });

  it("stops counting a field the user gave up, and a record once every field is", () => {
    expect(
      changedBy([
        change("r1", "u1", "change", true, "name"),
        change("r1", "u1", "change", true, "site"),
        givenUp("r1", "site", 1),
        change("r2", "u1", "change", true, "site"),
        givenUp("r2", "site", 3),
      ]),
    ).toEqual(new Set(["r1"]));
  });

  it("still counts a change the user published before giving up a later one to the field", () => {
    expect(
      changedBy([
        change("r1", "u1", "change", true, "site"),
        change("r1", "u2", "change", true, "site"),
        change("r1", "u1", "change", true, "site"),
        givenUp("r1", "site", 2),
      ]),
    ).toEqual(new Set(["r1"]));
  });

  it("takes back only the change a change given up names", () => {
    // Given a published change, then a private one still held back in its change set, given up
    expect(
      changedBy([
        change("r1", "u1", "change", true, "site"),
        change("r1", "u1", "change", true, "site", false),
        givenUp("r1", "site", 1),
      ]),
    ).toEqual(new Set(["r1"]));
  });

  it("takes back each of several private changes to a field with a change given up for each", () => {
    expect(
      changedBy([
        change("r1", "u1", "change", true, "site"),
        change("r1", "u1", "change", true, "site"),
        givenUp("r1", "site", 0),
        givenUp("r1", "site", 1),
      ]),
    ).toEqual(new Set());
  });

  it("neither resets nor counts on a discard that doesn't count, such as another user's private one", () => {
    expect(
      changedBy([
        change("r1", "u1"),
        change("r1", "u2", "discard", true, "name", false),
      ]),
    ).toEqual(new Set(["r1"]));
  });

  it("leaves out the user's changes that don't count for the reader", () => {
    expect(
      changedBy([change("r1", "u1", "change", true, "site", false)]),
    ).toEqual(new Set());
  });

  it("neither counts nor resets on rejecting or resubmitting, which change nothing", () => {
    expect(
      changedBy([
        change("r1", "u1"),
        change("r1", "u1", "rejection"),
        change("r1", "u1", "resubmission"),
        change("r2", "u1", "rejection"),
        change("r2", "u1", "resubmission"),
      ]),
    ).toEqual(new Set(["r1"]));
  });
});

describe("the drafts another approver approves, where an undo may have brought changes back", () => {
  // A change set's change to Kai, made and published at moments, undoing one made at another.
  const set = (
    makerId: string,
    kind: string,
    madeAtMicros: number,
    {
      published = madeAtMicros,
      undid = null,
      counts = true,
      endsField = false,
    }: {
      published?: number | null;
      undid?: number | null;
      counts?: boolean;
      endsField?: boolean;
    } = {},
  ) => ({
    id: madeAtMicros,
    recordType: "person",
    recordId: "kai",
    field: "name",
    takesBack: null,
    draft: kind !== "approval",
    kind,
    makerId,
    keepsDraft: endsField,
    endsField,
    counts,
    madeAtMicros,
    publishedAtMicros: published,
    undidMadeAtMicros: undid,
    changeSetId: String(madeAtMicros),
    undoes: undid === null ? null : String(undid),
  });
  const dans = set("dan", "edit", 1);
  // As approving checks it: without the decisions undone, then by the rule for undos.
  const needsAnother = (rows: ReturnType<typeof set>[]) =>
    draftsNeedingAnother(
      withoutUndoneDecisions(rows, kinds, ({ counts }) => counts),
      "dan",
      kinds,
    ).has("kai");

  it.each([
    [
      "a discard undone",
      [dans, set("uma", "discard", 2), set("uma", "edit", 3, { undid: 2 })],
      true,
    ],
    [
      "a discard that took out the field and left the rest, undone",
      [
        dans,
        set("uma", "discard", 2, { endsField: true }),
        set("uma", "edit", 3, { undid: 2 }),
      ],
      true,
    ],
    [
      "a discard that took out the field and left the rest",
      [dans, set("uma", "discard", 2, { endsField: true })],
      false,
    ],
    [
      "a discard whose undo someone else hasn't published",
      [
        dans,
        set("uma", "discard", 2),
        set("uma", "edit", 3, { undid: 2, published: null, counts: false }),
      ],
      false,
    ],
    [
      "an approval between a discard and its undo's publishing",
      [
        dans,
        set("uma", "discard", 2),
        set("eli", "approval", 4),
        set("uma", "edit", 3, { undid: 2, published: 5 }),
      ],
      true,
    ],
    [
      "a discard while someone else undoes theirs",
      [
        dans,
        set("dan", "discard", 3, { published: 4 }),
        set("uma", "edit", 5, { undid: 2, published: 6 }),
      ],
      true,
    ],
    [
      "a discard made after an undo",
      [
        dans,
        set("uma", "discard", 2),
        set("uma", "edit", 3, { undid: 2 }),
        set("uma", "discard", 4),
        set("ann", "edit", 5),
      ],
      false,
    ],
    [
      "an approval, then an undo of a change made since",
      [
        dans,
        set("eli", "approval", 2),
        set("ann", "edit", 3),
        set("ann", "edit", 4, { undid: 3 }),
      ],
      false,
    ],
  ])("after %s", (_, rows, needed) => {
    expect(draftsNeedingAnother(rows, "dan", kinds).has("kai")).toBe(needed);
    expect(needsAnother(rows)).toBe(needed);
  });

  it("is told among several separate undos", () => {
    // Given undos of Ann's changes before and after a discard, none of them while it was made
    const apart = [
      dans,
      set("ann", "edit", 4, { undid: 3 }),
      set("ann", "edit", 6, { undid: 5 }),
      set("uma", "discard", 8),
      set("ann", "edit", 11, { undid: 10 }),
      set("ann", "edit", 13, { undid: 12 }),
    ];
    expect(draftsNeedingAnother(apart, "dan", kinds).has("kai")).toBe(false);

    // When one more undo takes in the discard
    const undone = [...apart, set("uma", "edit", 9, { undid: 8 })];

    // Then Dan's change counts
    expect(draftsNeedingAnother(undone, "dan", kinds).has("kai")).toBe(true);
  });

  it("holds while the reader's own discard isn't published", () => {
    const rows = [
      dans,
      set("dan", "discard", 2, { published: null }),
      set("dan", "edit", 3, { undid: 2, published: null }),
    ];

    expect(draftsNeedingAnother(rows, "dan", kinds)).toEqual(new Set(["kai"]));
  });

  it("holds while the reader's own undo isn't published", () => {
    const rows = [
      dans,
      set("uma", "discard", 2),
      set("uma", "edit", 3, { undid: 2, published: null }),
      set("uma", "edit", 4, { undid: 3, published: null }),
    ];

    expect(draftsNeedingAnother(rows, "dan", kinds)).toEqual(new Set(["kai"]));
  });

  describe("without the decisions undone", () => {
    const published = ({
      publishedAtMicros,
    }: {
      publishedAtMicros: number | null;
    }) => publishedAtMicros !== null;

    it("leave out a discard undone and the undo putting the draft back", () => {
      const rows = [
        dans,
        set("uma", "discard", 2),
        set("uma", "edit", 3, { undid: 2 }),
      ];
      expect(withoutUndoneDecisions(rows, kinds, published)).toEqual([dans]);
    });

    it("keep the undo's change put back as private, and a discard not undone", () => {
      const rows = [
        dans,
        set("uma", "discard", 2),
        set("uma", "edit", 3, { undid: 2, published: null }),
      ];
      expect(withoutUndoneDecisions(rows, kinds, published)).toEqual(rows);
    });

    it("keep a discard and its undo where another decision came between", () => {
      const rows = [
        dans,
        set("uma", "discard", 2),
        set("eli", "approval", 4),
        set("uma", "edit", 3, { undid: 2, published: 5 }),
      ];
      expect(withoutUndoneDecisions(rows, kinds, published)).toEqual(rows);
    });

    it("keep a discard whose undo, counted before it is published, has a decision after it", () => {
      const rows = [
        dans,
        set("uma", "discard", 2),
        set("uma", "edit", 3, { undid: 2, published: null }),
        set("eli", "approval", 4),
      ];
      expect(
        withoutUndoneDecisions(rows, kinds, ({ counts }) => counts),
      ).toEqual(rows);
    });

    it("keep the undoer's own change put back, once submitted, as theirs", () => {
      // Given Uma's discard undone, her own part put back naming nothing it undoes, then submitted
      const rows = [
        dans,
        set("uma", "discard", 2),
        set("uma", "edit", 3, { undid: 2 }),
        set("uma", "edit", 4, { published: 6 }),
      ];

      // Then her own part counts, and she needs another approver for Kai
      expect(withoutUndoneDecisions(rows, kinds, published)).toEqual([
        dans,
        set("uma", "edit", 4, { published: 6 }),
      ]);
      expect(
        draftsNeedingAnother(
          withoutUndoneDecisions(rows, kinds, published),
          "uma",
          kinds,
        ),
      ).toEqual(new Set(["kai"]));
    });

    it("keep an undo of a change, which is a change of its own", () => {
      const rows = [
        dans,
        set("uma", "edit", 2),
        set("uma", "edit", 3, { undid: 2 }),
      ];
      expect(withoutUndoneDecisions(rows, kinds, published)).toEqual(rows);
    });
  });
});
