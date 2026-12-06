// SPDX-License-Identifier: Apache-2.0

// Tests for naming the table a column is on.

import { describe, expect, it } from "vitest";
import { columnTableOf } from "./column-tables.ts";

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
