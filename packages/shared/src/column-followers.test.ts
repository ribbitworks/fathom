// SPDX-License-Identifier: Apache-2.0

// Tests for the columns a column follows, how that is said, and which of several is named first.

import { describe, expect, it } from "vitest";
import { columnsFollowedBy, followsLine, leftMostOf } from "./calculations.ts";

describe("the columns a column follows", () => {
  it("are those its calculation works out from", () => {
    expect(
      columnsFollowedBy({
        calculation: {
          start: { column: "raised" },
          add: { length: { amount: 10, unit: "wd" } },
        },
        lookupVia: null,
        lookupShows: null,
      }),
    ).toEqual(["raised"]);
  });

  it("are a lookup's Record column and the column it shows", () => {
    expect(
      columnsFollowedBy({
        calculation: null,
        lookupVia: "site",
        lookupShows: "room",
      }),
    ).toEqual(["site", "room"]);
  });

  it("are none for a lookup with no column to show", () => {
    expect(columnsFollowedBy({ calculation: null, lookupVia: "site" })).toEqual(
      [],
    );
  });
});

describe("how a column says it follows another", () => {
  it("follows, for a lookup", () => {
    expect(followsLine({ name: "Desk", type: "lookup" }, "Site")).toBe(
      "Desk follows Site",
    );
  });

  it("works out from, for a calculated column", () => {
    expect(
      followsLine({ name: "Chase by", type: "calculated_date" }, "Raised"),
    ).toBe("Chase by works out from Raised");
  });
});

describe("the left-most of several columns", () => {
  const columns = [{ id: "a" }, { id: "b" }, { id: "c" }];

  it("goes by the table's order", () => {
    expect(leftMostOf(columns, ["c", "b", "a"])).toEqual({ id: "c" });
  });

  it("puts those the order doesn't name last, in the order given", () => {
    expect(leftMostOf(columns, ["b"])).toEqual({ id: "b" });
    expect(leftMostOf(columns, [])).toEqual({ id: "a" });
  });

  it("is none of none", () => {
    expect(leftMostOf<{ id: string }>([], ["a"])).toBe(undefined);
  });
});
