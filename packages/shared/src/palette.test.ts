// SPDX-License-Identifier: Apache-2.0

// Tests for choosing a colour and the colour a record is shown in.

import { describe, expect, it } from "vitest";
import { colourChangeSchema, shownColourOf } from "./palette.ts";

describe("a colour chosen", () => {
  it("is one of the palette, or none", () => {
    expect(colourChangeSchema.parse({ colour: "teal" })).toEqual({
      colour: "teal",
    });
    expect(colourChangeSchema.parse({ colour: null })).toEqual({
      colour: null,
    });
    expect(colourChangeSchema.safeParse({ colour: "sea" }).success).toBe(false);
  });
});

describe("the colour a record is shown in", () => {
  it.each([
    ["its own over the one it takes", "teal", "grape", "teal"],
    ["the one it takes while it has none", null, "grape", "grape"],
    ["none when neither has one", null, null, null],
  ] as const)("is %s", (_, own, inherited, shown) => {
    expect(shownColourOf(own, inherited)).toBe(shown);
  });
});
