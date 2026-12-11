// SPDX-License-Identifier: Apache-2.0

// Unit tests for whom a rejected draft goes back to: each of its makers, with the fields they last
// changed, or whoever added or removed it.

import { describe, expect, it } from "vitest";
import type { Maker } from "./draft-makers.ts";
import { published } from "./test-private-changes.ts";
import { givenBackTo } from "./rejected-drafts.ts";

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
