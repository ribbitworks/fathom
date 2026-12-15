// SPDX-License-Identifier: Apache-2.0

// Tests for marking names in a sentence and finding them again.

import { describe, expect, it } from "vitest";
import { named, nameMarks, namesIn, plainWords } from "./names-in-words.ts";

const { opens, closes } = nameMarks;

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

  it("drops a mark without its pair", () => {
    expect(namesIn(`Chase by${closes} uses ${opens}Raised`)).toEqual([
      "Chase by uses Raised",
    ]);
  });

  it("keeps a name's own marks from ending it early", () => {
    expect(namesIn(named(`Odd${closes} name`))).toEqual([{ name: "Odd name" }]);
  });

  it("reads the words plain", () => {
    expect(plainWords(`${named("Chase by")} uses ${named(12)}.`)).toBe(
      "Chase by uses 12.",
    );
  });
});
