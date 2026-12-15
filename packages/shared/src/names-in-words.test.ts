// SPDX-License-Identifier: Apache-2.0

// Tests for marking names in a sentence and finding them again.

import { describe, expect, it } from "vitest";
import { named, namesIn } from "./names-in-words.ts";

const [opens, closes] = named("");
const rightToLeft = String.fromCodePoint(0x20_2e);

describe("names in words", () => {
  it("finds each name marked, with the words around it", () => {
    const words = `${named("Chase by")} uses ${named("Raised")}.`;
    expect(namesIn(words)).toEqual([
      { name: "Chase by" },
      " uses ",
      { name: "Raised" },
      ".",
    ]);
  });

  it("leaves words with no names as they are", () => {
    expect(namesIn("A draft here was removed.")).toEqual([
      "A draft here was removed.",
    ]);
    expect(namesIn("")).toEqual([]);
  });

  it("drops a mark without its pair, and a name that is empty", () => {
    expect(
      namesIn(`Chase by${String(closes)} uses ${String(opens)}Raised`),
    ).toEqual(["Chase by uses Raised"]);
    expect(
      namesIn(`A ${String(opens)}${String(opens)}B${String(closes)} C`),
    ).toEqual(["A ", { name: "B" }, " C"]);
    expect(namesIn(`A ${named("")} B`)).toEqual(["A  B"]);
  });

  it("keeps a name's own marks, or those turning text around, out of it", () => {
    expect(namesIn(named(`Odd${String(closes)} name${rightToLeft}`))).toEqual([
      { name: "Odd name" },
    ]);
    expect(namesIn(named(12))).toEqual([{ name: "12" }]);
  });
});
