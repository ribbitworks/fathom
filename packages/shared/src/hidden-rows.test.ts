// SPDX-License-Identifier: Apache-2.0

// Tests for the count of rows a role can't see, as a table's read sends it.

import { describe, expect, it } from "vitest";
import { z } from "zod";
import { hiddenRowsOf, hiddenRowsShape } from "./hidden-rows.ts";

describe("hidden rows", () => {
  it("sends how many are hidden, and nothing when none is", () => {
    expect([hiddenRowsOf(5), hiddenRowsOf(0)]).toEqual([{ hiddenRows: 5 }, {}]);
  });

  it("accepts a whole count above none, or none at all", () => {
    const read = z.object(hiddenRowsShape);
    expect(
      [{ hiddenRows: 1 }, {}, { hiddenRows: 0 }, { hiddenRows: 1.5 }].map(
        (sent) => read.safeParse(sent).success,
      ),
    ).toEqual([true, true, false, false]);
  });
});
