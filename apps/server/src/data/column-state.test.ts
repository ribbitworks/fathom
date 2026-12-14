// SPDX-License-Identifier: Apache-2.0

// Unit tests for which classes of a column a role must see to be shown it, refused it as though it
// weren't there, or told of a change to it by name: live, as drafted, and as the submitted draft a
// private change stands over makes it.

import type { Permission } from "@fathom/shared";
import { describe, expect, it } from "vitest";
import { actorWith } from "../access.ts";
import {
  columnChangeTier,
  columnTierIn,
  type ColumnsState,
  emptyColumns,
  seesColumnIn,
} from "./column-state.ts";
import type { Draft, Recorded } from "./draft-records.ts";
import { emptyLists } from "./list-state.ts";

const id = "column-1";

const note = (visibility: string, tableName = "people"): Recorded => ({
  tableName,
  name: "Fictional Note",
  type: "note",
  listId: null,
  visibility,
  linkedTable: null,
  multiple: false,
  required: false,
  unit: null,
  calculation: null,
  lookupVia: null,
  lookupShows: null,
  dated: false,
});

const draft = (
  action: Draft["action"],
  fields: Recorded,
  shared?: Draft,
): Draft => ({
  action,
  fields,
  state: "waiting",
  reason: null,
  sequence: 1,
  ...(shared === undefined ? {} : { unpublished: true, shared }),
});

// A column only drafted to be added, changed privately over the submitted draft given.
const overSubmitted = (
  submitted: Draft,
  own = note("general"),
): ColumnsState => ({
  ...emptyColumns(emptyLists()),
  fieldDrafts: new Map([[id, draft("created", own, submitted)]]),
});

const reader = (permissions: readonly Permission[]) =>
  actorWith(
    { id: "user-1", name: "Fictional Reader", email: "reader@example.test" },
    ["people:view", ...permissions],
  );
const personal = reader(["personal:view"]);
const confidential = reader(["personal:view", "confidential:view"]);

describe("the submitted draft under a private change to a column", () => {
  const stricter = overSubmitted(draft("created", note("confidential")));

  it("hides the column from a role that doesn't see the submitted draft's class", () => {
    expect(seesColumnIn(stricter, personal, id)).toBe(false);
  });

  it("leaves the column to a role that sees the submitted draft's class", () => {
    expect(seesColumnIn(stricter, confidential, id)).toBe(true);
  });

  it("counts for nothing where it is a removal, which has no class", () => {
    // Given a live column whose submitted draft removes it
    const live = note("general");
    const removed: ColumnsState = {
      ...emptyColumns(emptyLists()),
      fields: new Map([[id, live]]),
      fieldDrafts: new Map([
        [id, draft("changed", live, draft("deleted", live))],
      ]),
    };

    // Then a role that sees no class beyond General still sees the column
    expect(seesColumnIn(removed, reader([]), id)).toBe(true);
  });

  it("counts for nothing where there is none", () => {
    const own: ColumnsState = {
      ...emptyColumns(emptyLists()),
      fieldDrafts: new Map([[id, draft("created", note("general"))]]),
    };

    expect(seesColumnIn(own, reader([]), id)).toBe(true);
  });

  it("counts for nothing on a table whose columns are all General", () => {
    const features = overSubmitted(
      draft("created", note("confidential", "features")),
      note("general", "features"),
    );

    expect(seesColumnIn(features, personal, id)).toBe(true);
  });
});

describe("a live column", () => {
  const changed = (live: Recorded, own: Recorded): ColumnsState => ({
    ...emptyColumns(emptyLists()),
    fields: new Map([[id, live]]),
    fieldDrafts: new Map([[id, draft("changed", own)]]),
  });

  it("is hidden from a role that doesn't see its live class, whatever a draft makes it", () => {
    expect(
      seesColumnIn(
        changed(note("confidential"), note("general")),
        personal,
        id,
      ),
    ).toBe(false);
  });

  it("is hidden from a role that doesn't see the class a draft gives it", () => {
    expect(
      seesColumnIn(
        changed(note("general"), note("confidential")),
        personal,
        id,
      ),
    ).toBe(false);
  });

  it("is seen by a role that sees its live and drafted classes", () => {
    expect(
      seesColumnIn(
        changed(note("confidential"), note("general")),
        confidential,
        id,
      ),
    ).toBe(true);
  });
});

describe("columnChangeTier", () => {
  const none = emptyColumns(emptyLists());

  it("is the strictest of the column's classes across the versions given", () => {
    expect(
      columnChangeTier(none, [note("confidential"), note("general")]),
    ).toBe("confidential");
    expect(columnChangeTier(none, [undefined, note("personal")])).toBe(
      "personal",
    );
  });

  it("is General on a table whose columns are all General, whatever list it draws on", () => {
    const onUnknownList = {
      ...note("general", "features"),
      type: "choice",
      listId: "list-drafted-since",
      visibility: null,
    };

    expect(columnChangeTier(none, [undefined, onUnknownList])).toBe("general");
  });

  it("is the class of the list a column draws on", () => {
    // Given a Confidential list, and a column drawing on it, then on none
    const lists = emptyLists();
    lists.lists.set("list-1", {
      name: "Fictional List",
      visibility: "confidential",
    });
    const onList = {
      ...note("general"),
      type: "choice",
      listId: "list-1",
      visibility: null,
    };

    expect(
      columnChangeTier(emptyColumns(lists), [onList, note("general")]),
    ).toBe("confidential");
  });
});

describe("columnTierIn", () => {
  // A General and a Confidential list, and by default a live People column on the General one
  const lists = emptyLists();
  lists.lists.set("general", {
    name: "Fictional General",
    visibility: "general",
  });
  lists.lists.set("secret", {
    name: "Fictional Secret",
    visibility: "confidential",
  });
  const onList = (listId: string, tableName = "people"): Recorded => ({
    ...note("general", tableName),
    type: "choice",
    listId,
    visibility: null,
  });
  const live = (
    fieldDraft?: Draft,
    field = onList("general"),
  ): ColumnsState => ({
    ...emptyColumns(lists),
    fields: new Map([["column-1", field]]),
    fieldDrafts: new Map(
      fieldDraft === undefined ? [] : [["column-1", fieldDraft]],
    ),
  });

  it("is the live class of a column with no draft", () => {
    expect(columnTierIn(live(), "column-1")).toBe("general");
  });

  it("is the stricter class a draft gives a live column", () => {
    expect(
      columnTierIn(live(draft("changed", onList("secret"))), "column-1"),
    ).toBe("confidential");
  });

  it("is the live class of a column drafted to be removed", () => {
    expect(
      columnTierIn(live(draft("deleted", onList("general"))), "column-1"),
    ).toBe("general");
  });

  it("is the stricter live class of a column a draft would make less strict", () => {
    expect(
      columnTierIn(
        live(draft("changed", onList("general")), onList("secret")),
        "column-1",
      ),
    ).toBe("confidential");
  });

  it("is General on a table whose columns are all General", () => {
    expect(
      columnTierIn(
        live(
          draft("changed", onList("secret", "features")),
          onList("secret", "features"),
        ),
        "column-1",
      ),
    ).toBe("general");
  });
});
