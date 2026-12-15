// SPDX-License-Identifier: Apache-2.0

// Tests for marking names in a sentence and finding them again.

import { describe, expect, it } from "vitest";
import { named, namesIn } from "./names-in-words.ts";

const opens = String.fromCodePoint(0x20_68);
const closes = String.fromCodePoint(0x20_69);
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

  it("marks a name with Unicode's isolates", () => {
    expect(named("Raised")).toBe(`${opens}Raised${closes}`);
  });

  it("leaves words with no names as they are, line breaks included", () => {
    expect(namesIn("One line.\nAnother.")).toEqual(["One line.\nAnother."]);
    expect(namesIn("A draft here was removed.")).toEqual([
      "A draft here was removed.",
    ]);
    expect(namesIn("")).toEqual([]);
  });

  it("drops a mark without its pair, and a name that is empty", () => {
    expect(namesIn(`Chase by${closes} uses ${opens}Raised`)).toEqual([
      "Chase by uses Raised",
    ]);
    expect(namesIn(`A ${opens}${opens}B${closes} C`)).toEqual([
      "A ",
      { name: "B" },
      " C",
    ]);
    expect(namesIn(`A ${named("")} B`)).toEqual(["A  B"]);
  });

  it("keeps a name's own marks, or those turning text around, out of it", () => {
    expect(namesIn(named(`Odd${closes} name${rightToLeft}`))).toEqual([
      { name: "Odd name" },
    ]);
    expect(namesIn(named(12))).toEqual([{ name: "12" }]);
  });
});
