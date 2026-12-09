// SPDX-License-Identifier: Apache-2.0

// Tests for values made once for each set of records.

import { describe, expect, it } from "vitest";
import { madeOnce } from "./made-once.ts";

describe("a value made once", () => {
  const records = [{ id: "r1" }];

  it("is made again only when the records or what it is made by change", () => {
    // Given a maker that counts what it makes
    let makes = 0;
    const made = madeOnce<number>();
    const make = () => ++makes;
    const day = "2027-03-01";

    // When it is asked for the same, then for another day, then for other records
    const first = made(records, [day], make);
    const again = made(records, [day], make);
    const nextDay = made(records, ["2027-03-02"], make);
    const fewer = made(records, [], make);
    const others = made([{ id: "r2" }], ["2027-03-02"], make);

    // Then each change makes it again, and nothing else does
    expect([first, again, nextDay, fewer, others]).toEqual([1, 1, 2, 3, 4]);
  });
});
