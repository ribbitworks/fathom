// SPDX-License-Identifier: Apache-2.0

// Tests for a long table drawing only the rows in view: the rows drawn and the room of the others,
// the keyboard reaching rows not drawn, the rows kept while scrolled away, and the rows and columns
// assistive technology hears.

import {
  act,
  fireEvent,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { gridRows } from "./grid-row.tsx";
import type { RecordTable, RowGrouping } from "./record-table.ts";
import { emptyView } from "./table-view.ts";
import {
  type Gadget,
  type GadgetChange,
  gadget,
  gadgetColumns,
  gadgetTable,
  renderGadgets,
} from "./test-gadgets.tsx";
import { waiting } from "./test-support.tsx";

// The table's rows drawn, counted each time the table itself is drawn.
vi.mock("./grid-row.tsx", async (actual) => {
  const module = await actual<typeof import("./grid-row.tsx")>();
  return { ...module, gridRows: vi.fn(module.gridRows) };
});

const headerHeight = 40;
const rowHeight = 30;
const boxHeight = 300;

const drawingInView = (
  more: Partial<RecordTable<Gadget, GadgetChange, GadgetChange>> = {},
): RecordTable<Gadget, GadgetChange, GadgetChange> => ({
  ...gadgetTable(),
  ...more,
});

const gadgets = (count: number) =>
  Array.from({ length: count }, (_, index) =>
    gadget(`g${String(index).padStart(2, "0")}`),
  );

// Where the room of rows not drawn is given its height.
const gapHeight = (line: Element) =>
  Number.parseFloat(
    (line.firstElementChild as HTMLElement | null)?.style.height ?? "0",
  );

// Lays the table out as a browser would: the header row, then each line of the body one under the
// other, rows `heightOf` tall and the room between them as tall as it says, in a box of `room`, which
// scrolls.
function layOut(
  room: number,
  heightOf: (line: Element) => number = () => rowHeight,
) {
  const scrolled = new WeakMap<Element, number>();
  // What watches for the box and its rows changing size, told when the test changes them.
  const watchers: (() => void)[] = [];
  vi.stubGlobal(
    "ResizeObserver",
    class {
      constructor(onResize: () => void) {
        watchers.push(onResize);
      }
      observe() {}
      disconnect() {}
    },
  );
  const lineHeight = (line: Element) =>
    line.hasAttribute("data-gap") ? gapHeight(line) : heightOf(line);
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockImplementation(
    function (this: HTMLElement) {
      return this.querySelector(":scope > table") === null ? 0 : room;
    },
  );
  vi.spyOn(HTMLElement.prototype, "scrollTop", "get").mockImplementation(
    function (this: HTMLElement) {
      return scrolled.get(this) ?? 0;
    },
  );
  vi.spyOn(HTMLElement.prototype, "scrollTop", "set").mockImplementation(
    function (this: HTMLElement, top: number) {
      scrolled.set(this, top);
    },
  );
  vi.spyOn(HTMLElement.prototype, "scrollHeight", "get").mockImplementation(
    function (this: HTMLElement) {
      const rows = this.querySelector(":scope > table > tbody");
      return rows === null
        ? 0
        : headerHeight +
            Math.round(
              [...rows.children].reduce(
                (sum, line) => sum + lineHeight(line),
                0,
              ),
            );
    },
  );
  vi.spyOn(HTMLElement.prototype, "offsetTop", "get").mockImplementation(
    function (this: HTMLElement) {
      if (this.tagName === "TBODY") return headerHeight;
      if (this.tagName !== "TR" || this.parentElement?.tagName !== "TBODY") {
        return 0;
      }
      const before = [...this.parentElement.children].slice(
        0,
        [...this.parentElement.children].indexOf(this),
      );
      // Rounded to whole pixels, as a browser gives it.
      return Math.round(
        headerHeight + before.reduce((sum, line) => sum + lineHeight(line), 0),
      );
    },
  );
  vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockImplementation(
    function (this: HTMLElement) {
      if (this.tagName === "TBODY") {
        return Math.round(
          [...this.children].reduce((sum, line) => sum + lineHeight(line), 0),
        );
      }
      return this.tagName === "TR" ? Math.round(lineHeight(this)) : 0;
    },
  );
  return {
    resized: () =>
      act(async () => {
        for (const watcher of watchers) watcher();
        await nextFrame();
      }),
  };
}

const nextFrame = () =>
  new Promise((resolve) => {
    requestAnimationFrame(resolve);
  });

const box = () => screen.getByRole("grid").parentElement as HTMLElement;

const scrollTo = async (top: number) => {
  box().scrollTop = top;
  fireEvent.scroll(box());
  // The rows in view are found once a frame.
  await act(nextFrame);
};

// The row at the top of the box, by the table's layout.
const rowAtTop = () => {
  const top = box().scrollTop;
  return screen
    .getAllByRole("row")
    .find(
      (row) =>
        row.closest("tbody") !== null &&
        row.offsetTop <= top &&
        row.offsetTop + row.offsetHeight > top,
    )?.textContent;
};

const gadgetRows = () =>
  screen
    .getAllByRole("row")
    .flatMap((row) => within(row).queryAllByText(/^Gadget g\d+$/))
    .map((name) => name.textContent);

const gaps = () =>
  [...document.querySelectorAll("tbody > tr[data-gap]")].map(gapHeight);

const cellOf = (name: string, column: number) =>
  within(screen.getByText(name).closest("tr") as HTMLElement)
    .getAllByRole("gridcell")
    .at(column) as HTMLElement;

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("a table drawing the rows in view", () => {
  it("draws every row where nothing is laid out", () => {
    renderGadgets({ gadgets: gadgets(50), table: drawingInView() });
    expect(gadgetRows()).toHaveLength(50);
    expect(gaps()).toEqual([]);
  });

  it("draws the rows in view and those near, with the room of the rest before and after", async () => {
    // Given fifty rows, of which ten fit in view
    layOut(boxHeight);
    renderGadgets({ gadgets: gadgets(50), table: drawingInView() });
    // When the table is scrolled to the twenty-first
    await scrollTo(headerHeight + 20 * rowHeight);
    // Then the rows from eight before to eight after those in view are drawn, with the room of the
    // others, and of the empty row, around them, and the first row, which holds the selected cell
    await waitFor(() => {
      expect(gadgetRows()).toEqual(
        [gadgets(1), gadgets(50).slice(12, 38)].flat().map(({ name }) => name),
      );
    });
    expect(gaps()).toEqual([11 * rowHeight, 13 * rowHeight]);
  });

  it("draws each row once as the table scrolls over it", async () => {
    // Given a table counting the rows it draws, scrolled halfway down
    layOut(boxHeight);
    const drawn = vi.fn((record: Gadget) => record.code);
    const columnsFor: typeof gadgetColumns = (...given) =>
      gadgetColumns(...given).map((column) =>
        column.key === "code" ? { ...column, content: drawn } : column,
      );
    renderGadgets({
      gadgets: gadgets(80),
      table: drawingInView({ columnsFor }),
    });
    await scrollTo(headerHeight + 30 * rowHeight);
    drawn.mockClear();

    // When it's scrolled on, a few rows at a time
    for (let row = 35; row <= 50; row += 5) {
      await scrollTo(headerHeight + row * rowHeight);
    }

    // Then no row is drawn twice
    const ids = drawn.mock.calls.map(([record]) => record.id);
    expect(ids.length).toBeGreaterThan(0);
    expect(ids).toEqual([...new Set(ids)]);
  });

  it("keeps the row at the top where it is as rows above it are measured", async () => {
    // Given rows from the eleventh on twice as tall as the first
    layOut(boxHeight, (line) =>
      /Gadget g([1-9]\d)/.test(line.textContent) ? 2 * rowHeight : rowHeight,
    );
    renderGadgets({ gadgets: gadgets(80), table: drawingInView() });
    // When the table is scrolled far down, to a row taken to be as tall as the mean of those measured
    await scrollTo(1500);
    // Then once the rows above it are drawn and measured, the table is scrolled to keep it in view
    await waitFor(() => {
      expect(box().scrollTop).toBeGreaterThan(1500);
    });
    // The thirty-sixth, where the first rows' mean height of 41 pixels put the top, nineteen rows
    // below the sixteen measured
    expect(rowAtTop()).toMatch(/^Gadget g35/);
  });

  it("measures rows again when they change height without being drawn again", async () => {
    // Given the table scrolled to the twenty-first row
    let height = rowHeight;
    const { resized } = layOut(boxHeight, () => height);
    renderGadgets({ gadgets: gadgets(50), table: drawingInView() });
    await scrollTo(headerHeight + 20 * rowHeight);
    expect(rowAtTop()).toMatch(/^Gadget g20/);
    // When every row grows to twice its height, as when its words wrap anew
    height = 2 * rowHeight;
    await resized();
    // Then the rows drawn are measured again, and the twenty-first is kept at the top
    await waitFor(() => {
      expect(rowAtTop()).toMatch(/^Gadget g20/);
    });
    expect(box().scrollTop).toBeGreaterThan(headerHeight + 20 * rowHeight);
  });

  it("settles on rows whose heights hold fractions of a pixel, far past those measured", async () => {
    // Given rows of three heights, none a whole number of pixels, the first twenty or so measured
    layOut(boxHeight, (line) => {
      if (/Gadget g\d[13579]/.test(line.textContent)) return 30.5;
      return /Gadget g\d[048]/.test(line.textContent) ? 45.5 : 38.17;
    });
    renderGadgets({ gadgets: gadgets(150), table: drawingInView() });
    await scrollTo(600);
    // When the table jumps far down, then scrolls on, past rows never measured
    for (let top = 4000; top <= 4600; top += 23) {
      await scrollTo(top);
    }
    // Then it settles on the rows there
    await waitFor(() => {
      expect(gadgetRows().at(-1)).toMatch(/^Gadget g1[0-4]\d$/);
    });
  });

  it("opens at its top when its rows fit only until they're measured", async () => {
    // Given rows taken to fit the box before they're measured, though they're taller
    layOut(boxHeight, () => 3 * rowHeight);
    renderGadgets({ gadgets: gadgets(4), table: drawingInView() });
    await act(nextFrame);
    // Then the table can scroll, but hasn't
    expect(box().scrollHeight).toBeGreaterThan(boxHeight);
    expect(box().scrollTop).toBe(0);
  });

  it("stays at its end as the rows there are measured", async () => {
    // Given rows from the twentieth on twice as tall as the first
    layOut(boxHeight, (line) =>
      /Gadget g([2-9]\d)/.test(line.textContent) ? 2 * rowHeight : rowHeight,
    );
    renderGadgets({ gadgets: gadgets(80), table: drawingInView() });
    // When the table is scrolled to its end, as the first rows' heights put it
    await scrollTo(box().scrollHeight - boxHeight);
    // Then once the rows there are drawn and measured, it is still at its end
    await waitFor(() => {
      expect(gadgetRows().at(-1)).toBe("Gadget g79");
    });
    expect(box().scrollTop).toBe(box().scrollHeight - boxHeight);
  });

  it("draws the table itself only once while it scrolls", async () => {
    // Given the table drawn and laid out
    layOut(boxHeight);
    renderGadgets({ gadgets: gadgets(50), table: drawingInView() });
    await act(nextFrame);
    const drawn = vi.mocked(gridRows).mock.calls.length;
    // When it scrolls far, drawing other rows
    await scrollTo(headerHeight + 30 * rowHeight);
    await waitFor(() => {
      expect(gadgetRows()).toContain("Gadget g30");
    });
    // Then only the rows are drawn again, not the table
    expect(vi.mocked(gridRows).mock.calls.length).toBe(drawn);
  });

  it("draws and focuses a row not drawn that an arrow key moves to", async () => {
    // Given the last row drawn's cell with focus
    layOut(boxHeight);
    renderGadgets({ gadgets: gadgets(50), table: drawingInView() });
    const last = gadgetRows().at(-1) as string;
    const next = `Gadget g${String(Number(last.slice(-2)) + 1)}`;
    expect(screen.queryByText(next)).toBeNull();
    await userEvent.click(cellOf(last, 1));
    // When ArrowDown is pressed
    await userEvent.keyboard("{ArrowDown}");
    // Then the next row is drawn, and its cell has focus
    await waitFor(() => {
      expect(document.activeElement).toBe(cellOf(next, 1));
    });
  });

  it("moves past a row's end with Tab to the next row, drawn for it", async () => {
    layOut(boxHeight);
    renderGadgets({ gadgets: gadgets(50), table: drawingInView() });
    const last = gadgetRows().at(-1) as string;
    const next = `Gadget g${String(Number(last.slice(-2)) + 1)}`;
    const cells = within(
      screen.getByText(last).closest("tr") as HTMLElement,
    ).getAllByRole("gridcell");
    await userEvent.click(cells.at(-1) as HTMLElement);
    await userEvent.tab();
    await waitFor(() => {
      expect(document.activeElement).toBe(cellOf(next, 0));
    });
  });

  it("goes to the last cell with Ctrl+End and back to the first with Ctrl+Home", async () => {
    // Given the first cell with focus
    layOut(boxHeight);
    renderGadgets({ gadgets: gadgets(50), table: drawingInView() });
    await userEvent.click(cellOf("Gadget g00", 1));
    // When Ctrl+End is pressed, the last row, the empty one, is drawn, and its last cell has focus
    await userEvent.keyboard("{Control>}{End}{/Control}");
    const empty = screen.getByRole("row", { name: "New gadget" });
    await waitFor(() => {
      expect(document.activeElement).toBe(
        within(empty).getAllByRole("gridcell").at(-1),
      );
    });
    // And Ctrl+Home goes back to the first cell
    await userEvent.keyboard("{Control>}{Home}{/Control}");
    await waitFor(() => {
      expect(document.activeElement).toBe(cellOf("Gadget g00", 0));
    });
  });

  it("keeps the selected cell's row drawn, and so in the tab order, while scrolled away", async () => {
    // Given the third row's cell selected
    layOut(boxHeight);
    renderGadgets({ gadgets: gadgets(50), table: drawingInView() });
    await userEvent.click(cellOf("Gadget g02", 1));
    // When the table is scrolled far from it
    await scrollTo(headerHeight + 40 * rowHeight);
    // Then its row is still drawn, between the room of rows not drawn, with the cell in the tab order
    expect(gadgetRows()[0]).toBe("Gadget g02");
    expect(cellOf("Gadget g02", 1).tabIndex).toBe(0);
    expect(gaps()).toHaveLength(2);
  });

  it("keeps the row being edited drawn while scrolled away", async () => {
    // Given the third row's code being edited
    layOut(boxHeight);
    renderGadgets({ gadgets: gadgets(50), table: drawingInView() });
    await userEvent.dblClick(cellOf("Gadget g02", 1));
    const editor = await within(
      screen.getByText("Gadget g02").closest("tr") as HTMLElement,
    ).findByRole("textbox");
    // When the table is scrolled far from it
    await scrollTo(headerHeight + 40 * rowHeight);
    // Then the editor is still open
    expect(editor.isConnected).toBe(true);
  });

  it("keeps the row whose menu is open drawn, with its menu, while scrolled away", async () => {
    // Given the sixth row's menu opened by a right-click, the selected cell left in the first
    layOut(boxHeight);
    renderGadgets({ gadgets: gadgets(50), table: drawingInView() });
    fireEvent.contextMenu(cellOf("Gadget g05", 1), {
      clientX: 40,
      clientY: 60,
    });
    const menu = await screen.findByRole("menu");
    // When the table is scrolled far from it
    await scrollTo(headerHeight + 40 * rowHeight);
    // Then the row and its menu are still there
    expect(gadgetRows().slice(0, 2)).toEqual(["Gadget g00", "Gadget g05"]);
    expect(menu.isConnected).toBe(true);
  });

  it("draws every row to print, and those in view again after", () => {
    layOut(boxHeight);
    renderGadgets({ gadgets: gadgets(50), table: drawingInView() });
    act(() => {
      window.dispatchEvent(new Event("beforeprint"));
    });
    expect(gadgetRows()).toHaveLength(50);
    act(() => {
      window.dispatchEvent(new Event("afterprint"));
    });
    expect(gadgetRows().length).toBeLessThan(50);
  });
});

// Gadgets grouped by whether their number is even.
const byHalf: RowGrouping<Gadget> = {
  key: "half",
  label: "Half",
  holds: "names",
  of: ({ id }) => [
    Number(id.slice(1)) % 2 === 0
      ? { key: "even", label: "Even", rank: 0 }
      : { key: "odd", label: "Odd", rank: 1 },
  ],
};

describe("the rows assistive technology hears", () => {
  it("counts the header, each group's heading, rows and total, and the total at the foot", () => {
    // Given four gadgets in two groups, each with a total, and a total at the foot
    renderGadgets({
      gadgets: gadgets(4),
      table: drawingInView({
        groupings: [byHalf],
        totals: {
          label: "Total",
          overall: "All",
          cell: (summed) => summed.length,
        },
      }),
      view: { ...emptyView, grouping: "half" },
    });
    // Then each row is numbered in order, and the grid counts them all
    const grid = screen.getByRole("grid");
    const rows = within(grid).getAllByRole("row");
    expect(rows.map((row) => row.getAttribute("aria-rowindex"))).toEqual(
      rows.map((_, index) => String(index + 1)),
    );
    expect(grid.getAttribute("aria-rowcount")).toBe(String(rows.length));
    expect(rows.map((row) => row.textContent.slice(0, 4))).toEqual([
      expect.any(String),
      "Even",
      "Gadg",
      "Gadg",
      "Tota",
      "Odd2",
      "Gadg",
      "Gadg",
      "Tota",
      expect.any(String),
      "All4",
    ]);
  });

  it("leaves out the Live row under a record's draft, which it doesn't hear", () => {
    // Given the second gadget changed by a draft, with its Live row under it
    renderGadgets({
      gadgets: gadgets(3).map((one) =>
        one.id === "g01"
          ? {
              ...one,
              name: "Renamed",
              draft: {
                ...waiting,
                action: "changed" as const,
                changed: ["name"],
                live: { name: "Gadget g01", values: {}, links: {} },
              },
            }
          : one,
      ),
      table: drawingInView(),
    });
    const live = document.querySelectorAll("tbody > tr[aria-hidden]");
    expect(live).toHaveLength(1);
    expect(live[0]?.hasAttribute("aria-rowindex")).toBe(false);
    // Then the rows heard are numbered in order without it, and counted without it
    const grid = screen.getByRole("grid");
    const rows = within(grid).getAllByRole("row");
    expect(rows.map((row) => row.getAttribute("aria-rowindex"))).toEqual([
      "1",
      "2",
      "3",
      "4",
      "5",
    ]);
    expect(grid.getAttribute("aria-rowcount")).toBe("5");
  });

  it("numbers each column, and counts them", () => {
    renderGadgets({ gadgets: gadgets(1), table: drawingInView() });
    const grid = screen.getByRole("grid");
    const header = within(grid).getAllByRole("columnheader");
    expect(header.map((cell) => cell.getAttribute("aria-colindex"))).toEqual(
      header.map((_, index) => String(index + 1)),
    );
    expect(grid.getAttribute("aria-colcount")).toBe(String(header.length));
    const cells = within(cellOf("Gadget g00", 0).closest("tr") as HTMLElement)
      .getAllByRole("gridcell")
      .map((cell) => cell.getAttribute("aria-colindex"));
    expect(cells).toEqual(cells.map((_, index) => String(index + 1)));
  });
});
