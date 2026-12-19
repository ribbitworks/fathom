// SPDX-License-Identifier: Apache-2.0

// Tests for a column whose value is read from stored fields: a record's own draft marks it only where
// its value as drafted differs from its value as live, and another record's draft through its hook.

import { describe, expect, it } from "vitest";
import {
  cellDraft,
  derivedColumn,
  markedFor,
  marksColumn,
  renamedValue,
  type Renaming,
} from "./grid-drafts.ts";
import type { GridDraft, GridRecord } from "./record-table.ts";
import type { CellValue } from "./table-view.ts";

interface Rec extends GridRecord {
  effort: number | null;
  cycle: string | null;
  draft?: (GridDraft & { live: Partial<Rec> }) | undefined;
}

interface Col {
  key: string;
  choices: [];
  value: (record: Rec) => CellValue;
  live: (draft: NonNullable<Rec["draft"]>, record?: Rec) => CellValue;
  changedElsewhere: (record: Rec) => Renaming | undefined;
}

// A size worked out from a record's effort, empty without one: as drafted, and as live from the
// draft's live values over the record's.
const size = (values: { effort: number | null }): CellValue =>
  values.effort === null ? "" : String(values.effort / 10);

const elsewhere: Renaming = {
  draft: { action: "changed", state: "waiting" },
  by: "Fictional Editor",
  live: undefined,
  was: "3",
};

const column = derivedColumn<Rec, Col>(
  {
    key: "size",
    choices: [],
    value: (record: Rec) => size(record),
    live: (draft, record) => size({ effort: null, ...record, ...draft.live }),
    changedElsewhere: (record) =>
      record.cycle === "moved" ? elsewhere : undefined,
  },
  ["effort", "cycle"],
);

const drafted = (
  values: Partial<Rec>,
  live: Partial<Rec>,
  draft: Partial<GridDraft> = {},
): Rec => ({
  id: "r1",
  effort: null,
  cycle: null,
  ...values,
  draft: {
    action: "changed",
    state: "waiting",
    changed: Object.keys(live),
    live,
    ...draft,
  } as Rec["draft"],
});

const marks = (record: Rec) =>
  marksColumn(record.draft as GridDraft, column, record);

describe("a column read from stored fields", () => {
  it("names the fields it reads, so a draft changing only them leaves the row's slot empty", () => {
    expect(column.changesWith).toEqual(["effort", "cycle"]);
  });

  it("is unmarked where its draft leaves the value as it is live", () => {
    expect(marks(drafted({ effort: 30, cycle: "b" }, { cycle: "a" }))).toBe(
      false,
    );
  });

  it("is marked where its draft changes the value", () => {
    expect(marks(drafted({ effort: 30 }, { effort: 20 }))).toBe(true);
  });

  it("is marked where its draft empties the value, but not where it is empty both ways", () => {
    expect([
      marks(drafted({ effort: null }, { effort: 20 })),
      marks(drafted({ effort: null, cycle: "b" }, { cycle: "a" })),
    ]).toEqual([true, false]);
  });

  it("is marked by a rejected draft or a private change as its draft has it", () => {
    const of = (draft: Partial<GridDraft>) => {
      const record = drafted({ effort: 30 }, { effort: 20 }, draft);
      return cellDraft(record.draft, markedFor(column, record));
    };
    expect([
      of({ state: "rejected" })?.state,
      of({ unpublished: true })?.unpublished,
    ]).toEqual(["rejected", true]);
  });

  it("is marked by the fields it reads for a private discard, which holds others' values", () => {
    expect(
      marks(drafted({ effort: 30 }, { effort: 30 }, { takesBack: true })),
    ).toBe(true);
  });

  it("is unmarked where its draft names its own field but leaves its value", () => {
    interface Dated extends GridRecord {
      from: string;
      draft?: (GridDraft & { live: { from?: string } }) | undefined;
    }
    const own = derivedColumn<
      Dated,
      {
        key: string;
        value: (record: Dated) => CellValue;
        live: (draft: NonNullable<Dated["draft"]>) => CellValue;
      }
    >({
      key: "from",
      value: (record) => record.from,
      live: (draft) => draft.live.from ?? "",
    });
    const record: Dated = {
      id: "p1",
      from: "2027-01-01",
      draft: {
        action: "changed",
        state: "waiting",
        changed: ["from"],
        live: { from: "2027-01-01" },
      } as Dated["draft"],
    };
    expect(marksColumn(record.draft as never, own, record)).toBe(false);
  });

  it("takes another record's draft that changes its value, where its own doesn't", () => {
    const record: Rec = { id: "r1", effort: 30, cycle: "moved" };
    expect(
      renamedValue(
        new Map(),
        column,
        column.value(record),
        undefined,
        "both",
        column.changedElsewhere(record),
      ),
    ).toBe(elsewhere);
  });
});
