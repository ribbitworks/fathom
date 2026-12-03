// SPDX-License-Identifier: Apache-2.0

// Tests for the drafts an Approver approves or rejects at once, the area each kind belongs to,
// which drafts a user changed, how much of a draft a reader sees, which of a user's unpublished
// changes go with those chosen, and the records a removal leaves out once drafts are applied.

import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { permissionGrid } from "./access.ts";
import {
  draftSight,
  unseenMark,
  draftsChangedBy,
  approvePermissions,
  draftsAtOnce,
  draftsRequestSchema,
  draftsWhere,
  planningSettingsId,
  recordRefSchema,
  rejectionRequestSchema,
  draftKey,
  draftKeyParts,
  draftKeysOf,
  draftsAskedOf,
  draftRemoves,
  removalRejected,
  removedWhenApplied,
  withNeeded,
  withoutRemovals,
  withUsers,
  inCountedOrder,
} from "./drafts.ts";

const message = (result: { error?: { issues: { message: string }[] } }) =>
  result.error?.issues[0]?.message;

describe("draftsRequestSchema", () => {
  it("accepts drafts of any kind", () => {
    expect(draftsRequestSchema.parse({ people: [randomUUID()] }).lists).toEqual(
      [],
    );
  });

  const tooFewOrMany = `Choose from 1 to ${String(draftsAtOnce)} drafts`;
  const ids = (count: number) =>
    Array.from({ length: count }, () => randomUUID());

  it("refuses a request for no drafts", () => {
    expect(message(draftsRequestSchema.safeParse({}))).toBe(tooFewOrMany);
  });

  it("refuses more drafts than are approved at once", () => {
    expect(
      message(
        draftsRequestSchema.safeParse({
          people: ids(draftsAtOnce / 2 + 1),
          lists: ids(draftsAtOnce / 2),
        }),
      ),
    ).toBe(tooFewOrMany);
  });

  it("refuses the same record of the plan twice", () => {
    const id = randomUUID();
    expect(
      message(
        draftsRequestSchema.safeParse({
          records: [
            { type: "release", id },
            { type: "release", id },
          ],
        }),
      ),
    ).toBe("Each record once");
  });

  it("refuses the same draft twice", () => {
    const id = randomUUID();
    expect(message(draftsRequestSchema.safeParse({ choices: [id, id] }))).toBe(
      "Each choice once",
    );
  });
});

describe("rejectionRequestSchema", () => {
  const columns = [randomUUID()];

  it("keeps a rejection's reason trimmed", () => {
    expect(
      rejectionRequestSchema.safeParse({ columns, reason: " Not now " }).data
        ?.reason,
    ).toBe("Not now");
  });

  it("needs a reason", () => {
    expect(
      rejectionRequestSchema.safeParse({ columns, reason: " " }).success,
    ).toBe(false);
  });

  it("needs drafts", () => {
    expect(
      message(rejectionRequestSchema.safeParse({ reason: "Not now" })),
    ).toBe(`Choose from 1 to ${String(draftsAtOnce)} drafts`);
  });
});

describe("approving by area", () => {
  const release = { type: "release" as const, id: randomUUID() };
  const stream = { type: "release-stream" as const, id: randomUUID() };
  const everyKind = draftsRequestSchema.parse({
    people: [randomUUID()],
    plannedHires: [randomUUID()],
    featureTeams: [randomUUID()],
    lists: [randomUUID()],
    choices: [randomUUID()],
    orders: [randomUUID()],
    columns: [randomUUID()],
    records: [
      release,
      stream,
      ...(
        [
          "cycle-pattern",
          "feature",
          "customer",
          "proposal",
          "project",
          "milestone",
          "activity",
          "allocation",
        ] as const
      ).map((type) => ({ type, id: randomUUID() })),
      { type: "planning-settings", id: planningSettingsId },
    ],
  });

  it("approves each kind with an Approve permission on the Roles grid", () => {
    const approving = new Set(
      permissionGrid.flatMap(({ actions }) =>
        actions.approve === undefined ? [] : [actions.approve],
      ),
    );
    for (const permissions of Object.values(approvePermissions)) {
      for (const permission of permissions) {
        expect(approving).toContain(permission);
      }
    }
  });

  it("keeps only the drafts of the kinds wanted", () => {
    expect(draftsWhere(everyKind, (kind) => kind === "release-stream")).toEqual(
      {
        people: [],
        plannedHires: [],
        featureTeams: [],
        lists: [],
        choices: [],
        orders: [],
        columns: [],
        records: [stream],
      },
    );
    expect(draftsWhere(everyKind, () => true)).toEqual(everyKind);
  });
});

describe("naming a record", () => {
  it("takes a record's identifier, or the planning settings' name", () => {
    for (const id of [randomUUID(), planningSettingsId]) {
      expect(recordRefSchema.safeParse({ type: "release", id }).success).toBe(
        true,
      );
    }
  });

  it("refuses any other name", () => {
    expect(
      recordRefSchema.safeParse({ type: "release", id: "settings" }).success,
    ).toBe(false);
  });
});

describe("the keys of the drafts asked for", () => {
  it("names each by its kind and its record's identifier, of every kind asked for", () => {
    expect(
      draftKeysOf({
        people: ["p"],
        plannedHires: ["h"],
        featureTeams: ["t"],
        lists: ["l"],
        choices: ["c"],
        orders: ["o"],
        columns: ["f"],
        records: [{ type: "release", id: "r" }],
      }),
    ).toEqual([
      "person p",
      "planned-hire h",
      "feature-team t",
      "list l",
      "list-item c",
      "choice-order o",
      "field f",
      "release r",
    ]);
  });

  it("names none of the kinds not asked for", () => {
    expect(draftKeysOf({ columns: ["f"] })).toEqual(["field f"]);
  });
});

describe("the drafts asked for by their keys", () => {
  const every = {
    people: ["p"],
    plannedHires: ["h"],
    featureTeams: ["t"],
    lists: ["l"],
    choices: ["c"],
    orders: ["o"],
    columns: ["f"],
    records: [
      { type: "release" as const, id: "10000000-0000-4000-8000-000000000001" },
    ],
  };

  it("asks for each key's draft, of every kind, the reverse of their keys", () => {
    expect(draftsAskedOf(draftKeysOf(every))).toEqual(every);
  });

  it("gathers several drafts of one kind, and asks for none of the kinds not given", () => {
    expect(draftsAskedOf(["person p", "person q"])).toEqual({
      people: ["p", "q"],
    });
    expect(draftsAskedOf([])).toEqual({});
  });

  it("refuses a key of a kind that has no drafts, or a plan record's with no record's identifier", () => {
    expect(() => draftsAskedOf(["planet p"])).toThrow();
    expect(() => draftsAskedOf(["release p"])).toThrow();
  });
});

describe("a draft's key read back", () => {
  it("gives its kind and its record's identifier", () => {
    expect(draftKeyParts(draftKey("feature", "f1"))).toEqual({
      kind: "feature",
      id: "f1",
    });
  });

  it("gives a key with no identifier as its kind alone", () => {
    expect(draftKeyParts("person")).toEqual({ kind: "person", id: "" });
  });
});

describe("who changed a draft, counting each change from when others could see it", () => {
  const kinds = {
    resets: new Set(["approval", "discard"]),
    changesNothing: new Set(["rejection", "resubmission"]),
  };
  // A change set's change to Kai, made at a moment, and published at one, or still private.
  const at = (
    makerId: string | null,
    kind: string,
    madeAtMicros: number,
    publishedAtMicros: number | null,
    recordId = "kai",
  ) => ({
    id: madeAtMicros,
    recordId,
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
    keepsDraft = false,
  ) => ({ recordId, draft, kind, makerId, keepsDraft });
  const kinds = {
    resets: new Set(["approval", "discard"]),
    changesNothing: new Set(["rejection", "resubmission"]),
  };

  it("names a record whose draft the user changed", () => {
    expect(draftsChangedBy([change("r1", "u1")], "u1", kinds)).toEqual(
      new Set(["r1"]),
    );
  });

  it("leaves out drafts others or Fathom itself changed", () => {
    expect(
      draftsChangedBy([change("r1", "u2"), change("r2", null)], "u1", kinds),
    ).toEqual(new Set());
  });

  it("leaves out a change the user made that drafted nothing", () => {
    expect(
      draftsChangedBy([change("r1", "u1", "change", false)], "u1", kinds),
    ).toEqual(new Set());
  });

  it("starts again once a draft is approved or discarded", () => {
    expect(
      draftsChangedBy(
        [
          change("r1", "u1"),
          change("r1", "u2", "approval"),
          change("r2", "u1"),
          change("r2", "u2", "discard"),
        ],
        "u1",
        kinds,
      ),
    ).toEqual(new Set());
  });

  it("counts a change made after the last approval", () => {
    expect(
      draftsChangedBy(
        [change("r1", "u2", "approval"), change("r1", "u1")],
        "u1",
        kinds,
      ),
    ).toEqual(new Set(["r1"]));
  });

  it("counts a change in a discard that keeps the draft, leaving its makers, as taking a fill out of it does", () => {
    expect(
      draftsChangedBy(
        [
          change("r1", "u1"),
          change("r1", "u2", "discard", true, true),
          change("r2", "u2"),
          change("r2", "u1", "discard", true, true),
        ],
        "u1",
        kinds,
      ),
    ).toEqual(new Set(["r1", "r2"]));
  });

  it("neither counts nor resets on rejecting or resubmitting, which change nothing", () => {
    expect(
      draftsChangedBy(
        [
          change("r1", "u1"),
          change("r1", "u1", "rejection"),
          change("r1", "u1", "resubmission"),
          change("r2", "u1", "rejection"),
          change("r2", "u1", "resubmission"),
        ],
        "u1",
        kinds,
      ),
    ).toEqual(new Set(["r1"]));
  });
});

// A list, a choice added to it, and a person given the choice, each using the one before.
const uses = new Map([
  ["list sites", []],
  ["list-item north", ["list sites"]],
  ["person avery", ["list-item north"]],
  ["person blake", []],
]);

describe("the changes that go with those chosen", () => {
  it("publishes a change with every change it uses, the whole way along", () => {
    expect([...withNeeded(uses, ["person avery"])].sort()).toEqual([
      "list sites",
      "list-item north",
      "person avery",
    ]);
  });

  it("discards a change with every change that uses it, the whole way along", () => {
    expect([...withUsers(uses, ["list sites"])].sort()).toEqual([
      "list sites",
      "list-item north",
      "person avery",
    ]);
  });

  it("takes each change once, though changes go with each other both ways", () => {
    const together = new Map([
      ["person a", ["person b"]],
      ["person b", ["person a"]],
    ]);
    expect([...withNeeded(together, ["person a"])]).toEqual([
      "person a",
      "person b",
    ]);
  });

  it("takes nothing more with a change nothing uses and that uses nothing", () => {
    expect([...withNeeded(uses, ["person blake"])]).toEqual(["person blake"]);
    expect([...withUsers(uses, ["person blake"])]).toEqual(["person blake"]);
  });
});

describe("whether a record's draft removes it", () => {
  it.each([
    ["no draft", false, undefined],
    ["a change", false, { action: "changed", state: "waiting" }],
    ["a removal waiting", true, { action: "deleted", state: "waiting" }],
    ["a rejected removal", true, { action: "deleted", state: "rejected" }],
  ])("for %s: %s", (_case, removes, draft) => {
    expect(draftRemoves({ draft })).toBe(removes);
  });
});

describe("whether an Approver rejected a record's removal", () => {
  it.each([
    ["no draft", false, undefined],
    ["a rejected change", false, { action: "changed", state: "rejected" }],
    ["a removal waiting", false, { action: "deleted", state: "waiting" }],
    ["a rejected removal", true, { action: "deleted", state: "rejected" }],
  ])("for %s: %s", (_case, rejected, draft) => {
    expect(removalRejected({ draft })).toBe(rejected);
  });
});

describe("the records a removal leaves out once drafts are applied", () => {
  it.each([
    ["no draft", false, undefined],
    ["an addition", false, { action: "created", state: "waiting" }],
    ["a change", false, { action: "changed", state: "waiting" }],
    ["a rejected change", false, { action: "changed", state: "rejected" }],
    ["a removal waiting", true, { action: "deleted", state: "waiting" }],
    ["a removal with no state", true, { action: "deleted" }],
    ["a rejected removal", false, { action: "deleted", state: "rejected" }],
  ])("leave out a record with %s: %s", (_case, removed, draft) => {
    expect(removedWhenApplied({ draft })).toBe(removed);
  });

  it("are only those whose removal was not rejected, the rest kept in order", () => {
    // Given records with no draft, a removal waiting, and a removal rejected
    const records = [
      { id: "kept" },
      { id: "removed", draft: { action: "deleted", state: "waiting" } },
      { id: "rejected", draft: { action: "deleted", state: "rejected" } },
    ];

    // When their removals are applied
    const kept = withoutRemovals(records);

    // Then the rejected removal's record stays
    expect(kept.map(({ id }) => id)).toEqual(["kept", "rejected"]);
  });
});

describe("draftSight", () => {
  const seen = (field: string) => field !== "value:hidden";

  it.each([
    [
      "none of a draft holding only fields the reader can't see",
      ["value:hidden"],
      "none",
    ],
    ["part of a draft holding some", ["name", "value:hidden"], "part"],
    ["all of a draft holding only fields the reader sees", ["name"], "all"],
    ["all of a draft holding nothing", [], "all"],
  ] as const)("sees %s", (_, fields, sight) => {
    expect(draftSight(fields, seen)).toBe(sight);
  });
});

describe("unseenMark", () => {
  it.each([
    ["part", true, { holdsUnseen: true }],
    ["part", false, {}],
    ["all", true, {}],
    ["none", true, {}],
  ] as const)(
    "marks a draft seen in %s, for a role approving it %s, as %j",
    (sight, approves, mark) => {
      expect(unseenMark(sight, approves)).toEqual(mark);
    },
  );
});
