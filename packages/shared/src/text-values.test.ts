// SPDX-License-Identifier: Apache-2.0

// Tests for the values text columns hold.

import { describe, expect, it } from "vitest";
import { plainTextNeeded } from "./text.ts";
import {
  fitsTextColumn,
  textLimit,
  textRefusal,
  textValueSchema,
} from "./text-values.ts";

// Built from its code point, so the test's own source holds no mark that changes direction.
const rightToLeftOverride = String.fromCodePoint(0x202e);

describe("a text column's value", () => {
  it("holds up to 200 characters", () => {
    expect(textLimit).toBe(200);
    expect(textRefusal("Desk", "x".repeat(200))).toBeUndefined();
    expect(fitsTextColumn("x".repeat(200))).toBe(true);
    expect(textRefusal("Desk", "x".repeat(201))).toBe(
      "Desk is too long. Use 200 characters or fewer.",
    );
    expect(fitsTextColumn("x".repeat(201))).toBe(false);
  });

  it("is refused on several lines", () => {
    expect(textRefusal("Desk", "North\nwing")).toBe("Desk: use one line.");
  });

  it("refuses characters that aren't plain text, as every plain text field does", () => {
    expect(textRefusal("Desk", "North\twing")).toBe(plainTextNeeded);
    expect(textRefusal("Desk", `North${rightToLeftOverride}wing`)).toBe(
      plainTextNeeded,
    );
  });

  it("is asked for trimmed, with its line breaks made alike, and empty as none", () => {
    expect(textValueSchema.parse("  North\r\nwing\r ")).toBe("North\nwing");
    expect(textValueSchema.parse("   ")).toBeNull();
    expect(textValueSchema.parse(null)).toBeNull();
  });
});
