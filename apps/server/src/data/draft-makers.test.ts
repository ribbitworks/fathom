// SPDX-License-Identifier: Apache-2.0

// Unit tests for the rule for who may discard any draft, the marks a draft carries for the viewer,
// what every read of a draft says about it, and who changed a draft, as the makers shown read it
// from its history.

import { describe, expect, it } from "vitest";
import {
  draftStanding,
  fieldEditorsOf,
  type Maker,
  makersOf,
  type MakerRow,
  ownDiscardRefusal,
  ownMarks,
  sharedVersion,
  viewerMarks,
} from "./draft-makers.ts";
import { type Draft, noDraft, touchedIn } from "./draft-records.ts";

const maker = (changedByUser: boolean): Maker => ({
  madeBy: "Fictional Maker",
  madeAs: "Fictional Role",
  madeAt: new Date("2026-06-01T09:00:00.000Z"),
  editors: ["Fictional Maker"],
  fieldEditors: new Map(),
  fieldEditorIds: new Map(),
  editorIds: [],
  firstEditorId: null,
  needsOtherApprover: false,
  changedByUser,
});

describe("who may discard a draft", () => {
  it.each([
    [true, undefined],
    [false, "Only someone who changed this draft can discard it."],
  ])("is one who changed it: changed %s", (changed, refusal) => {
    expect(ownDiscardRefusal(changed)).toBe(refusal);
  });
});

describe("a draft's marks for the viewer", () => {
  it("mark it discardable for the viewer who changed it", () => {
    expect(ownMarks(maker(true))).toEqual({ discardable: true });
  });

  it("mark nothing for anyone else, nor for a draft Fathom made", () => {
    expect([ownMarks(maker(false)), ownMarks(undefined)]).toEqual([{}, {}]);
  });

  it("mark it discardable where the plan's rule lets the viewer discard it, though Fathom made it", () => {
    expect(viewerMarks(undefined, true)).toEqual({ discardable: true });
  });
});

describe("what a read of a draft says about it", () => {
  const waiting = { state: "waiting" as const, reason: null };
  const rejected = { state: "rejected" as const, reason: "Not this quarter" };

  it("names its state, who made it and the viewer's marks", () => {
    expect(draftStanding(waiting, maker(true))).toEqual({
      state: "waiting",
      madeBy: "Fictional Maker",
      madeAs: "Fictional Role",
      madeAt: "2026-06-01T09:00:00.000Z",
      editors: ["Fictional Maker"],
      discardable: true,
    });
  });

  it("names no maker for a draft Fathom made, nor marks for the viewer", () => {
    expect(draftStanding(waiting, undefined)).toEqual({
      state: "waiting",
      madeBy: null,
      madeAs: null,
      madeAt: null,
      editors: [],
    });
  });

  it("gives a rejection's reason", () => {
    expect(draftStanding(rejected, undefined).reason).toBe("Not this quarter");
  });

  const reasonless: [
    string,
    { state: "rejected"; reason: string | null },
    () => boolean,
  ][] = [
    ["a reader who may not see it", rejected, () => false],
    ["a rejection with none", { state: "rejected", reason: null }, () => true],
  ];

  it.each(reasonless)("gives no reason to %s", (_, draft, reasonShown) => {
    expect(draftStanding(draft, undefined, { reasonShown })).not.toHaveProperty(
      "reason",
    );
  });

  it("asks whether the reader may see the reason only of a rejection", () => {
    let asked = false;
    draftStanding(waiting, undefined, {
      reasonShown: () => {
        asked = true;
        return true;
      },
    });
    expect(asked).toBe(false);
  });

  it("judges each reason by the draft it was given for, the shared one apart from the viewer's own", () => {
    const shared: Draft = {
      action: "changed",
      fields: { name: "Fictional Shared" },
      state: "rejected",
      reason: "Not this quarter",
      sequence: 1,
    };
    const own: Draft = {
      ...shared,
      fields: { name: "Fictional Own" },
      reason: "Not this year",
      unpublished: true,
      shared,
    };
    const judged: Draft[] = [];
    const reasonShown = (draft: Draft) => {
      judged.push(draft);
      return true;
    };

    const { shared: sent } = sharedVersion(own, {
      before: undefined,
      fieldsIn: () => [],
      valuesOf: () => () => ({}),
      maker: undefined,
      reasonShown,
    });
    const standing = draftStanding(own, undefined, { reasonShown });

    expect(judged).toEqual([shared, own]);
    expect([sent?.reason, standing.reason]).toEqual([
      "Not this quarter",
      "Not this year",
    ]);
  });

  it("marks the viewer's own unpublished change", () => {
    expect(
      draftStanding({ ...waiting, unpublished: true }, undefined).unpublished,
    ).toBe(true);
  });

  it("marks nothing unpublished for a published draft", () => {
    expect(
      draftStanding({ ...waiting, unpublished: false }, undefined),
    ).not.toHaveProperty("unpublished");
  });

  it("takes the marks a kind's own rule gives in place of the shared one", () => {
    expect(
      draftStanding(waiting, maker(false), {
        marks: viewerMarks(maker(false), true),
      }).discardable,
    ).toBe(true);
  });
});

describe("the published draft beneath a private change, as a read sends it", () => {
  const live = { name: "Fictional Gadget", description: null };
  const published = (
    action: Draft["action"],
    fields: Draft["fields"],
  ): Draft => ({ action, fields, state: "waiting", reason: null, sequence: 1 });
  const over = (
    shared: Draft,
    action: Draft["action"],
    fields: Draft["fields"],
  ): Draft => ({ ...shared, action, fields, unpublished: true, shared });
  const sent = (draft: Draft) =>
    sharedVersion(draft, {
      before: live,
      fieldsIn: (judged) => touchedIn(live, judged),
      valuesOf: (fields) => (version) =>
        Object.fromEntries(
          // The fields are the record's own.
          // eslint-disable-next-line security/detect-object-injection
          fields.map((field) => [field, version[field] ?? null]),
        ),
      keyOf: (field) => `field-${field}`,
      maker: {
        ...maker(true),
        sharedFieldEditors: new Map([["description", "Fictional Editor"]]),
        published: {
          ...maker(false),
          madeBy: "Fictional Editor",
          editors: ["Fictional Lead", "Fictional Editor"],
        },
      },
    });

  it("names who made the published draft, not the private change's maker", () => {
    const shared = published("changed", { description: "Fictional waiting" });

    const out = sent(over(shared, "changed", { name: "Fictional Again" }));

    expect(out.shared).toMatchObject({
      madeBy: "Fictional Editor",
      madeAs: "Fictional Role",
      madeAt: "2026-06-01T09:00:00.000Z",
      editors: ["Fictional Lead", "Fictional Editor"],
    });
  });

  it("sends nothing, and asks no fields, for a draft over no published one", () => {
    const asked: (readonly Draft[])[] = [];

    const out = sharedVersion(published("changed", { name: "Fictional" }), {
      before: live,
      fieldsIn: (judged) => {
        asked.push(judged);
        return [];
      },
      valuesOf: () => () => ({}),
      maker: undefined,
    });

    expect([out, asked]).toEqual([{}, []]);
  });

  it("sends a field the private change sets back to live with the published draft's value", () => {
    const shared = published("changed", {
      name: "Fictional Renamed",
      description: "Fictional waiting",
    });

    const out = sent(over(shared, "changed", { name: "Fictional Again" }));

    expect(out.shared).toMatchObject({
      changed: ["field-name", "field-description"],
      fields: { name: "Fictional Renamed", description: "Fictional waiting" },
      changedBy: {
        "field-name": null,
        "field-description": "Fictional Editor",
      },
    });
  });

  it("sends the published change's field filled from empty beneath a private removal", () => {
    const shared = published("changed", { description: "Fictional waiting" });

    const out = sent(over(shared, "deleted", {}));

    expect(out.shared).toMatchObject({
      action: "changed",
      changed: ["field-name", "field-description"],
      fields: { description: "Fictional waiting" },
    });
  });

  it("sends the published addition's field a private addition clears", () => {
    const shared = published("created", {
      name: "Fictional New",
      description: "Fictional waiting",
    });

    const out = sent(
      over(shared, "created", { name: "Fictional New", description: null }),
    );

    expect(out.shared).toMatchObject({
      changed: ["field-name", "field-description"],
      fields: { description: "Fictional waiting" },
    });
  });

  it("sends the published addition's own fields beneath a taking back", () => {
    const shared = published("created", {
      name: "Fictional New",
      description: null,
    });

    const out = sent(over(shared, noDraft.action, noDraft.fields));

    expect(out).toMatchObject({
      shared: { action: "created", changed: ["field-name"] },
      takesBack: true,
    });
  });
});

describe("who last changed each field of a draft", () => {
  const editing: Maker = {
    ...maker(true),
    fieldEditors: new Map([["positionId", "Fictional Editor"]]),
    fieldEditorIds: new Map(),
    editorIds: [],
    firstEditorId: null,
  };

  it("names each field's last editor, or none, by the field's own name", () => {
    expect(fieldEditorsOf(editing, ["positionId", "siteId"])).toEqual({
      positionId: "Fictional Editor",
      siteId: null,
    });
  });

  it("names each by the name the reader knows it by", () => {
    expect(
      fieldEditorsOf(editing, ["positionId"], (field) => `${field}Shown`),
    ).toEqual({ positionIdShown: "Fictional Editor" });
  });

  it("names nobody for a draft Fathom made", () => {
    expect(fieldEditorsOf(undefined, ["positionId"])).toEqual({
      positionId: null,
    });
  });
});

describe("the makers of a draft", () => {
  const made = (
    id: number,
    makerId: string,
    kind: string,
    field: string,
    draft = true,
  ): MakerRow => ({
    id,
    takesBack: null,
    undidMadeAtMicros: null,
    changeSetId: String(id),
    undoes: null,
    recordType: "person",
    recordId: "r1",
    field,
    tier: field === "secret" ? "confidential" : "general",
    draft,
    kind,
    keepsDraft: false,
    unpublished: false,
    open: false,
    madeBy: makerId,
    madeAs: null,
    makerId,
    madeAt: new Date(0),
    madeAtMicros: id,
    publishedAtMicros: id,
  });

  it("leave out whoever changed only links to people the reader doesn't see", () => {
    // Given Ana's change to a field, then Ben's linking only someone hidden in it
    const rows = [
      made(1, "Ana", "edit", "contact"),
      made(2, "Ben", "edit", "contact"),
    ];

    // Then Ana alone is named
    const viewer = { userId: "Eve", approvesOwn: false };
    const unseen = new Set([2]);
    const maker = makersOf(rows, new Set(), viewer, () => true, unseen).get(
      "r1",
    );
    expect(maker?.editors).toEqual(["Ana"]);
    expect(maker?.fieldEditors).toEqual(new Map([["contact", "Ana"]]));
  });

  it("start again after an approval of fields the reader doesn't see", () => {
    // Given Dan's change, then an approval only of a field the reader doesn't see
    const rows = [
      made(1, "dan", "edit", "name"),
      made(2, "ann", "approval", "secret", false),
    ];

    // When a reader who doesn't see it reads the makers
    const makers = makersOf(
      rows,
      new Set(),
      { userId: "uma", approvesOwn: false },
      (field) => field !== "secret",
    );

    // Then Dan is no longer one
    expect(makers.get("r1")).toBeUndefined();
  });

  it("name the viewer as making their own private discard of a published draft, which they may discard", () => {
    // Given Dan's published change, then Uma's private discard of it
    const rows = [
      made(1, "dan", "edit", "name"),
      {
        ...made(2, "uma", "discard", "name", false),
        unpublished: true,
        open: true,
        publishedAtMicros: null,
      },
    ];

    // When Uma reads the makers of her own change
    const maker = makersOf(
      rows,
      new Set(["r1"]),
      { userId: "uma", approvesOwn: false },
      () => true,
    ).get("r1");

    // Then she made it, and changed it herself
    expect(maker?.madeBy).toBe("uma");
    expect(maker?.editors).toEqual(["uma"]);
    expect(maker?.editorIds).toEqual(["uma"]);
    expect(maker?.firstEditorId).toBe("uma");
    expect(maker?.fieldEditorIds.size).toBe(0);
    expect(maker?.changedByUser).toBe(true);
  });

  describe("needing another approver, for a viewer who doesn't approve their own", () => {
    const privately = (id: number, kind = "edit", draft = true): MakerRow => ({
      ...made(id, "uma", kind, "name", draft),
      unpublished: true,
      open: true,
      publishedAtMicros: null,
    });
    const needsOther = (rows: MakerRow[], approvesOwn = false) =>
      makersOf(
        rows,
        new Set(["r1"]),
        { userId: "uma", approvesOwn },
        () => true,
      ).get("r1")?.needsOtherApprover;
    const dans = made(1, "dan", "edit", "name");
    const umas = made(2, "uma", "edit", "contact");

    it.each([
      ["a private change over another's draft", [dans, privately(3)], false],
      ["a private change over nothing", [privately(3)], false],
      ["a part of the submitted draft", [dans, umas], true],
      [
        "a part of it and a private change over it",
        [dans, umas, privately(3)],
        true,
      ],
      [
        "a private discard of another's draft",
        [dans, privately(3, "discard", false)],
        false,
      ],
      [
        "a part of it and a private discard of it",
        [dans, umas, privately(3, "discard", false)],
        true,
      ],
    ])("counts only what they submitted: %s", (_, rows, needed) => {
      expect(needsOther(rows)).toBe(needed);
    });

    it("is never asked of one who approves their own", () => {
      expect(needsOther([dans, umas, privately(3)], true)).toBe(false);
    });
  });
});
