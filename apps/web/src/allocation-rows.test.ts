// SPDX-License-Identifier: Apache-2.0

// Tests for the side of a record an allocation row draws, and a line's percentage on it.

import { describe, expect, it } from "vitest";
import {
  type AllocationLine,
  percentageOn,
  sideOf,
} from "./allocation-rows.ts";
import { allocation, casey, draft, rowsOf } from "./test-allocation-months.ts";

describe("percentageOn", () => {
  const line = (fields: Partial<AllocationLine>) => ({
    percentage: 75,
    live: 50,
    ...fields,
  });

  it("gives a line as drafted on the drafted side, and as approved on the live side", () => {
    expect([
      percentageOn(line({ drafted: "changed" }), "drafted"),
      percentageOn(line({ drafted: "changed" }), "live"),
    ]).toEqual([75, 50]);
  });

  it("counts work a draft takes off as none drafted, and work a draft adds as none live", () => {
    expect([
      percentageOn(line({ live: 75, drafted: "removed" }), "drafted"),
      percentageOn(line({ live: null, drafted: "added" }), "live"),
    ]).toEqual([0, 0]);
  });
});

describe("the side a row draws", () => {
  it("draws a drafted row as drafted, and its Live row as live", () => {
    const row = casey(rowsOf([allocation({ draft: draft() })]));

    expect([sideOf(row), row.live && sideOf(row.live)]).toEqual([
      "drafted",
      "live",
    ]);
  });
});
