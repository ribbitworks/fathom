// SPDX-License-Identifier: Apache-2.0

// Tests for how wide a table's columns start and which take the room it has to spare, with a made-up
// kind of record, gadgets.

import type { Field, List } from "@fathom/shared";
import { MantineProvider } from "@mantine/core";
import { render } from "@testing-library/react";
import type { CSSProperties } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { RecordGrid } from "./record-grid.tsx";
import { fieldColumn } from "./grid-columns.tsx";
import type { Column } from "./record-table.ts";
import { colouredNameChars } from "./colour-swatch.tsx";
import { draftMarkChars, factBoxChars } from "./status-mark.tsx";
import { type View, emptyView } from "./table-view.ts";
import {
  type LongestText,
  type PlacedColumn,
  columnWidth,
  longestTexts,
  placedColumns,
  rowSlotChars,
  tableWidths,
  widthsKey,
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

  it("starts a column that asks for more room as wide as it asks, at most", () => {
    const roomy = { ...text, widestChars: 48 };
    expect(columnWidth(roomy, holding(60)).cells).toBe(48);
    expect(columnWidth(roomy, holding(40)).cells).toBe(40);
  });

  it("starts a name column narrower, so the columns after it get the room", () => {
    const name = nameColumn(gadgetColumns([], [], []));
    const longest = longestTexts(
      [name],
      [gadget("a", { name: "N".repeat(60) })],
      "name",
    );
    expect(columnWidth(name, longest, { name: true }).cells).toBe(24);
  });

  it("starts a name column as wide as its longest name", () => {
    expect(columnWidth(text, holding(16), { name: true }).cells).toBe(16);
  });

  it("starts a name column of short names wide enough for a box after one", () => {
    expect(columnWidth(text, holding(5), { name: true }).cells).toBe(12);
  });

  describe("with marks of a name's own", () => {
    const widthsFor = (name: string, marks: number) => {
      const column: Column<Gadget, GadgetChange> = {
        ...nameColumn(gadgetColumns([], [], [])),
        trailingChars: () => marks,
      };
      const placed = placedColumns([column], {
        longestText: longestTexts([column], [gadget("a", { name })], "name"),
        nameColumn: "name",
        liveBeside: () => undefined,
        setWidthOf: () => undefined,
      });
      const { table } = tableWidths(placed, { actions: true, controls: 2 });
      return {
        cells: placed[0]?.width.cells,
        drawn: (table as Record<string, string>)["--column-width-0"],
      };
    };

    it("starts a name column as wide as both, the row's slot beside them", () => {
      const { cells, drawn } = widthsFor("Backend engineer 2", 6);
      expect(cells).toBe(24);
      expect(drawn).toContain(`${String(rowSlotChars)}ch`);
    });

    it("gives a name and its marks more room than a name by itself, up to a limit", () => {
      expect(widthsFor("Fictional Person Name", 8).cells).toBe(29);
      expect(widthsFor("Fictional Person Name", 20).cells).toBe(34);
    });

    it("gives a mark its own room only, however long the name", () => {
      expect(widthsFor("N".repeat(60), 2).cells).toBe(26);
    });

    it("keeps to the limit of a name by itself on a phone, which the styles set", () => {
      expect(widthsFor("Fictional Person Name", 20).drawn).toContain(
        "max(min(34ch, var(--widest-name, 34ch)),",
      );
      expect(widthsFor("Fictional Person Name", 0).drawn).toContain(
        "max(21ch,",
      );
    });
  });

  it("starts a name column of choices no wider than a name by itself", () => {
    const long = "A fictional choice of many words";
    const [choice] = gadgetColumns(
      [colour],
      [
        {
          ...colours,
          choices: [{ id: long, label: long, description: "", retired: false }],
        },
      ],
      [colour.id],
    );
    expect(choice && columnWidth(choice, new Map(), { name: true }).cells).toBe(
      24,
    );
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
  it("measures the first column with the box saying what a record's draft does", () => {
    const moved = gadget("a", {
      name: "Twelve chars",
      draft: { ...waiting, action: "changed", changed: [], moved: true },
    });
    expect(
      longestTexts(gadgetColumns([], [], []), [moved]).get("name"),
    ).toEqual({ first: 19, later: 12 });
  });

  it("counts the dot of a draft of a cell's own, in its column alone", () => {
    const longest = longestTexts(gadgetColumns([], [], []), [
      gadget("a", {
        name: "Twelve chars",
        code: "Code",
        cellDrafts: new Map([
          ["code", { ...waiting, action: "changed", changed: ["code"] }],
        ]),
      }),
    ]);
    expect(longest.get("code")?.later).toBe("Code".length + draftMarkChars);
    expect(longest.get("name")?.later).toBe("Twelve chars".length);
  });

  it("counts a value's warning box, for the row that has one alone", () => {
    const code: Column<Gadget, GadgetChange> = {
      ...(gadgetColumns([], [], []).find(({ key }) => key === "code") as Column<
        Gadget,
        GadgetChange
      >),
      status: (record) =>
        record.id === "warned" ? { words: "2 reports" } : undefined,
    };
    const longestOf = (warned: string) =>
      longestTexts(
        [code],
        [gadget("warned", { code: warned }), gadget("plain", { code: "Hi" })],
      ).get("code")?.later;
    expect(longestOf("Code")).toBe("Code".length + factBoxChars("2 reports"));
    expect(longestOf("")).toBe(factBoxChars("2 reports"));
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
    ).toBe(15 + factBoxChars("Built in"));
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

  it("starts a list column wide enough for its longest choice with that record's draft's dot and colour square", () => {
    const coloured = {
      ...rolesColumn,
      multiple: false,
      colour: () => "teal",
    };
    const held = (choice: string, drafted: boolean) =>
      gadget("a", {
        values: { [roles.id]: [choice] },
        ...(drafted
          ? {
              draft: {
                ...waiting,
                action: "changed" as const,
                changed: [roles.id],
              },
            }
          : {}),
      });
    const cellsFor = (record: Gadget) => {
      const { cells, cutBy } = columnWidth(
        coloured,
        longestTexts([coloured], [record]),
      );
      return { cells, cutBy };
    };
    const longest = "Engineering Manager".length;
    expect(cellsFor(held("Engineering Manager", true))).toEqual({
      cells: longest + draftMarkChars + colouredNameChars,
      cutBy: 0,
    });
    expect(cellsFor(held("Feature Lead", true))).toEqual({
      cells: longest,
      cutBy: 0,
    });
  });

  it("leaves a list column uncut whose longest choice has more characters than its widest, but is drawn within it", () => {
    const long = "P-1984 Transit Displays Phase 22";
    const projects: List = {
      ...colours,
      choices: [{ id: long, label: long, description: "", retired: false }],
    };
    const [project] = gadgetColumns([colour], [projects], [colour.id]);
    const drawnNarrower = (shown: string) => shown.length * 0.85;
    expect(
      project &&
        columnWidth(
          project,
          longestTexts(
            [project],
            [gadget("a", { values: { [colour.id]: [long] } })],
            undefined,
            drawnNarrower,
          ),
        ).cutBy,
    ).toBe(0);
  });

  it("leaves a column uncut whose values fit under its header", () => {
    const short: List = {
      ...colours,
      choices: ["A", "B"].map((label) => ({
        id: label,
        label,
        description: "",
        retired: false,
      })),
    };
    const heading: Field = {
      ...colour,
      multiple: true,
      name: "A heading far longer than its values",
    };
    const [headed] = gadgetColumns([heading], [short], [colour.id]);
    expect(
      headed &&
        cutIn(headed, [gadget("a", { values: { [colour.id]: ["A", "B"] } })]),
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
      { key: "code", first: true, name: false, cells: 2, set: 90 },
      { key: "name", first: false, name: true, cells: 12, set: undefined },
      { key: colour.id, first: false, name: false, cells: 4, set: undefined },
    ]);
  });

  it("places a live copy beside its column, with its column's set width", () => {
    const live = { ...(columns[2] as Column<Gadget, GadgetChange>) };
    expect(
      placedIn(live)
        .slice(2)
        .map(({ id, key, first, name }) => ({ id, key, first, name })),
    ).toEqual([
      { id: colour.id, key: colour.id, first: false, name: false },
      { id: `${colour.id}-live`, key: colour.id, first: false, name: false },
    ]);
  });

  it("leaves room for the row's controls in the name column's width, not the first column's", () => {
    const widths = tableWidths(placedIn(), { actions: true, controls: 2 })
      .table as Record<string, string>;
    expect(widths["--column-width-0"]).toBe("90px");
    expect(widths["--column-width-1"]).toContain("var(--name-controls-room)");
    expect(widths["--column-width-2"]).not.toContain("room");
  });
});

describe("sharing the room to spare", () => {
  const placed = (
    key: string,
    more: Partial<PlacedColumn> & { cutBy?: number } = {},
  ): PlacedColumn => ({
    id: key,
    key,
    width: { cells: 10, header: 4, countsMarks: true, cutBy: more.cutBy ?? 0 },
    set: undefined,
    first: false,
    name: false,
    ...more,
  });
  const widthsOf = (columns: PlacedColumn[], actions = true) =>
    tableWidths(columns, { actions, controls: 2 }).columns.map(
      ({ style }) => style.width,
    );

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

  it("gives it to an empty column after the last on a table with no ⋯ column, so no width is ever spread", () => {
    expect(
      widthsOf(
        [
          placed("name", { name: true, first: true }),
          placed("count", { set: 80 }),
        ],
        false,
      ),
    ).toEqual(["var(--column-width-0)", "var(--column-width-1)", "auto"]);
    expect(
      widthsOf([placed("name", { name: true, first: true })], false),
    ).toEqual(["var(--column-width-0)", "auto"]);
    expect(
      tableWidths([placed("count")], {
        actions: false,
        controls: 0,
      }).columns.at(-1),
    ).toMatchObject({ id: "filler", key: undefined });
  });

  it("gives it to the ⋯ column once the column cut the most is set narrower, though one before it is cut", () => {
    expect(
      widthsOf([
        placed("name", { name: true, first: true }),
        placed("email", { cutBy: 12 }),
        placed("roles", { cutBy: 40, set: 120 }),
        placed("status"),
      ]),
    ).toEqual([
      "var(--column-width-0)",
      "var(--column-width-1)",
      "var(--column-width-2)",
      "var(--column-width-3)",
      "auto",
    ]);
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
      { actions: true, controls: 2 },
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
      tableWidths([placed("name", { name: true }), placed("count")], {
        actions: true,
        controls: 2,
      }).table.minWidth,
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
          { actions: true, controls: 2 },
        ).table["--column-width-0" as keyof CSSProperties],
      );
    expect(firstOf(true)).toContain("var(--name-controls-room)");
    expect(firstOf(true)).not.toContain("var(--record-mark-room)");
    expect(firstOf(false)).toContain("var(--record-mark-room)");
    expect(firstOf(false)).not.toContain("var(--name-controls-room)");
  });

  it("leaves room in the name column for as many controls as a row draws, and none on a table drawing none", () => {
    const tableOf = (controls: number) =>
      tableWidths([placed("name", { name: true })], {
        actions: controls > 0,
        controls,
      }).table as Record<string, string>;
    expect(tableOf(1)).toMatchObject({ "--row-controls-count": "1" });
    expect(tableOf(1)["--column-width-0"]).toContain(
      "var(--name-controls-room)",
    );
    expect(tableOf(0)["--column-width-0"]).not.toContain("controls");
  });
});

describe("when the widths are worked out", () => {
  const simulatedFonts =
    Object.getOwnPropertyDescriptor(document, "fonts") ?? {};

  afterEach(() => {
    Object.defineProperty(document, "fonts", simulatedFonts);
  });

  it("keys a list column on its longest choice alone, which is all its width reads", () => {
    const keyOf = (labels: string[]) =>
      widthsKey(
        gadgetColumns(
          [colour],
          [
            {
              ...colours,
              choices: labels.map((label) => ({
                id: label,
                label,
                description: "",
                retired: false,
              })),
            },
          ],
          [],
        ),
        () => undefined,
        { view: undefined, kept: [] },
        { actions: true, controls: 2 },
      );
    expect(keyOf(["Red", "Blue"])).toBe(keyOf(["Teal", "Red"]));
    expect(keyOf(["Red", "Blue"])).not.toBe(keyOf(["Red", "Purple"]));
  });

  it("measures the values again once the app's fonts have loaded, if they hadn't as the table opened", async () => {
    // Given a table opened while the app's fonts load
    let loaded = () => {};
    const loading = new Promise<void>((resolve) => {
      loaded = resolve;
    });
    Object.defineProperty(document, "fonts", {
      value: { check: () => false, load: () => loading },
      configurable: true,
    });
    renderGadgets({ gadgets: [gadget("a")] });
    vi.mocked(longestTexts).mockClear();

    // When they load
    loaded();

    // Then the values are measured again
    await vi.waitFor(() => {
      expect(vi.mocked(longestTexts)).toHaveBeenCalledTimes(1);
    });
  });

  it("measures a column added after the table opens, once, so it takes the room to spare when cut the most", () => {
    // Given a table drawn without its Code column, whose values are cut
    const records = [gadget("a", { code: "C".repeat(40) })];
    const given = actions();
    const tableOf = (withCode: boolean) => ({
      ...gadgetTable(),
      columnsFor: (...asked: Parameters<typeof gadgetColumns>) =>
        gadgetColumns(...asked).filter(({ key }) => withCode || key !== "code"),
    });
    const grid = (withCode: boolean) => (
      <MantineProvider theme={testTheme}>
        <RecordGrid
          records={records}
          table={tableOf(withCode)}
          fields={[colour]}
          order={[]}
          lists={[colours]}
          canEdit
          canEditColumns={false}
          view={emptyView}
          onView={noop}
          actions={given}
        />
      </MantineProvider>
    );
    const { rerender } = render(grid(false));
    vi.mocked(longestTexts).mockClear();

    // When the column is added, and the table drawn again
    rerender(grid(true));
    rerender(grid(true));

    // Then it alone is measured, once, and takes the room to spare
    expect(
      vi
        .mocked(longestTexts)
        .mock.calls.map(([columns]) => columns.map(({ key }) => key)),
    ).toEqual([["code"]]);
    expect(
      document.querySelector<HTMLElement>('col[data-column="code"]')?.style
        .width,
    ).toBe("auto");
  });

  it("works them out again once a column is moved or hidden", () => {
    // Given a table drawn once
    const grid = (view: View) => (
      <MantineProvider theme={testTheme}>
        <RecordGrid
          records={[gadget("a")]}
          table={gadgetTable()}
          fields={[colour]}
          order={[]}
          lists={[colours]}
          canEdit
          canEditColumns={false}
          view={view}
          onView={noop}
          actions={actions()}
        />
      </MantineProvider>
    );
    const { rerender } = render(grid(emptyView));
    vi.mocked(tableWidths).mockClear();

    // When a column is moved, then hidden
    rerender(grid({ ...emptyView, order: ["name", colour.id, "code"] }));
    rerender(grid({ ...emptyView, hidden: ["code"] }));

    // Then the widths are worked out for each
    expect(vi.mocked(tableWidths)).toHaveBeenCalledTimes(2);
  });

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
