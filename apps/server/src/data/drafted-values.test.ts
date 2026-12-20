// SPDX-License-Identifier: Apache-2.0

// Tests of which rows asked for together have a value another record has, or that they share.

import { describe, expect, it } from "vitest";
import { rowsTaken } from "./drafted-values.ts";

describe("rows whose value is taken", () => {
  it("are those another record has, ignoring letter case", () => {
    expect(rowsTaken(["E-1", "e-2", "E-3"], ["E-2"])).toEqual([1]);
  });

  it("are every row sharing a value, ignoring letter case", () => {
    expect(rowsTaken(["Core", "Edge", "core"], [])).toEqual([0, 2]);
  });

  it("are none when every value is free", () => {
    expect(rowsTaken(["Core", "Edge"], [])).toEqual([]);
  });
});
