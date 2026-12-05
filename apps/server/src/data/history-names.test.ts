// SPDX-License-Identifier: Apache-2.0

// Tests for what the change history names a changed value of a kind the reader can't read, and the
// files a change added and removed.

import { defaultClasses, type Permission } from "@fathom/shared";
import { describe, expect, it } from "vitest";
import type { StoredChange } from "./changes.ts";
import { filesMark, unseenValueName } from "./history-names.ts";

const row = (recordType: string, field: string) =>
  ({ recordType, field }) as StoredChange;

describe("a changed value the reader can't read", () => {
  it.each<[string, string, string, Permission[], string | undefined]>([
    [
      "a project's features",
      "project",
      "featureIds",
      ["plan:view"],
      "A feature",
    ],
    [
      "a proposal's removal reasons",
      "proposal",
      "removalReasons",
      ["plan:view"],
      "A feature",
    ],
    [
      "a feature's customers",
      "feature",
      "customerIds",
      ["features:view"],
      "A customer",
    ],
    [
      "a project's features, to a role that reads features",
      "project",
      "featureIds",
      ["plan:view", "features:view"],
      undefined,
    ],
    [
      "a field that names no record",
      "project",
      "name",
      ["plan:view"],
      undefined,
    ],
  ])(
    "names %s as the reader may read it",
    (_, type, field, permissions, named) => {
      expect(
        unseenValueName(row(type, field), {
          permissions,
          dataClasses: defaultClasses,
        }),
      ).toBe(named);
    },
  );
});

describe("the files a change added and removed", () => {
  const survey = {
    id: "0b4c1f2e-7d1a-4e3b-9c5d-6f7a8b9c0d1e",
    name: "Survey.pdf",
    type: "pdf",
    size: 1024,
  };
  const changed = (field: string, oldValue: unknown, newValue: unknown) =>
    ({ field, oldValue, newValue }) as StoredChange;

  it.each([
    ["added to an empty cell", null, { files: [survey] }, ["Survey.pdf"], []],
    ["all removed", { files: [survey] }, null, [], ["Survey.pdf"]],
  ])("names files %s", (_case, oldValue, newValue, added, removed) => {
    expect(filesMark(changed("value:c1", oldValue, newValue))).toEqual({
      files: { added, removed },
    });
  });

  it.each([
    ["a column's other values", "value:c1", "North", "South"],
    ["a record's own details", "name", { files: [survey] }, null],
  ])("marks nothing for %s", (_case, field, oldValue, newValue) => {
    expect(filesMark(changed(field, oldValue, newValue))).toEqual({});
  });
});
