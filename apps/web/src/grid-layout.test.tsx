// SPDX-License-Identifier: Apache-2.0

// Tests for where the shared table's columns sit, frozen or moved, with a made-up kind of record,
// gadgets.

import type { Field, List } from "@fathom/shared";
import { MantineProvider } from "@mantine/core";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { RecordGrid } from "./record-grid.tsx";
import { type View, emptyView } from "./table-view.ts";
import { frozenPlace, noop, testTheme, waiting } from "./test-support.tsx";
import {
  type Gadget,
  actions,
  colour,
  colours,
  gadget,
  gadgetColumns,
  gadgetTable,
  renderGadgets,
} from "./test-gadgets.tsx";

describe("frozen columns", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  // Every header cell 100 pixels wide, in a table with `room` pixels to show them.
  function measuredAs(room: { width: number }) {
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue({
      width: 100,
    } as DOMRect);
    vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockImplementation(
      () => room.width,
    );
  }

  const headerOf = (label: string) =>
    screen.getByRole("button", {
      name: (name) => name.startsWith(`${label} column`),
    });
  // Where a header cell sits, from the CSS variable its column's frozen place is kept in, or
  // nothing for a column not frozen.
  const leftOf = (label: string) => frozenPlace(headerOf(label).closest("th"));

  const changedColour: Field = {
    ...colour,
    draft: {
      state: "waiting",
      madeBy: null,
      madeAt: null,
      action: "changed",
      changed: ["name", "multiple"],
      live: { name: "Hue", multiple: true },
    },
  };

  it("sets each frozen cell, and a live copy beside one, where the columns before it end", () => {
    measuredAs({ width: 1000 });
    renderGadgets({
      gadgets: [gadget("g1")],
      view: { ...emptyView, frozen: 3 },
      fields: [changedColour],
    });
    expect(leftOf("Name")).toBe("0px");
    expect(leftOf("Code")).toBe("100px");
    expect(leftOf("Colour")).toBe("200px");
    const live = screen
      .getAllByRole("columnheader", { hidden: true })
      .find((cell) => cell.textContent.startsWith("Hue"));
    expect(frozenPlace(live)).toBe("300px");
  });

  it("freezes no more than half the room the table has, and fewer once it has less", async () => {
    // Every observer made, the table's and its rows', each told of a resize.
    const observers: (() => void)[] = [];
    const resized = () => {
      for (const observer of observers) observer();
    };
    const disconnect = vi.fn();
    vi.stubGlobal(
      "ResizeObserver",
      class {
        constructor(callback: () => void) {
          observers.push(callback);
        }
        observe = noop;
        disconnect = disconnect;
      },
    );
    const room = { width: 1000 };
    measuredAs(room);
    const { unmount } = renderGadgets({
      gadgets: [gadget("g1")],
      view: { ...emptyView, frozen: 3 },
    });
    expect(leftOf("Colour")).toBe("200px");
    room.width = 250;
    act(() => {
      resized();
    });
    expect(leftOf("Name")).toBe("0px");
    expect(leftOf("Code")).toBe("");
    await userEvent.click(headerOf("Code"));
    const freeze = await screen.findByRole("menuitem", {
      name: "Freeze up to this column",
    });
    expect(freeze.hasAttribute("disabled")).toBe(true);
    unmount();
    expect(disconnect).toHaveBeenCalled();
  });

  it("draws nothing of the table again on a resize that changes only its faded edges", () => {
    // Given a table whose code column counts each value it reads, frozen up to Colour
    // Every observer made, the table's and its rows', each told of a resize.
    const observers: (() => void)[] = [];
    const resized = () => {
      for (const observer of observers) observer();
    };
    vi.stubGlobal(
      "ResizeObserver",
      class {
        constructor(callback: () => void) {
          observers.push(callback);
        }
        observe = noop;
        disconnect = noop;
      },
    );
    const room = { width: 1000 };
    measuredAs(room);
    const read = vi.fn((one: Gadget) => one.code);
    const counting = gadgetTable();
    renderGadgets({
      gadgets: [gadget("g1"), gadget("g2")],
      table: {
        ...counting,
        columnsFor: (...given) => {
          const [name, code, ...rest] = counting.columnsFor(...given);
          return [name, { ...code, value: read }, ...rest] as ReturnType<
            typeof counting.columnsFor
          >;
        },
      },
      view: { ...emptyView, frozen: 3 },
    });
    const scroll = screen.getByRole("grid").parentElement as HTMLElement;
    read.mockClear();

    // When the table narrows, as a side panel beside it widens, with every column still fitting
    room.width = 980;
    act(() => {
      resized();
    });

    // Then nothing was drawn again
    expect(read).not.toHaveBeenCalled();
    expect(leftOf("Colour")).toBe("200px");

    // When it narrows until columns lie beyond its right edge
    Object.defineProperty(scroll, "scrollWidth", {
      value: 1200,
      configurable: true,
    });
    act(() => {
      resized();
    });

    // Then that edge fades, with the table not drawn again
    expect(read).not.toHaveBeenCalled();
    expect(document.querySelector('[data-side="after"]')).not.toBeNull();
  });

  it("keeps the frozen columns' edge at their end once a frozen column's width is reset, though the table is no wider", () => {
    // Given a frozen column set narrower, the table's room to spare taking what it left
    const name = { width: 97 };
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(
      () => name as DOMRect,
    );
    const table = (view: View) => (
      <MantineProvider theme={testTheme}>
        <RecordGrid
          records={[gadget("g1")]}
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
    const { rerender } = render(table({ ...emptyView, widths: { name: 97 } }));
    const edge = () =>
      screen
        .getByRole("grid")
        .parentElement?.parentElement?.style.getPropertyValue("--frozen-width");
    expect(edge()).toBe("97px");

    // When its width is reset
    name.width = 237;
    rerender(table(emptyView));

    // Then the edge is after it
    expect(edge()).toBe("237px");
  });

  it("leaves room beside names for the controls a row shows: the details button and the ⋯, or the ⋯ alone", () => {
    const controls = (showDetails: boolean) => {
      const { unmount } = renderGadgets({
        gadgets: [gadget("g1")],
        table: {
          ...gadgetTable(),
          ...(showDetails ? { showDetails: noop } : {}),
        },
      });
      const count = screen
        .getByRole("grid")
        .style.getPropertyValue("--row-controls-count");
      unmount();
      return count;
    };
    expect([controls(true), controls(false)]).toEqual(["2", "1"]);
  });

  it("draws every row, its live and total rows included, to the table's edge on a table with no ⋯ column, by a cell not read aloud", () => {
    const drafted = gadget("g1", {
      draft: {
        ...waiting,
        action: "changed",
        changed: ["name"],
        live: { ...waiting.live, name: "Live name" },
      },
    });
    render(
      <MantineProvider theme={testTheme}>
        <RecordGrid
          records={[drafted]}
          table={{
            ...gadgetTable(),
            totals: {
              label: "Total",
              overall: "All",
              cell: (summed) => summed.length,
            },
          }}
          fields={[colour]}
          order={[]}
          lists={[colours]}
          canEdit={false}
          canEditColumns={false}
          view={emptyView}
          onView={noop}
          actions={actions()}
        />
      </MantineProvider>,
    );
    const columns = document.querySelectorAll("col").length;
    const rows = [...document.querySelectorAll("tr")];
    expect(rows.map((row) => row.firstElementChild?.textContent)).toEqual([
      expect.stringContaining("Name"),
      expect.stringContaining("Gadget g1"),
      expect.stringContaining("Live name"),
      "All",
    ]);
    for (const row of rows) {
      expect(row.children).toHaveLength(columns);
      expect(row.lastElementChild?.getAttribute("aria-hidden")).toBe("true");
    }
  });

  describe("fades at an edge with more columns beyond it", () => {
    const scrolledTo = (
      scroll: HTMLElement,
      scrollLeft: number,
      widths = { clientWidth: 300, scrollWidth: 900 },
    ) => {
      Object.defineProperty(scroll, "clientWidth", {
        value: widths.clientWidth,
        configurable: true,
      });
      Object.defineProperty(scroll, "scrollWidth", {
        value: widths.scrollWidth,
        configurable: true,
      });
      scroll.scrollLeft = scrollLeft;
      fireEvent.scroll(scroll);
    };
    const fade = (side: string) =>
      document.querySelector(`[data-side="${side}"]`);

    it("fades the right edge while columns lie that way, and the left once scrolled", () => {
      renderGadgets({
        gadgets: [gadget("g1")],
        view: { ...emptyView, frozen: 0 },
      });
      const scroll = screen.getByRole("grid").parentElement as HTMLElement;

      scrolledTo(scroll, 0);
      expect(fade("after")).not.toBeNull();
      expect(fade("before")).toBeNull();

      scrolledTo(scroll, 600);
      expect(fade("after")).toBeNull();
      expect(fade("before")).not.toBeNull();
    });

    it("fades the right edge again once a resize leaves columns beyond it, after scrolling to the end", () => {
      // Given a table measured while scrolled to the middle, then scrolled to its right end
      // Every observer made, the table's and its rows', each told of a resize.
      const observers: (() => void)[] = [];
      const resized = () => {
        for (const observer of observers) observer();
      };
      vi.stubGlobal(
        "ResizeObserver",
        class {
          constructor(callback: () => void) {
            observers.push(callback);
          }
          observe = noop;
          disconnect = noop;
        },
      );
      renderGadgets({
        gadgets: [gadget("g1")],
        view: { ...emptyView, frozen: 0 },
      });
      const scroll = screen.getByRole("grid").parentElement as HTMLElement;
      scrolledTo(scroll, 300);
      act(() => {
        resized();
      });
      scrolledTo(scroll, 600);
      expect(fade("after")).toBeNull();

      // When a side panel widens, narrowing the table
      Object.defineProperty(scroll, "clientWidth", {
        value: 250,
        configurable: true,
      });
      act(() => {
        resized();
      });

      // Then the right edge fades again
      expect(fade("after")).not.toBeNull();
    });

    it("leaves the left edge to the frozen columns' shadow", () => {
      renderGadgets({ gadgets: [gadget("g1")] });
      const scroll = screen.getByRole("grid").parentElement as HTMLElement;

      scrolledTo(scroll, 40);

      expect(fade("before")).toBeNull();
    });
  });

  it("shadows the frozen columns' edge once the table scrolls sideways", () => {
    renderGadgets({ gadgets: [gadget("g1")] });
    const scroll = screen.getByRole("grid").parentElement as HTMLElement;
    const edge = scroll.nextElementSibling as HTMLElement;
    expect(edge.hasAttribute("data-scrolled")).toBe(false);
    scroll.scrollLeft = 40;
    fireEvent.scroll(scroll);
    expect(edge.hasAttribute("data-scrolled")).toBe(true);
  });

  it("freezes up to the first column as the table does to start", async () => {
    const onView = vi.fn();
    renderGadgets({
      gadgets: [gadget("g1")],
      view: { ...emptyView, frozen: 0 },
      onView,
    });
    await userEvent.click(headerOf("Name"));
    await userEvent.click(
      await screen.findByRole("menuitem", {
        name: "Freeze up to this column",
      }),
    );
    expect(onView).toHaveBeenLastCalledWith(
      expect.objectContaining({ frozen: undefined }),
    );
  });

  it("keeps a column moved into the frozen ones frozen, in the view", () => {
    const onView = vi.fn();
    renderGadgets({ gadgets: [gadget("g1")], onView });
    fireEvent.dragStart(headerOf("Code").closest("th") as HTMLElement);
    fireEvent.drop(headerOf("Name").closest("th") as HTMLElement);
    expect(onView).toHaveBeenLastCalledWith(
      expect.objectContaining({ order: ["code", "name", "f1"], frozen: 2 }),
    );
  });

  it("unfreezes a frozen column moved out, in the view", async () => {
    const onView = vi.fn();
    renderGadgets({ gadgets: [gadget("g1")], onView });
    headerOf("Name").focus();
    await userEvent.keyboard("{Alt>}{ArrowRight}{/Alt}");
    expect(onView).toHaveBeenLastCalledWith(
      expect.objectContaining({ order: ["code", "name", "f1"], frozen: 0 }),
    );
  });

  it("leaves no order in the view once a column is back in the table's own place", async () => {
    const onView = vi.fn();
    renderGadgets({
      gadgets: [gadget("g1")],
      view: { ...emptyView, order: ["code", "name", "f1"] },
      onView,
      order: ["name", "code", "f1"],
    });
    headerOf("Code").focus();
    await userEvent.keyboard("{Alt>}{ArrowRight}{/Alt}");
    expect(onView).toHaveBeenLastCalledWith(
      expect.objectContaining({ order: undefined }),
    );
  });

  it("places the columns in the view's order, even on a table that starts them in its own", () => {
    renderGadgets({
      gadgets: [gadget("g1")],
      table: { ...gadgetTable(), columnsFor: () => gadgetColumns([], [], []) },
      view: { ...emptyView, order: ["code", "name"] },
    });
    expect(
      headerOf("Code").compareDocumentPosition(headerOf("Name")) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("moves a column from the order a table starts them in, and leaves none once back", async () => {
    const onView = vi.fn();
    const table = {
      ...gadgetTable(),
      columnsFor: (fields: readonly Field[], lists: readonly List[]) =>
        gadgetColumns(fields, lists, ["code", "name"]),
    };
    const { rerender } = renderGadgets({
      gadgets: [gadget("g1")],
      table,
      onView,
      order: ["f1"],
    });
    headerOf("Code").focus();
    await userEvent.keyboard("{Alt>}{ArrowRight}{/Alt}");
    expect(onView).toHaveBeenLastCalledWith(
      expect.objectContaining({ order: ["name", "code", "f1"] }),
    );
    rerender(
      <MantineProvider theme={testTheme}>
        <RecordGrid
          records={[gadget("g1")]}
          table={table}
          fields={[colour]}
          order={["f1"]}
          lists={[colours]}
          canEdit
          canEditColumns={false}
          view={{ ...emptyView, order: ["name", "code", "f1"] }}
          onView={onView}
          actions={actions()}
        />
      </MantineProvider>,
    );
    headerOf("Code").focus();
    await userEvent.keyboard("{Alt>}{ArrowLeft}{/Alt}");
    expect(onView).toHaveBeenLastCalledWith(
      expect.objectContaining({ order: undefined }),
    );
  });

  it("keeps a column drafted to be removed in its place when another moves past it", async () => {
    const onView = vi.fn();
    renderGadgets({
      gadgets: [gadget("g1")],
      fields: [
        {
          ...colour,
          draft: {
            state: "waiting",
            madeBy: null,
            madeAt: null,
            action: "deleted",
            changed: [],
            live: {},
          },
        },
        { ...colour, id: "f2", name: "Shade" },
      ],
      view: { ...emptyView, show: "drafts" },
      onView,
      order: ["name", "code", "f1", "f2"],
    });
    headerOf("Code").focus();
    await userEvent.keyboard("{Alt>}{ArrowRight}{/Alt}");
    expect(onView).toHaveBeenLastCalledWith(
      expect.objectContaining({ order: ["name", "f2", "f1", "code"] }),
    );
  });

  it("keeps the rows where they are when the columns frozen or their widths change", () => {
    const sorted: View = {
      ...emptyView,
      sort: [{ key: "name", descending: false }],
    };
    const table = (gadgets: Gadget[], view: View) => (
      <MantineProvider theme={testTheme}>
        <RecordGrid
          records={gadgets}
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
    const names = () =>
      screen
        .getAllByRole("gridcell")
        .filter((cell) => cell.id.endsWith("-name"))
        .map((cell) => cell.textContent)
        .filter((text) => text !== "");
    const first = gadget("a", { name: "Alpha" });
    const second = gadget("b", { name: "Bravo" });
    const { rerender } = render(table([first, second], sorted));
    rerender(
      table([{ ...first, name: "Zulu" }, second], {
        ...sorted,
        frozen: 2,
        order: ["code", "name", "f1"],
        widths: { name: 200 },
      }),
    );
    expect(names()).toEqual(["Zulu", "Bravo"]);
  });
});
