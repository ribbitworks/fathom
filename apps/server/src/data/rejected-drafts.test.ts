// SPDX-License-Identifier: Apache-2.0

// Unit tests for whom a rejected draft goes back to: each of its makers, with the fields they last
// changed, or whoever added or removed it.

import { describe, expect, it } from "vitest";
import type { Maker } from "./draft-makers.ts";
import { privateChange, published } from "./test-private-changes.ts";
import { givenBackTo, withGivenBack } from "./rejected-drafts.ts";

const maker = (
  fieldEditorIds: [string, string | null][],
  editorIds: (string | null)[],
  firstEditorId: string | null = editorIds[0] ?? null,
): Maker => ({
  madeBy: null,
  madeAs: null,
  madeAt: new Date(0),
  editors: [],
  fieldEditors: new Map(),
  fieldEditorIds: new Map(fieldEditorIds),
  editorIds,
  firstEditorId,
  needsOtherApprover: false,
  changedByUser: false,
});

describe("a rejected draft given back", () => {
  it("gives each maker the fields they last changed", () => {
    const draft = published({ site: "porto", name: "Kai", level: "L4" });
    expect(
      givenBackTo(
        draft,
        maker(
          [
            ["site", "ben"],
            ["name", "ana"],
            ["level", "ben"],
          ],
          ["ana", "ben"],
        ),
      ),
    ).toEqual(
      new Map([
        ["ben", { site: "porto", level: "L4" }],
        ["ana", { name: "Kai" }],
      ]),
    );
  });

  it("gives fields that change together, such as a manager and its day, to whichever of their makers changed one last", () => {
    const draft = published({ managerId: "m2", managerFrom: "2027-01-04" });
    expect(
      givenBackTo(
        draft,
        maker(
          [
            ["managerId", "ana"],
            ["managerFrom", "ben"],
          ],
          ["ana", "ben"],
        ),
        () => true,
        [["managerId", "managerFrom"]],
      ),
    ).toEqual(
      new Map([["ben", { managerId: "m2", managerFrom: "2027-01-04" }]]),
    );
  });

  it("gives each field to its own maker where no fields of the kind change together", () => {
    const draft = published({ managerId: "m2", managerFrom: "2027-01-04" });
    expect(
      givenBackTo(
        draft,
        maker(
          [
            ["managerId", "ana"],
            ["managerFrom", "ben"],
          ],
          ["ana", "ben"],
        ),
      ),
    ).toEqual(
      new Map([
        ["ana", { managerId: "m2" }],
        ["ben", { managerFrom: "2027-01-04" }],
      ]),
    );
  });

  it("passes over makers who can't have it back, such as a deactivated account", () => {
    const draft = published({ site: "porto", name: "Kai" });
    const made = maker(
      [
        ["site", "ben"],
        ["name", "ana"],
      ],
      ["ana", "ben"],
    );
    expect(givenBackTo(draft, made, (userId) => userId !== "ben")).toEqual(
      new Map([["ana", { site: "porto", name: "Kai" }]]),
    );
    expect(givenBackTo(draft, made, () => false)).toEqual(new Map());
    const added = { ...draft, action: "created" as const };
    expect(givenBackTo(added, made, (userId) => userId !== "ana")).toEqual(
      new Map([["ben", draft.fields]]),
    );
  });

  it("gives a field nobody is named for, such as one Fathom set, to whoever changed the draft last", () => {
    const draft = published({ site: "porto", name: "Kai" });
    expect(
      givenBackTo(draft, maker([["site", null]], ["ana", null, "ben"])),
    ).toEqual(new Map([["ben", { site: "porto", name: "Kai" }]]));
  });

  it("gives an addition whole to whoever added it, though another changed it since and again", () => {
    const added = { ...published({ name: "Kai" }), action: "created" as const };
    expect(
      givenBackTo(added, maker([["name", "ana"]], ["ben", "ana"], "ana")),
    ).toEqual(new Map([["ana", { name: "Kai" }]]));
  });

  it("gives an addition Fathom began to whoever changed it last", () => {
    const added = { ...published({ name: "Kai" }), action: "created" as const };
    expect(
      givenBackTo(added, maker([["name", "ana"]], [null, "ana"], null)),
    ).toEqual(new Map([["ana", { name: "Kai" }]]));
  });

  it("gives a removal whole to whoever removed it", () => {
    const removed = { ...published({}), action: "deleted" as const };
    expect(givenBackTo(removed, maker([], ["ana", "ben"]))).toEqual(
      new Map([["ben", {}]]),
    );
  });

  it("gives nothing back where no account made the draft", () => {
    expect(givenBackTo(published({ site: "porto" }), undefined)).toEqual(
      new Map(),
    );
    expect(
      givenBackTo(published({ site: "porto" }), maker([], [null])),
    ).toEqual(new Map());
  });
});

describe("a maker's own change once fields come back", () => {
  const kept = (
    action: string,
    fields: Record<string, unknown>,
    startedFrom: Record<string, unknown>,
  ) => privateChange(fields, startedFrom, action);

  it("is what comes back when they had none", () => {
    expect(withGivenBack("changed", { name: "Kai" }, undefined)).toEqual({
      action: "changed",
      fields: { name: "Kai" },
    });
  });

  it("keeps their later fields over what comes back", () => {
    expect(
      withGivenBack(
        "changed",
        { name: "Kai", site: "porto" },
        kept("changed", { name: "Kim", site: "lima" }, { name: "Kai" }),
      ),
    ).toEqual({ action: "changed", fields: { name: "Kim", site: "porto" } });
  });

  it("keeps a change of another action, one to an addition, or one holding its whole draft, as it is", () => {
    const removal = kept("deleted", {}, {});
    expect(withGivenBack("changed", { name: "Kai" }, removal)).toEqual({
      action: "deleted",
      fields: {},
    });
    const addition = kept("created", { name: "Kim" }, { name: "Kai" });
    expect(withGivenBack("created", { name: "Kai" }, addition)).toEqual({
      action: "created",
      fields: { name: "Kim" },
    });
    const whole = kept("changed", { name: "Kim" }, {});
    expect(withGivenBack("changed", { name: "Kai" }, whole)).toEqual({
      action: "changed",
      fields: { name: "Kim" },
    });
  });
});
