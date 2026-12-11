// SPDX-License-Identifier: Apache-2.0

// Tests for a calculated column's cells: each record's value kept while its inputs are the same, and
// worked out again once today moves on.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { calculatedColumn } from "./calculated-cells.tsx";
import type { CellChange } from "./cell-kinds.tsx";
import type { CellRecord, Column } from "./record-table.ts";

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2027-03-10T12:00:00Z"));
});

afterEach(() => {
  vi.useRealTimers();
});

// A Calculated duration from a fixed day until today.
const sinceMarch = calculatedColumn(
  { key: "f1", label: "Since March" } as Column<CellRecord, CellChange>,
  { start: { day: "2027-03-01" }, end: { today: true } },
  [],
);

describe("a calculated column's cell", () => {
  it("is worked out again for the same record once today moves on", () => {
    const record = { id: "p1" } as CellRecord;
    expect(sinceMarch.value(record)).toBe("10 d");
    expect(sinceMarch.value(record)).toBe("10 d");
    vi.setSystemTime(new Date("2027-03-11T12:00:00Z"));
    expect(sinceMarch.value(record)).toBe("11 d");
  });
});

describe("a Calculated team size's cell", () => {
  it("is empty until the planning settings reach it", () => {
    const needed = calculatedColumn(
      { key: "f2", label: "Team needed" } as Column<CellRecord, CellChange>,
      {
        start: { day: "2027-03-01" },
        end: { today: true },
        effort: { column: "estimateHours" },
      },
      [],
    );
    expect(needed.value({ id: "p1" } as CellRecord)).toBe("");
  });
});
