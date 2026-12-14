// SPDX-License-Identifier: Apache-2.0

// Unit tests for which classes of a column a role must see to be shown it: live, as drafted, and as
// the submitted draft a private change stands over makes it.

import type { Permission } from "@fathom/shared";
import { describe, expect, it } from "vitest";
import { actorWith } from "../access.ts";
import {
  type ColumnsState,
  emptyColumns,
  seesColumnIn,
  seesSubmittedDraftOf,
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
    expect(seesSubmittedDraftOf(stricter, personal, id)).toBe(false);
    expect(seesColumnIn(stricter, personal, id)).toBe(false);
  });

  it("leaves the column to a role that sees the submitted draft's class", () => {
    expect(seesSubmittedDraftOf(stricter, confidential, id)).toBe(true);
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
    expect(seesSubmittedDraftOf(removed, reader([]), id)).toBe(true);
    expect(seesColumnIn(removed, reader([]), id)).toBe(true);
  });

  it("counts for nothing where there is none", () => {
    const own: ColumnsState = {
      ...emptyColumns(emptyLists()),
      fieldDrafts: new Map([[id, draft("created", note("general"))]]),
    };

    expect(seesSubmittedDraftOf(own, reader([]), id)).toBe(true);
  });

  it("counts for nothing on a table whose columns are all General", () => {
    const features = overSubmitted(
      draft("created", note("confidential", "features")),
      note("general", "features"),
    );

    expect(seesSubmittedDraftOf(features, personal, id)).toBe(true);
  });
});
