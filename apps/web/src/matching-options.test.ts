// SPDX-License-Identifier: Apache-2.0

// Tests for finding the options of a list that hold the words typed, and the order they're offered in.

import { describe, expect, it } from "vitest";
import { matchingGroups, matchingOptions } from "./matching-options.ts";

const asWritten = (option: { label: string; description?: string }) => option;

const ada = { label: "Ada Quill", description: "reports to Odile Brandt" };
const odile = { label: "Odile Brandt", description: "Director" };
const bram = { label: "Bram Oakes" };

describe("matchingOptions", () => {
  it.each([
    ["by name before those only described by it", "odile", [odile, ada]],
    ["by description alone", "director", [odile]],
    ["by words in both the name and the description", "ada odile", [ada]],
    ["in their own order where nothing is typed", "", [ada, odile, bram]],
    ["none where no option holds every word", "ada bram", []],
  ])("finds options %s", (_, typed, found) => {
    expect(matchingOptions([ada, odile, bram], typed, asWritten)).toEqual(
      found,
    );
  });
});

describe("matchingGroups", () => {
  const groups = [
    { group: "Features", items: [ada, bram] },
    { group: "Activities", items: [odile] },
  ];

  it.each([
    ["with a match on the name first", "odile", ["Activities", "Features"]],
    ["without those holding no match", "bram", ["Features"]],
    [
      "in their own order where nothing is typed",
      "",
      ["Features", "Activities"],
    ],
  ])("lists headings %s", (_, typed, headings) => {
    const found = matchingGroups(groups, typed, asWritten);

    expect(found.map(({ group }) => group)).toEqual(headings);
  });

  it("keeps only the options found under a heading", () => {
    expect(matchingGroups(groups, "bram", asWritten)).toEqual([
      { group: "Features", items: [bram] },
    ]);
  });
});
