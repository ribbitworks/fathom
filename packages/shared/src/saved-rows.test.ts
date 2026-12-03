// SPDX-License-Identifier: Apache-2.0

// Unit tests for the rows a save answers with: those saved, those showing one of them, and those
// saved that the table no longer shows; and merging them into the table a page shows.

import { describe, expect, it } from "vitest";
import { mergeRows, rowsTouched } from "./saved-rows.ts";

interface Row {
  id: string;
  manager?: { id: string } | null;
}

const managerOf = (row: Row) => (row.manager ? [row.manager.id] : []);

const table: Row[] = [
  { id: "ana" },
  { id: "ben", manager: { id: "ana" } },
  { id: "cal", manager: { id: "ben" } },
  { id: "hire", manager: { id: "ana" } },
  { id: "dee", manager: null },
];

describe("the rows a save touched", () => {
  it("answers with the rows saved, in the table's order", () => {
    expect(rowsTouched(table, ["dee", "cal"], managerOf)).toEqual({
      changed: [table[2], table[4]],
      gone: [],
    });
  });

  it("answers with the rows showing a row saved, such as those reporting to a renamed manager", () => {
    expect(
      rowsTouched(table, ["ana"], managerOf).changed.map(({ id }) => id),
    ).toEqual(["ana", "ben", "hire"]);
  });

  it("reaches only the rows that show one saved, not theirs in turn", () => {
    expect(
      rowsTouched(table, ["ben"], managerOf).changed.map(({ id }) => id),
    ).toEqual(["ben", "cal"]);
  });

  it("names the rows saved that the table no longer shows as gone", () => {
    expect(rowsTouched(table, ["ana", "removed"], managerOf).gone).toEqual([
      "removed",
    ]);
  });

  it("names each row saved once, however often it is given", () => {
    expect(
      rowsTouched(table, ["dee", "gone", "dee", "gone"], managerOf),
    ).toEqual({ changed: [table[4]], gone: ["gone"] });
  });

  it("answers with nothing for nothing saved", () => {
    expect(rowsTouched(table, [], managerOf)).toEqual({
      changed: [],
      gone: [],
    });
  });
});

describe("merging the rows a save touched into the table shown", () => {
  const shown = [
    { id: "ana", name: "Ana" },
    { id: "ben", name: "Ben" },
    { id: "cal", name: "Cal" },
  ];

  it("replaces each row changed where it stands, keeping the rest and their order", () => {
    expect(
      mergeRows(shown, {
        changed: [{ id: "ben", name: "Benedict" }],
        gone: [],
      }),
    ).toEqual([
      { id: "ana", name: "Ana" },
      { id: "ben", name: "Benedict" },
      { id: "cal", name: "Cal" },
    ]);
  });

  it("adds a row the table didn't show at its end", () => {
    expect(
      mergeRows(shown, { changed: [{ id: "dee", name: "Dee" }], gone: [] }),
    ).toEqual([...shown, { id: "dee", name: "Dee" }]);
  });

  it("takes off each row gone", () => {
    expect(mergeRows(shown, { changed: [], gone: ["ana", "cal"] })).toEqual([
      { id: "ben", name: "Ben" },
    ]);
  });

  it("does all three at once, and leaves the table given alone", () => {
    const before = [...shown];
    expect(
      mergeRows(shown, {
        changed: [
          { id: "dee", name: "Dee" },
          { id: "cal", name: "Callum" },
        ],
        gone: ["ana"],
      }),
    ).toEqual([
      { id: "ben", name: "Ben" },
      { id: "cal", name: "Callum" },
      { id: "dee", name: "Dee" },
    ]);
    expect(shown).toEqual(before);
  });
});
