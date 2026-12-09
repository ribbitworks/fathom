// SPDX-License-Identifier: Apache-2.0

// Tests for finding records' keys, and links to them, in a note's or message's words.

import { describe, expect, it } from "vitest";
import {
  fathomLinkKey,
  joinsKeyMark,
  keyOfWord,
  keysInText,
  withKeysWritten,
} from "./keys-in-text.ts";
import { recordKey } from "./record-keys.ts";

const origin = "https://fathom.example.com";

// Each key found, with the words it was found in.
const found = (text: string) =>
  keysInText(text, origin).map(({ key, start, end }) => [
    recordKey(key),
    text.slice(start, end),
  ]);

describe("keys in words", () => {
  it("finds a key with its place in the words", () => {
    expect(keysInText("See #FEATURE-9 first", origin)).toEqual([
      { key: { kind: "feature", keyNumber: 9 }, start: 4, end: 14 },
    ]);
  });

  it("finds a key typed in lower case", () => {
    expect(found("ask #feature-9")).toEqual([["FEATURE-9", "#feature-9"]]);
  });

  it("finds several keys in order, one starting a line", () => {
    expect(found("#PROJECT-2 needs #FEATURE-9\nand #HIRE-3")).toEqual([
      ["PROJECT-2", "#PROJECT-2"],
      ["FEATURE-9", "#FEATURE-9"],
      ["HIRE-3", "#HIRE-3"],
    ]);
  });

  it.each([".", ",", "?", ")", ":", ";", "!"])(
    "finds a key ending a sentence with %j",
    (mark) => {
      expect(found(`It ships in #RELEASE-4${mark}`)).toEqual([
        ["RELEASE-4", "#RELEASE-4"],
      ]);
    },
  );

  it.each([
    "abc#FEATURE-9",
    "#FEATURE-9abc",
    "#FEATURE-9_1",
    "#FEATURE-9-2",
    "example.com/#FEATURE-9",
    "##FEATURE-9",
  ])("finds nothing inside other words: %j", (text) => {
    expect(found(text)).toEqual([]);
  });

  it.each([
    "FEATURE-9",
    "#FOO-1",
    "#FEATURE-0",
    "#FEATURE-09",
    "#FEATURE-2147483648",
    "#ROW-0O1I",
  ])("finds nothing that isn't a key: %j", (text) => {
    expect(found(text)).toEqual([]);
  });

  it("finds a private page's and a row's key, in any letter case", () => {
    expect(found("#PAGE-4X9T and #row-4x9tk")).toEqual([
      ["PAGE-4X9T", "#PAGE-4X9T"],
      ["ROW-4X9TK", "#row-4x9tk"],
    ]);
  });
});

describe("links to records in words", () => {
  it("finds a Fathom link, ending a sentence or not", () => {
    expect(
      found(`Open ${origin}/go/feature/9. Then ${origin}/go/ROW-4X9T now`),
    ).toEqual([
      ["FEATURE-9", `${origin}/go/feature/9`],
      ["ROW-4X9T", `${origin}/go/ROW-4X9T`],
    ]);
  });

  it("reads an address holding a long run of marks in time linear in its length", () => {
    const marks = "!".repeat(100_000);
    const started = performance.now();
    expect(
      found(`${origin}/go/feature/9${marks}a ${origin}/go/feature/8${marks}`),
    ).toEqual([["FEATURE-8", `${origin}/go/feature/8`]]);
    expect(performance.now() - started).toBeLessThan(500);
  });

  it("finds a key before an address and after it", () => {
    expect(found("#FEATURE-1 https://example.com/a #FEATURE-2")).toEqual([
      ["FEATURE-1", "#FEATURE-1"],
      ["FEATURE-2", "#FEATURE-2"],
    ]);
  });

  it("finds a link's path on its own", () => {
    expect(found("see /go/project/2")).toEqual([
      ["PROJECT-2", "/go/project/2"],
    ]);
  });

  it.each([
    "https://elsewhere.example.com/go/feature/9",
    `${origin}/go/feature/abc`,
    `${origin}/go/feature/9?view=board`,
    `${origin}/go/feature/9#notes`,
    `${origin}/features`,
    "a/go/feature/9",
    "https://elsewhere.example.com/?about=#FEATURE-9",
  ])("finds no record in another address: %j", (text) => {
    expect(found(text)).toEqual([]);
  });
});

describe("the record a link names", () => {
  it.each([
    [`${origin}/go/feature/9`, "FEATURE-9"],
    ["/go/hire/3", "HIRE-3"],
    [`${origin}/go/PAGE-4X9T`, "PAGE-4X9T"],
  ])("is found in %j", (address, key) => {
    const named = fathomLinkKey(address, origin);
    expect(named === undefined ? undefined : recordKey(named)).toBe(key);
  });

  it.each([
    "https://elsewhere.example.com/go/feature/9",
    `${origin}/go/feature/9/more`,
    `${origin}/go/`,
    `${origin}/go`,
    "http://",
    "not a link at all",
  ])("is none in %j", (address) => {
    expect(fathomLinkKey(address, origin)).toBeUndefined();
  });
});

describe("a # joined to the words before it", () => {
  it.each(["C", "page9", "a_", "path/", "#", "&"])(
    "is joined after %j",
    (before) => {
      expect(joinsKeyMark(before)).toBe(true);
    },
  );

  it.each(["", "See ", "(", "，"])("starts a key after %j", (before) => {
    expect(joinsKeyMark(before)).toBe(false);
  });
});

describe("writing keys as a note keeps them", () => {
  it("writes a pasted Fathom link, and a key in lower case, as the key", () => {
    expect(
      withKeysWritten(`See ${origin}/go/feature/9. And #hire-3, too`, origin),
    ).toBe("See #FEATURE-9. And #HIRE-3, too");
  });

  it("leaves words with no key or Fathom link as they are", () => {
    const words = "See https://elsewhere.example.com/go/feature/9 and TEAM-2";
    expect(withKeysWritten(words, origin)).toBe(words);
  });

  it.each([
    ["#feature-9", "#FEATURE-9"],
    [`${origin}/go/feature/9`, "#FEATURE-9"],
    ["#page-4x9t", "#PAGE-4X9T"],
  ])("makes the word %j the key %j", (word, key) => {
    expect(keyOfWord(word, origin)).toBe(key);
  });

  it.each(["#feature-9.", "x#feature-9", "FEATURE-9", "#feature-0", "words"])(
    "makes no key of the word %j",
    (word) => {
      expect(keyOfWord(word, origin)).toBeUndefined();
    },
  );
});
