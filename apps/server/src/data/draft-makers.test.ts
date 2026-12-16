// SPDX-License-Identifier: Apache-2.0

// Unit tests for who changed a draft, as the makers shown read it from its history.

import { describe, expect, it } from "vitest";
import { makersOf, type MakerRow } from "./draft-makers.ts";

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
