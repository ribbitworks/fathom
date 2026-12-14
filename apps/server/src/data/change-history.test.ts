// SPDX-License-Identifier: Apache-2.0

// Unit tests for how the change history shows changes given up on publishing.

import { describe, expect, it } from "vitest";
import { shownGivenUp } from "./change-history.ts";
import type { StoredChange } from "./changes.ts";

const givenUpSet = "10000000-0000-4000-8000-000000000001";
const editSet = "10000000-0000-4000-8000-000000000002";

const change = (
  id: number,
  changeSetId: string,
  action: StoredChange["action"],
  field: string,
  oldValue: unknown,
  newValue: unknown,
): { row: StoredChange; tier: "general" } => ({
  row: {
    id,
    changeSetId,
    recordType: "person",
    recordId: "person-1",
    action,
    field,
    tier: "general",
    oldValue,
    newValue,
    draft: true,
    keepsDraft: false,
    takesBackOwn: false,
    takesBack: null,
    peopleDays: null,
  },
  tier: "general",
});

const shown = (rows: ReturnType<typeof change>[]) =>
  shownGivenUp(rows, new Set([givenUpSet])).map(({ row }) => [
    row.id,
    row.field,
    row.oldValue,
    row.newValue,
  ]);

describe("changes given up on publishing, as the change history shows them", () => {
  it("shows changes not given up as they are", () => {
    expect(
      shown([change(1, editSet, "changed", "preferredName", "Ada", "Bo")]),
    ).toEqual([[1, "preferredName", "Ada", "Bo"]]);
  });

  it("shows each field given up once, from the user's value to the one kept last", () => {
    expect(
      shown([
        change(1, givenUpSet, "changed", "preferredName", "Mine", "Between"),
        change(2, givenUpSet, "changed", "preferredName", "Between", "Theirs"),
        change(3, givenUpSet, "changed", "site", "North", "South"),
      ]),
    ).toEqual([
      [1, "preferredName", "Mine", "Theirs"],
      [3, "site", "North", "South"],
    ]);
  });

  it("leaves out a whole record given up, which neither added nor removed it", () => {
    expect(
      shown([
        change(1, givenUpSet, "created", "preferredName", null, "Ada"),
        change(2, givenUpSet, "deleted", "preferredName", "Ada", null),
      ]),
    ).toEqual([]);
  });
});
