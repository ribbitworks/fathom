// SPDX-License-Identifier: Apache-2.0

// Tests for naming the table a column is on.

import { describe, expect, it } from "vitest";
import {
  addedColumnsRefusal,
  columnTableOf,
  mostAddedColumns,
  tooManyAddedColumns,
} from "./column-tables.ts";

describe("columnTableOf", () => {
  it("names the table a column is on, and People for one recorded before columns had tables", () => {
    expect(columnTableOf("features")).toBe("features");
    expect(columnTableOf("activities")).toBe("activities");
    expect(columnTableOf("people")).toBe("people");
    expect(columnTableOf(null)).toBe("people");
    expect(columnTableOf(undefined)).toBe("people");
  });

  it.each(["private", "planets"])(
    "refuses a column on %s rather than taking it for People",
    (tableName) => {
      expect(() => columnTableOf(tableName)).toThrow(
        "A column is on a table that takes no added columns",
      );
    },
  );
});

describe("addedColumnsRefusal", () => {
  it("caps each table's added columns at 100, named in its refusal", () => {
    expect(mostAddedColumns).toBe(100);
    expect(tooManyAddedColumns).toBe(
      "A table holds at most 100 added columns.",
    );
  });

  it.each([
    ["one more to a table a column short", 99, 1, undefined],
    ["one more to a full table", 100, 1, tooManyAddedColumns],
    ["none more to a full table", 100, 0, undefined],
    ["none more to a table past it", 101, 0, tooManyAddedColumns],
  ])("refuses %s only once past the cap", (_, held, adding, refusal) => {
    expect(addedColumnsRefusal(held, adding)).toBe(refusal);
  });
});
