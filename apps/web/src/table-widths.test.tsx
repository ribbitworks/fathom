// SPDX-License-Identifier: Apache-2.0

// Tests for how wide a table's columns start and which take the room it has to spare, with a made-up
// kind of record, gadgets.

import type { Field } from "@fathom/shared";
import { MantineProvider } from "@mantine/core";
import { render } from "@testing-library/react";
import type { CSSProperties } from "react";
import { describe, expect, it, vi } from "vitest";
import { RecordGrid } from "./record-grid.tsx";
import { fieldColumn } from "./grid-columns.tsx";
import type { Column } from "./record-table.ts";
import { factBoxChars } from "./status-mark.tsx";
import { type View, emptyView } from "./table-view.ts";
import {
  type LongestText,
  type PlacedColumn,
  columnWidth,
  longestTexts,
  placedColumns,
  tableWidths,
} from "./table-widths.ts";
import { noop, startingWidths, testTheme, waiting } from "./test-support.tsx";
import {
  type Gadget,
  type GadgetChange,
  actions,
  colour,
  colours,
  gadget,
  gadgetColumns,
  gadgetTable,
  renderGadgets,
} from "./test-gadgets.tsx";

// The width work, counted, so a test can show it runs only when what it reads changes.
vi.mock("./table-widths.ts", async (actual) => {
  const widths = await actual<typeof import("./table-widths.ts")>();
  return {
    ...widths,
    longestTexts: vi.fn(widths.longestTexts),
    tableWidths: vi.fn(widths.tableWidths),
  };
});

const text = fieldColumn("note", "text", {
  label: "Note",
  required: false,
  choices: [],
  multiple: false,
});
const holding = (chars: number) =>
  new Map<string, LongestText>([["note", { first: chars, later: chars }]]);

const nameColumn = (columns: Column<Gadget, GadgetChange>[]) =>
  columns.find(({ key }) => key === "name") as Column<Gadget, GadgetChange>;

describe("how wide a column starts", () => {
  it("starts a column no wider than its widest", () => {
    expect(columnWidth(text, holding(60)).cells).toBe(30);
  });

  it("starts a name column narrower, so the columns after it get the room", () => {
    expect(columnWidth(text, holding(60), { name: true }).cells).toBe(24);
  });

  it("starts a name column as wide as its longest name", () => {
    expect(columnWidth(text, holding(16), { name: true }).cells).toBe(16);
  });

  it("starts a name column of short names wide enough for a box after one", () => {
    expect(columnWidth(text, holding(5), { name: true }).cells).toBe(12);
  });

  it("keeps a name column set in characters to them", () => {
    expect(
      columnWidth({ ...text, cellChars: 8 }, new Map(), { name: true }).cells,
    ).toBe(8);
  });

  it("fits the first column to its values after the row's slot, and any other to its values alone", () => {
    const longest = new Map([["note", { first: 20, later: 16 }]]);
    expect(columnWidth(text, longest, { first: true }).cells).toBe(20);
    expect(columnWidth(text, longest).cells).toBe(16);
  });
});

describe("what a column's cells hold", () => {
  it("measures the first column with the row's slot and the box saying what a record's draft does", () => {
    const moved = gadget("a", {
      name: "Twelve chars",
      draft: { ...waiting, action: "changed", changed: [], moved: true },
    });
    expect(
      longestTexts(gadgetColumns([], [], []), [moved]).get("name"),
    ).toEqual({ first: 23, later: 12 });
  });

  it("counts the boxes and lock a name draws, for the row that has them alone", () => {
    const name: Column<Gadget, GadgetChange> = {
      ...nameColumn(gadgetColumns([], [], [])),
      recordClass: () => "personal",
      trailingChars: (record) =>
        record.id === "boxed" ? factBoxChars("Built in") : 0,
    };
    const longest = longestTexts(
      [name],
      [
        gadget("boxed", { name: "Short" }),
        gadget("plain", { name: "A rather longer one" }),
      ],
    ).get("name");
    expect(longest?.later).toBe(21);
    expect(
      longestTexts(
        [name],
        [
          gadget("boxed", { name: "A longer name" }),
          gadget("plain", { name: "Short" }),
        ],
      ).get("name")?.later,
    ).toBe(25);
  });

  it("measures every record the table holds, whatever its search shows", () => {
    renderGadgets({
      gadgets: [
        gadget("a", { name: "Short" }),
        gadget("b", { name: "A gadget with a long name" }),
      ],
      view: { ...emptyView, search: "short" },
    });
    expect(startingWidths()[0]).toContain("max(24ch,");
  });

  it("leaves out a column set in characters", () => {
    expect(
      longestTexts(
        [{ ...nameColumn(gadgetColumns([], [], [])), cellChars: 8 }],
        [gadget("a")],
      ).has("name"),
    ).toBe(false);
  });
});

describe("whether a column's values are cut", () => {
  const roles: Field = { ...colour, multiple: true };
  const list = {
    ...colours,
    choices: ["Feature Lead", "Engineering Manager", "Administrator"].map(
      (label) => ({ id: label, label, description: "", retired: false }),
    ),
  };
  const columns = gadgetColumns([roles], [list], []);
  const rolesColumn = columns.find(({ key }) => key === roles.id) as Column<
    Gadget,
    GadgetChange
  >;
  const cutIn = (column: Column<Gadget, GadgetChange>, records: Gadget[]) =>
    columnWidth(column, longestTexts([column], records)).cutBy;

  it("cuts a list column whose choices, shown together, are wider than its longest one", () => {
    expect(
      cutIn(rolesColumn, [
        gadget("a", {
          values: { [roles.id]: ["Feature Lead", "Engineering Manager"] },
        }),
      ]),
    ).toBe(
      "Feature Lead, Engineering Manager".length - "Engineering Manager".length,
    );
  });

  it("leaves a list column holding one choice each uncut, even with a draft's dot", () => {
    expect(
      cutIn(rolesColumn, [
        gadget("a", {
          values: { [roles.id]: ["Engineering Manager"] },
          draft: {
            ...waiting,
            action: "changed",
            changed: [roles.id],
            live: { values: { [roles.id]: [] }, links: {} },
          },
        }),
      ]),
    ).toBe(0);
  });

  it("cuts a note column whose note shows more than its width", () => {
    const notes: Field = {
      ...colour,
      id: "f9",
      name: "Notes",
      type: "note",
      listId: null,
    };
    const [, , noteColumn] = gadgetColumns([notes], [], []);
    const noted = (note: string) =>
      gadget("a", { notes: { [notes.id]: note } });
    expect(noteColumn && cutIn(noteColumn, [noted("Short")])).toBe(0);
    expect(
      noteColumn &&
        cutIn(noteColumn, [noted("A note far longer than its column")]),
    ).toBe("A note far longer than its column".length - 15);
  });
});

describe("where the columns are placed", () => {
  const columns = gadgetColumns([colour], [colours], ["code", "name"]);
  const longestText = longestTexts(columns, [
    gadget("a", { name: "Twelve chars", code: "C1" }),
  ]);
  const placedIn = (beside?: Column<Gadget, GadgetChange>) =>
    placedColumns(columns, {
      longestText,
      nameColumn: "name",
      liveBeside: (column) => (column.key === colour.id ? beside : undefined),
      setWidthOf: (key) => (key === "code" ? 90 : undefined),
    });

  it("holds the row's slot in the first column drawn, and the row's controls in the name column wherever it is", () => {
    expect(
      placedIn().map(({ key, first, name, width, set }) => ({
        key,
        first,
        name,
        cells: width.cells,
        set,
      })),
    ).toEqual([
      { key: "code", first: true, name: false, cells: 6, set: 90 },
      { key: "name", first: false, name: true, cells: 12, set: undefined },
      { key: colour.id, first: false, name: false, cells: 4, set: undefined },
    ]);
  });

  it("places a live copy beside its column, with its column's set width", () => {
    const live = { ...(columns[2] as Column<Gadget, GadgetChange>) };
    expect(
      placedIn(live)
        .slice(2)
        .map(({ key, first, name, copy }) => ({ key, first, name, copy })),
    ).toEqual([
      { key: colour.id, first: false, name: false, copy: undefined },
      { key: colour.id, first: false, name: false, copy: true },
    ]);
  });

  it("leaves room for the row's controls in the name column's width, not the first column's", () => {
    const widths = tableWidths(placedIn(), true).table as Record<
      string,
      string
    >;
    expect(widths["--column-width-0"]).toBe("90px");
    expect(widths["--column-width-1"]).toContain("var(--row-controls-room)");
    expect(widths["--column-width-2"]).not.toContain("room");
  });
});

describe("sharing the room to spare", () => {
  const placed = (
    key: string,
    more: Partial<PlacedColumn> & { cutBy?: number } = {},
  ): PlacedColumn => ({
    key,
    width: { cells: 10, header: 4, countsMarks: true, cutBy: more.cutBy ?? 0 },
    set: undefined,
    first: false,
    name: false,
    ...more,
  });
  const widthsOf = (columns: PlacedColumn[], withActions = true) =>
    tableWidths(columns, withActions).columns.map(({ style }) => style.width);

  it("gives it to the column whose values are cut the most, never the name column", () => {
    expect(
      widthsOf([
        placed("name", { name: true, first: true, cutBy: 30 }),
        placed("email", { cutBy: 12 }),
        placed("roles", { cutBy: 40 }),
        placed("notes", { cutBy: 40 }),
        placed("count"),
      ]),
    ).toEqual([
      "var(--column-width-0)",
      "var(--column-width-1)",
      "auto",
      "var(--column-width-3)",
      "var(--column-width-4)",
      "var(--column-width-5)",
    ]);
  });

  it("gives it to the row's ⋯ column when no value is cut", () => {
    expect(
      widthsOf([placed("name", { name: true, first: true }), placed("count")]),
    ).toEqual(["var(--column-width-0)", "var(--column-width-1)", "auto"]);
  });

  it("gives it to the last column of a table with no ⋯ column", () => {
    expect(
      widthsOf(
        [placed("name", { name: true, first: true }), placed("count")],
        false,
      ),
    ).toEqual(["var(--column-width-0)", "auto"]);
  });

  it("gives none to a last column whose width a person set, on a table with no ⋯ column", () => {
    expect(
      widthsOf(
        [
          placed("name", { name: true, first: true }),
          placed("count", { set: 80 }),
        ],
        false,
      ),
    ).toEqual(["var(--column-width-0)", "var(--column-width-1)"]);
  });

  it("gives none to a table with no ⋯ column whose last column names its records, or with no columns", () => {
    expect(
      widthsOf([placed("name", { name: true, first: true })], false),
    ).toEqual(["var(--column-width-0)"]);
    expect(widthsOf([], false)).toEqual([]);
  });

  it("gives it to a cut column after every column whose width a person set, so their edges stay put", () => {
    expect(
      widthsOf([
        placed("name", { name: true, first: true }),
        placed("roles", { cutBy: 40 }),
        placed("email", { set: 200 }),
        placed("notes", { cutBy: 5 }),
      ]),
    ).toEqual([
      "var(--column-width-0)",
      "var(--column-width-1)",
      "var(--column-width-2)",
      "auto",
      "var(--column-width-4)",
    ]);
  });

  it("keeps the width a person set, even for a column whose values are cut", () => {
    const widths = tableWidths(
      [placed("name", { name: true }), placed("notes", { cutBy: 20, set: 90 })],
      true,
    );
    expect(widths.columns.map(({ style }) => style.width)).toEqual([
      "var(--column-width-0)",
      "var(--column-width-1)",
      "auto",
    ]);
    expect(widths.table).toMatchObject({ "--column-width-1": "90px" });
  });

  it("keeps the table at least as wide as its columns start", () => {
    expect(
      tableWidths([placed("name", { name: true }), placed("count")], true).table
        .minWidth,
    ).toBe(
      "max(100%, calc(var(--column-width-0) + var(--column-width-1) + var(--column-width-2)))",
    );
  });

  it("leaves room for the widest mark beside a first column whose characters leave its marks out, which holds the row's controls too", () => {
    const firstOf = (countsMarks: boolean) =>
      String(
        tableWidths(
          [
            placed("name", {
              first: true,
              name: true,
              width: { cells: 12, header: 4, countsMarks, cutBy: 0 },
            }),
          ],
          false,
        ).table["--column-width-0" as keyof CSSProperties],
      );
    expect(firstOf(true)).toContain("var(--row-controls-room)");
    expect(firstOf(true)).not.toContain("var(--record-mark-room)");
    expect(firstOf(false)).toContain("var(--record-mark-room)");
    expect(firstOf(false)).not.toContain("var(--row-controls-room)");
  });
});

describe("when the widths are worked out", () => {
  it("works them out once for a table drawn again unchanged, and again only once a width is set", () => {
    // Given a table drawn once
    const records = [gadget("a", { name: "Short" }), gadget("b")];
    const table = gadgetTable();
    const given = actions();
    const grid = (view: View) => (
      <MantineProvider theme={testTheme}>
        <RecordGrid
          records={records}
          table={table}
          fields={[colour]}
          order={[]}
          lists={[colours]}
          canEdit
          canEditColumns={false}
          view={view}
          onView={noop}
          actions={given}
        />
      </MantineProvider>
    );
    const { rerender } = render(grid(emptyView));
    vi.mocked(longestTexts).mockClear();
    vi.mocked(tableWidths).mockClear();

    // When it is drawn again with nothing changed
    rerender(grid(emptyView));
    rerender(grid({ ...emptyView }));

    // Then no width is worked out again
    expect(vi.mocked(longestTexts)).not.toHaveBeenCalled();
    expect(vi.mocked(tableWidths)).not.toHaveBeenCalled();

    // And setting a width works the table's widths out once more, without measuring its values
    rerender(grid({ ...emptyView, widths: { code: 90 } }));
    expect(vi.mocked(longestTexts)).not.toHaveBeenCalled();
    expect(vi.mocked(tableWidths)).toHaveBeenCalledTimes(1);
  });
});
