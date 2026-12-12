// SPDX-License-Identifier: Apache-2.0

// Unit tests for what a page says about the rows a role can't see.

import { describe, expect, it } from "vitest";
import { hiddenRowWords } from "./hidden-rows.ts";

describe("hiddenRowWords", () => {
  it("says how many rows are hidden, in the count, its tip, Metrics and the Export menu", () => {
    expect(hiddenRowWords(5)).toEqual({
      count: "(5 hidden)",
      tip: "5 rows are hidden.",
      notCounted: "5 hidden rows aren't counted.",
      notExported: "5 hidden rows aren't exported.",
    });
  });

  it("says one hidden row in the singular", () => {
    expect(hiddenRowWords(1)).toEqual({
      count: "(1 hidden)",
      tip: "1 row is hidden.",
      notCounted: "1 hidden row isn't counted.",
      notExported: "1 hidden row isn't exported.",
    });
  });

  it("groups a large number's thousands, as other counts do", () => {
    expect(hiddenRowWords(1200)?.count).toBe("(1,200 hidden)");
  });

  it("says nothing where none is hidden", () => {
    expect([hiddenRowWords(0), hiddenRowWords(undefined)]).toEqual([
      undefined,
      undefined,
    ]);
  });
});
