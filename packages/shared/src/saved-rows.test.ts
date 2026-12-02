// SPDX-License-Identifier: Apache-2.0

// Unit tests for the rows a save answers with: those saved, those showing one of them, and those
// saved that the table no longer shows.

import { describe, expect, it } from "vitest";
import { rowsTouched } from "./saved-rows.ts";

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
