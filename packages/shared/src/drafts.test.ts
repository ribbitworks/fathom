// SPDX-License-Identifier: Apache-2.0

// Tests for the drafts an Approver approves or rejects at once, the area each kind belongs to, how
// much of a draft a reader sees, which of a user's unpublished
// changes go with those chosen, and the records a removal leaves out once drafts are applied.

import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { permissionGrid } from "./access.ts";
import {
  changedTogether,
  togetherWith,
  draftSight,
  unseenMark,
  isDraftKind,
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
  takenBack,
  withNeeded,
  withoutRemovals,
  publishableAmong,
  withUsers,
} from "./drafts.ts";

const message = (result: { error?: { issues: { message: string }[] } }) =>
  result.error?.issues[0]?.message;

describe("the fields a field means one thing with", () => {
  const ofFeature = togetherWith(changedTogether.feature);

  it("are its group's, whichever of the group is named", () => {
    expect(ofFeature("startCycle")).toEqual(["startStreamId", "startCycle"]);
    expect(ofFeature("targetStreamId")).toEqual([
      "targetStreamId",
      "targetCycle",
    ]);
  });

  it("are the field alone outside every group", () => {
    expect(ofFeature("name")).toEqual(["name"]);
  });
});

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
    ).toBe("Choose each record once.");
  });

  it("refuses the same draft twice", () => {
    const id = randomUUID();
    expect(message(draftsRequestSchema.safeParse({ choices: [id, id] }))).toBe(
      "Choose each choice once.",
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

describe("a kind of record as stored", () => {
  it("is a kind of draft when Fathom keeps drafts of it", () => {
    expect(isDraftKind("person")).toBe(true);
    expect(isDraftKind("saved-view")).toBe(false);
  });
});

// The server's kinds of change set that start again who changed a draft, and those that change
// nothing of it.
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

describe("the drafts applying them takes back", () => {
  it.each([
    ["a rejected draft", true, { state: "rejected" }],
    ["a waiting draft", false, { state: "waiting" }],
    ["no draft", false, undefined],
  ])("for %s: %s", (_case, back, draft) => {
    expect(takenBack(draft)).toBe(back);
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

// A list, a choice added to it, and a person given the choice, each using the one before.
const chained = new Map([
  ["list sites", []],
  ["list-item north", ["list sites"]],
  ["person avery", ["list-item north"]],
  ["person blake", []],
]);

describe("the changes a role may publish", () => {
  const all = [...chained.keys()];

  it("publishes every change when none is refused", () => {
    expect([...publishableAmong(chained, all, [])].sort()).toEqual(
      [...all].sort(),
    );
  });

  it("leaves a change refused", () => {
    expect(
      [...publishableAmong(chained, all, ["person avery"])].sort(),
    ).toEqual(["list sites", "list-item north", "person blake"]);
  });

  it("leaves the changes that use a change refused, the whole way along", () => {
    expect([...publishableAmong(chained, all, ["list sites"])]).toEqual([
      "person blake",
    ]);
  });

  it("leaves the changes saved together with a change refused", () => {
    // Saved together, each links to the other.
    const together = new Map([
      ["cycle-pattern p", ["release r"]],
      ["release r", ["cycle-pattern p"]],
      ["person blake", []],
    ]);
    expect([
      ...publishableAmong(together, [...together.keys()], ["release r"]),
    ]).toEqual(["person blake"]);
  });
});
