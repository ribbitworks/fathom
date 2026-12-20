// SPDX-License-Identifier: Apache-2.0

// Tests for when a table's column widths are worked out: as it opens, once the app's fonts load, as a
// column is added or its words are read, and only when what they read changes, with a made-up kind of
// record, gadgets.

import { MantineProvider } from "@mantine/core";
import { render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { RecordGrid } from "./record-grid.tsx";
import type { Column } from "./record-table.ts";
import { type View, emptyView } from "./table-view.ts";
import { longestTexts, tableWidths, widthsKey } from "./table-widths.ts";
import { noop, testTheme } from "./test-support.tsx";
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

// A table of one gadget whose Code is cut, its Code column as given before and after a change, or
// none.
const cutCodeGrid = (
  codeColumn: (
    column: Column<Gadget, GadgetChange>,
    changed: boolean,
  ) => Column<Gadget, GadgetChange> | undefined,
) => {
  const records = [gadget("a", { code: "C".repeat(40) })];
  const given = actions();
  const tableOf = (changed: boolean) => ({
    ...gadgetTable(),
    columnsFor: (...asked: Parameters<typeof gadgetColumns>) =>
      gadgetColumns(...asked).flatMap((column) => {
        const shown =
          column.key === "code" ? codeColumn(column, changed) : column;
        return shown === undefined ? [] : [shown];
      }),
  });
  return (changed: boolean) => (
    <MantineProvider theme={testTheme}>
      <RecordGrid
        records={records}
        table={tableOf(changed)}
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
};

const measuredKeys = () =>
  vi
    .mocked(longestTexts)
    .mock.calls.map(([columns]) => columns.map(({ key }) => key));

const codeWidth = () =>
  document.querySelector<HTMLElement>('col[data-column="code"]')?.style.width;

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
        true,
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
    const grid = cutCodeGrid((column, added) => (added ? column : undefined));
    const { rerender } = render(grid(false));
    vi.mocked(longestTexts).mockClear();

    // When the column is added, and the table drawn again
    rerender(grid(true));
    rerender(grid(true));

    // Then it alone is measured, once, and takes the room to spare
    expect(measuredKeys()).toEqual([["code"]]);
    expect(codeWidth()).toBe("auto");
  });

  it("measures a column whose words are still being read once they are, as a lookup's before its linked table loads", () => {
    // Given a table drawn while its Code column's words are read, none shown yet
    const grid = cutCodeGrid((column, read) =>
      read ? column : { ...column, wordsUnread: true, value: () => "" },
    );
    const { rerender } = render(grid(false));
    rerender(grid(false));
    vi.mocked(longestTexts).mockClear();

    // When they are read, and the table drawn again
    rerender(grid(true));
    rerender(grid(true));

    // Then it is measured, once, and takes the room to spare as cut the most
    expect(measuredKeys()).toEqual([["code"]]);
    expect(codeWidth()).toBe("auto");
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
