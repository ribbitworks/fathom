// SPDX-License-Identifier: Apache-2.0

// Unit tests for a table's timeline as the shared table keeps it: the rows its view puts on it,
// drawn from the records and columns the view shows, and the view with rows added, taken off
// and put back.

import { describe, expect, it } from "vitest";
import { recordDraft } from "./test-support.tsx";
import type { TableColumn } from "./table-view.ts";
import { type Row, columns, rows, view } from "./test-table-view.ts";
import { gadget, gadgetColumns } from "./test-gadgets.tsx";
import {
  isOnTimeline,
  rowName,
  timelineRefOf,
  timelineRows,
  viewRestoring,
  viewWithAll,
  viewWithoutRow,
  viewWithRow,
} from "./table-timeline.ts";

const keyed = {
  keyOf: (row: { id: string }) => ({
    kind: "person" as const,
    keyNumber: Number(row.id.slice(1)),
  }),
};
const ann: Row = { id: "p1", name: "Ann", start: "2027-01-04", levels: [] };
const ben: Row = { id: "p2", name: "Ben", start: "", levels: [] };
const cy: Row = { id: "p3", name: "Cy", start: "2027-03-01", levels: [] };
const people = [ann, ben, cy];

describe("the ref a row is kept under", () => {
  it("is its record's key where its kind has one, else its identifier", () => {
    expect(timelineRefOf(ann, keyed)).toBe("PERSON-1");
    expect(timelineRefOf(ann)).toBe("p1");
  });
});

describe("adding and removing rows", () => {
  it("adds a row once, in the next colour, and says whether a record is on", () => {
    const once = viewWithRow(view({}), "PERSON-1");
    expect(once.onTimeline).toEqual(["PERSON-1.0"]);
    expect(viewWithRow(once, "PERSON-1")).toEqual(once);
    expect(isOnTimeline(once, ann, keyed)).toBe(true);
    expect(isOnTimeline(once, ben, keyed)).toBe(false);
  });

  it("knows a record kept by its identifier before its kind had keys", () => {
    expect(isOnTimeline(view({ onTimeline: ["p1.3"] }), ann, keyed)).toBe(true);
  });

  it("takes a row off, keeping where it was and its colour, so it can be put back as it was", () => {
    const on = view({ onTimeline: ["PERSON-1.0", "p2.4", "PERSON-3.5"] });
    const { view: off, removed } = viewWithoutRow(on, ben, keyed);
    expect(off.onTimeline).toEqual(["PERSON-1.0", "PERSON-3.5"]);
    expect(removed).toEqual({ entry: "p2.4", at: 1 });
    expect(viewRestoring(off, removed).onTimeline).toEqual(on.onTimeline);
  });

  it("leaves the view as it was where the record isn't on, and puts back no row on already", () => {
    const on = view({ onTimeline: ["PERSON-1.0"] });
    const { view: same, removed } = viewWithoutRow(on, ben, keyed);
    expect(same).toEqual(on);
    expect(removed).toBeUndefined();
    expect(viewRestoring(on, undefined)).toEqual(on);
    expect(viewRestoring(on, { entry: "PERSON-1.2", at: 0 })).toEqual(on);
  });

  it("puts a row back at the end once the rows before it are gone", () => {
    expect(
      viewRestoring(view({}), { entry: "p2.4", at: 3 }).onTimeline,
    ).toEqual(["p2.4"]);
  });

  it("leaves no rows in the view once the last is taken off, as an empty view has none", () => {
    expect(
      viewWithoutRow(view({ onTimeline: ["PERSON-1.0"] }), ann, keyed).view,
    ).toEqual(view({}));
  });

  it("adds every row shown not on it yet, saying how many and whether the limit cut it short", () => {
    const {
      view: all,
      added,
      cut,
    } = viewWithAll(view({ onTimeline: ["PERSON-2.0"] }), people, keyed);
    expect(all.onTimeline).toEqual(["PERSON-2.0", "PERSON-1.1", "PERSON-3.2"]);
    expect({ added, cut }).toEqual({ added: 2, cut: false });
  });
});

describe("a row's name", () => {
  const gadgetsColumns = gadgetColumns([], [], []);

  it("is its first column's value as the view arranges them", () => {
    expect(rowName(gadgetsColumns, gadget("a"), () => "Fallback")).toBe(
      "Gadget a",
    );
    expect(
      rowName([...gadgetsColumns].reverse(), gadget("a"), () => "Fallback"),
    ).toBe("A");
  });

  it("is the table's name for the record where that value is empty, or there are no columns", () => {
    expect(
      rowName(gadgetsColumns, gadget("a", { name: "" }), () => "Fallback"),
    ).toBe("Fallback");
    expect(rowName([], gadget("a"), () => "Fallback")).toBe("Fallback");
  });
});

describe("the rows drawn", () => {
  const drawn = (
    given: Partial<Parameters<typeof timelineRows<Row, TableColumn<Row>>>[0]>,
  ) =>
    timelineRows({
      view: view({}),
      records: people,
      columns,
      nameOf: (row) => row.name,
      liveColumn: (column) => column,
      liveOf: () => undefined,
      draftOf: () => undefined,
      ...given,
    });
  const startOn = (day: string, words: string) => ({
    key: "start",
    name: "Start",
    first: day,
    last: day,
    words,
  });

  it("are the view's rows shown, in the order added, with their marks by column", () => {
    expect(
      drawn({
        view: view({ onTimeline: ["PERSON-3.2", "PERSON-1.0", "x.1"] }),
        records: people,
        columns,
        table: keyed,
      }),
    ).toEqual([
      {
        id: "p3",
        name: "Cy",
        colour: expect.any(String) as string,
        spots: [startOn("2027-03-01", "Mar 1, 2027")],
        live: undefined,
        draft: undefined,
        link: { kind: "person", keyNumber: 3 },
      },
      expect.objectContaining({ id: "p1", name: "Ann" }),
    ]);
  });

  it("leave a row with no dates unmarked, and one with no key without a link", () => {
    const [first] = drawn({
      view: view({ onTimeline: ["p2.0"] }),
      records: people,
      columns,
    });
    expect(first).toMatchObject({
      spots: [],
      link: undefined,
    });
  });

  it("carry a draft, and the marks as they are live only where it moves them", () => {
    const draft = recordDraft({ changed: ["start"] });
    const shown = drawn({
      view: view({ onTimeline: ["p1.0", "p3.1"] }),
      liveOf: (record) =>
        record.id === "p1" ? { ...record, start: "2026-12-01" } : record,
      draftOf: (record) => (record.id === "p1" ? draft : undefined),
    });
    expect(shown.map(({ draft: own, live }) => [own, live])).toEqual([
      [draft, [startOn("2026-12-01", "Dec 1, 2026")]],
      [undefined, undefined],
    ]);
  });

  // A column of the row's release, whose day the release itself holds.
  const releaseColumn = (day: string): TableColumn<Row> => ({
    key: "release",
    label: "Release",
    kind: "choice",
    choices: [],
    multiple: false,
    value: () => "r1",
    spots: () => [{ first: day, last: day, words: "Harbor 3", named: true }],
  });

  it("have the marks as they are live where only a record they name moves, such as their release", () => {
    const shown = drawn({
      view: view({ onTimeline: ["p1.0"] }),
      columns: [...columns, releaseColumn("2028-06-30")],
      liveColumn: (column) =>
        column.key === "release" ? releaseColumn("2027-12-31") : column,
      liveOf: (record) => record,
    });
    expect(shown[0]?.live?.map(({ first }) => first)).toEqual([
      "2027-01-04",
      "2027-12-31",
    ]);
  });

  it("have none for a lookup its linked record's draft alone moves, but its live marks beside a move of their own", () => {
    const lookup: TableColumn<Row> = {
      ...releaseColumn("2028-06-30"),
      linkedLiveSpots: releaseColumn("2027-12-31").spots,
    };
    const shown = (liveStart: string) =>
      drawn({
        view: view({ onTimeline: ["p1.0"] }),
        columns: [...columns, lookup],
        liveOf: (record) => ({ ...record, start: liveStart }),
      })[0]?.live?.map(({ first }) => first);
    expect(shown(ann.start)).toBeUndefined();
    expect(shown("2026-12-01")).toEqual(["2026-12-01", "2027-12-31"]);
  });

  it("leave a column a draft adds out of the marks as they are live", () => {
    const added = releaseColumn("2028-06-30");
    const live = (liveStart: string) =>
      drawn({
        view: view({ onTimeline: ["p1.0"] }),
        columns: [...columns, added],
        liveColumn: (column) => (column === added ? undefined : column),
        liveOf: (record) => ({ ...record, start: liveStart }),
      })[0]?.live?.map(({ first }) => first);
    expect(live(ann.start)).toBeUndefined();
    expect(live("2026-12-01")).toEqual(["2026-12-01"]);
  });

  it("draw nothing for a view with no rows on it", () => {
    expect(
      drawn({
        view: view({}),
        records: rows,
        columns,
      }),
    ).toEqual([]);
  });
});
