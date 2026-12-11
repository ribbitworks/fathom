// SPDX-License-Identifier: Apache-2.0

// Tests for the widths people set a table's columns to, from the keyboard, a column's menu or a drag
// of its header's edge, with a made-up kind of record, gadgets.

import type { Field, List } from "@fathom/shared";
import { MantineProvider } from "@mantine/core";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { gridRows } from "./grid-row.tsx";
import { RecordGrid } from "./record-grid.tsx";
import { type View, emptyView } from "./table-view.ts";
import { frozenPlace, startingWidths, testTheme } from "./test-support.tsx";
import {
  type Gadget,
  actions,
  colour,
  colours,
  gadget,
  gadgetTable,
  renderGadgets,
} from "./test-gadgets.tsx";

// The table's rows, counted each time the table is drawn, so a test can show a drag draws none.
vi.mock("./grid-row.tsx", async (actual) => {
  const module = await actual<typeof import("./grid-row.tsx")>();
  return { ...module, gridRows: vi.fn(module.gridRows) };
});

describe("column widths", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  // Every header cell 100 pixels wide, starting at the page's left edge, in a table with `room`
  // pixels to show them.
  function measuredAs(room: number, width = 100) {
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue({
      width,
      left: 0,
    } as DOMRect);
    vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(room);
  }

  const renamed: Field["draft"] = {
    state: "waiting",
    madeBy: null,
    madeAt: null,
    action: "changed",
    changed: ["name", "multiple"],
    live: { name: "Hue", multiple: true },
  };

  const headerOf = (label: string) =>
    screen.getByRole("button", {
      name: (name) => name.startsWith(`${label} column`),
    });
  const edgeOf = (label: string) =>
    headerOf(label).closest("th")?.lastElementChild as HTMLElement;
  const setWidths = () =>
    startingWidths().map((width) => (width.endsWith("px") ? width : ""));
  const menuItem = async (label: string, name: string) => {
    await userEvent.click(headerOf(label));
    const menu = await screen.findByRole("menu", {
      name: (shown) => shown.startsWith(`${label} column`),
    });
    return within(menu).getByRole("menuitem", {
      name: (shown) => shown.startsWith(name),
    });
  };

  it("sets each column's width, and its live copy's, from the view, leaving the others to fit", () => {
    renderGadgets({
      gadgets: [gadget("g1")],
      view: { ...emptyView, widths: { f1: 240 } },
      fields: [{ ...colour, draft: renamed }],
    });
    expect(setWidths()).toEqual(["", "", "240px", "240px", ""]);
  });

  it("widens and narrows a column a step at a time with Shift, Alt and the arrow keys, without moving it", async () => {
    measuredAs(1000);
    const onView = vi.fn();
    renderGadgets({
      gadgets: [gadget("g1")],
      view: { ...emptyView, widths: { name: 200 } },
      onView,
    });
    headerOf("Code").focus();
    await userEvent.keyboard("{Shift>}{Alt>}{ArrowRight}{/Alt}{/Shift}");
    expect(onView).toHaveBeenLastCalledWith(
      expect.objectContaining({ widths: { name: 200, code: 116 } }),
    );
    headerOf("Name").focus();
    await userEvent.keyboard("{Shift>}{Alt>}{ArrowLeft}{/Alt}{/Shift}");
    expect(onView).toHaveBeenLastCalledWith(
      expect.objectContaining({ widths: { name: 184 } }),
    );
    await userEvent.keyboard("{Shift>}{ArrowLeft}{/Shift}");
    expect(onView).toHaveBeenCalledTimes(2);
  });

  it("offers Wider, Narrower, and, once set, Reset width in a column's menu", async () => {
    measuredAs(1000);
    const onView = vi.fn();
    renderGadgets({
      gadgets: [gadget("g1")],
      view: { ...emptyView, widths: { code: 64 } },
      onView,
    });
    await userEvent.click(await menuItem("Code", "Wider"));
    expect(onView).toHaveBeenLastCalledWith(
      expect.objectContaining({ widths: { code: 80 } }),
    );
    expect((await menuItem("Code", "Narrower")).hasAttribute("disabled")).toBe(
      true,
    );
    await userEvent.click(await menuItem("Code", "Reset width"));
    expect(onView).toHaveBeenLastCalledWith(
      expect.objectContaining({ widths: undefined }),
    );
    await userEvent.click(await menuItem("Colour", "Narrower"));
    expect(onView).toHaveBeenLastCalledWith(
      expect.objectContaining({ widths: { code: 64, f1: 84 } }),
    );
    expect(
      within(
        screen.getByRole("menu", {
          name: (shown) => shown.startsWith("Colour column"),
        }),
      ).queryByRole("menuitem", { name: "Reset width" }),
    ).toBe(null);
  });

  it("widens a frozen column only as far as keeps the frozen columns within half the table", async () => {
    measuredAs(200);
    const onView = vi.fn();
    renderGadgets({ gadgets: [gadget("g1")], onView });
    expect((await menuItem("Name", "Wider")).hasAttribute("disabled")).toBe(
      true,
    );
    await userEvent.keyboard("{Escape}");
    headerOf("Name").focus();
    await userEvent.keyboard("{Shift>}{Alt>}{ArrowRight}{/Alt}{/Shift}");
    expect(onView).toHaveBeenLastCalledWith(
      expect.objectContaining({ widths: { name: 100 } }),
    );
  });

  // The edge as a browser holds it: captured from a press until it is let go.
  function grabbable(edge: HTMLElement) {
    let captured = false;
    edge.setPointerCapture = () => {
      captured = true;
    };
    edge.hasPointerCapture = () => captured;
    return edge;
  }

  it("follows a drag of the header's edge, the view taking the width once it ends", () => {
    measuredAs(1000);
    const onView = vi.fn();
    renderGadgets({ gadgets: [gadget("g1")], onView });
    const edge = grabbable(edgeOf("Code"));
    vi.mocked(gridRows).mockClear();
    fireEvent.pointerDown(edge, { pointerId: 1, clientX: 100 });
    fireEvent.pointerMove(edge, { pointerId: 1, clientX: 160 });
    fireEvent.pointerMove(edge, { pointerId: 1, clientX: 170 });
    fireEvent.pointerMove(edge, { pointerId: 1, clientX: 160 });
    expect(setWidths()).toEqual(["", "160px", "", ""]);
    expect(onView).not.toHaveBeenCalled();
    expect(vi.mocked(gridRows)).not.toHaveBeenCalled();
    fireEvent.pointerUp(edge, { pointerId: 1 });
    expect(onView).toHaveBeenCalledTimes(1);
    expect(onView).toHaveBeenLastCalledWith(
      expect.objectContaining({ widths: { code: 160 } }),
    );
  });

  it("keeps a column taking the room to spare under the pointer while its edge is dragged, giving it the room again once reset", async () => {
    // Given a code too long for its column, which takes the room to spare
    measuredAs(1000);
    const onView = vi.fn();
    const table = (view: View) => (
      <MantineProvider theme={testTheme}>
        <RecordGrid
          records={[gadget("g1", { code: "C".repeat(40) })]}
          table={gadgetTable()}
          fields={[colour]}
          order={[]}
          lists={[colours]}
          canEdit
          canEditColumns={false}
          view={view}
          onView={onView}
          actions={actions()}
        />
      </MantineProvider>
    );
    const { rerender } = render(table(emptyView));
    const codeWidth = () =>
      document.querySelector<HTMLElement>('col[data-column="code"]')?.style
        .width;
    const lastWidth = () =>
      [...document.querySelectorAll("col")].at(-1)?.style.width;
    expect(codeWidth()).toBe("auto");

    // When its edge is dragged
    const edge = grabbable(edgeOf("Code"));
    fireEvent.pointerDown(edge, { pointerId: 1, clientX: 100 });
    fireEvent.pointerMove(edge, { pointerId: 1, clientX: 160 });

    // Then it is as wide as dragged, the last column taking the room in its place, and stays so
    // once the view takes the width
    expect(codeWidth()).toBe("var(--column-width-1)");
    expect(startingWidths()[1]).toBe("160px");
    expect(lastWidth()).toBe("auto");
    fireEvent.pointerMove(edge, { pointerId: 1, clientX: 150 });
    fireEvent.pointerUp(edge, { pointerId: 1 });
    expect([codeWidth(), lastWidth()]).toEqual([
      "var(--column-width-1)",
      "auto",
    ]);
    rerender(table({ ...emptyView, widths: { code: 150 } }));
    expect(codeWidth()).toBe("var(--column-width-1)");
    expect(lastWidth()).toBe("auto");

    // And once reset, it takes the room to spare again
    await userEvent.click(await menuItem("Code", "Reset width"));
    expect(onView).toHaveBeenLastCalledWith(
      expect.objectContaining({ widths: undefined }),
    );
    rerender(table(emptyView));
    expect(codeWidth()).toBe("auto");
  });

  it("holds a column taking the room to spare as wide as it is while a column after it is dragged, so the edge follows the pointer", () => {
    // Given a code too long for its column, which takes the room to spare
    measuredAs(1000);
    renderGadgets({ gadgets: [gadget("g1", { code: "C".repeat(40) })] });
    const widthOf = (place: number) =>
      [...document.querySelectorAll("col")].at(place)?.style.width;

    // When the edge of Colour, after it, is dragged
    const edge = grabbable(edgeOf("Colour"));
    fireEvent.pointerDown(edge, { pointerId: 1, clientX: 100 });
    fireEvent.pointerMove(edge, { pointerId: 1, clientX: 80 });

    // Then Code keeps its width, and the last column takes the room, until the view takes the width
    const held = ["100px", "var(--column-width-2)", "auto"];
    expect([widthOf(1), widthOf(2), widthOf(-1)]).toEqual(held);
    fireEvent.pointerUp(edge, { pointerId: 1 });
    expect([widthOf(1), widthOf(2), widthOf(-1)]).toEqual(held);
  });

  describe("a column that took the room to spare, once a column after it is set", () => {
    // Wider than a width set in a view may be; every other column is 100 pixels.
    const takerWidth = 1700.4;
    const latest: { view: View } = { view: emptyView };
    const onTheirWay: (() => void)[] = [];
    // Gives the table each view it asked for, in order, as the page's address does, a moment later.
    const viewArrives = () => {
      for (const arrive of onTheirWay.splice(0)) act(arrive);
    };

    // A code too long for its column, which takes the room to spare, before Colour, in a table whose
    // view arrives late.
    function Table({
      record = gadget("g1", { code: "C".repeat(40) }),
      fields = [colour],
      list = colours,
      shown,
    }: {
      record?: Gadget;
      fields?: Field[];
      list?: List;
      // A view shown in place of the table's own, such as a saved one.
      shown?: View;
    }) {
      const [view, setView] = useState<View>(emptyView);
      return (
        <MantineProvider theme={testTheme}>
          <RecordGrid
            records={[record]}
            table={gadgetTable()}
            fields={fields}
            order={[]}
            lists={[list]}
            canEdit
            canEditColumns={false}
            view={shown ?? view}
            onView={(next) => {
              latest.view = next;
              onTheirWay.push(() => {
                setView(next);
              });
            }}
            actions={actions()}
          />
        </MantineProvider>
      );
    }
    const columnOf = (key: string) =>
      document.querySelector<HTMLElement>(`col[data-placed="${key}"]`)?.style
        .width;
    const drag = (label: string, by: number) => {
      const edge = grabbable(edgeOf(label));
      fireEvent.pointerDown(edge, { pointerId: 1, clientX: 100 });
      fireEvent.pointerMove(edge, { pointerId: 1, clientX: 100 + by });
      fireEvent.pointerUp(edge, { pointerId: 1 });
    };
    const widen = async (label: string) => {
      headerOf(label).focus();
      await userEvent.keyboard("{Shift>}{Alt>}{ArrowRight}{/Alt}{/Shift}");
    };
    const kept = `${String(takerWidth)}px`;
    // Two choices cut when shown together.
    const twoLong: List = {
      ...colours,
      choices: ["c1", "c2"].map((id) => ({
        id,
        label: "A colour with a long name",
        description: "",
        retired: false,
      })),
    };

    beforeEach(() => {
      latest.view = emptyView;
      onTheirWay.length = 0;
      measuredAs(10_000);
      vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(
        function (this: Element) {
          const taker =
            this instanceof HTMLElement && this.style.width === "auto";
          return { width: taker ? takerWidth : 100, left: 0 } as DOMRect;
        },
      );
    });

    it("keeps exactly the width it had, in the table alone, until that column's width is reset", async () => {
      // Given Colour dragged narrower
      render(<Table />);
      expect(columnOf("code")).toBe("auto");
      drag("Colour", -20);
      expect(columnOf("code")).toBe(kept);
      viewArrives();

      // Then Code keeps its width, which the view doesn't hold
      expect(startingWidths()[1]).toBe(kept);
      expect(latest.view.widths).toEqual({ f1: 80 });

      // And resetting Colour alone gives Code the room again, with nothing left changed
      await userEvent.click(await menuItem("Colour", "Reset width"));
      expect(startingWidths()[1]).toBe(kept);
      viewArrives();
      expect(columnOf("code")).toBe("auto");
      expect(screen.queryByRole("button", { name: "Clear all" })).toBeNull();
      expect(screen.queryByRole("button", { name: "Views, changed" })).toBe(
        null,
      );
    });

    it("keeps it through one more step or drag, before and after the view takes each", async () => {
      render(<Table />);
      drag("Colour", -20);
      viewArrives();
      const keptThroughout = () => {
        expect(startingWidths()[1]).toBe(kept);
        viewArrives();
        expect(startingWidths()[1]).toBe(kept);
      };
      await widen("Colour");
      keptThroughout();
      drag("Colour", 30);
      keptThroughout();
      expect(latest.view.widths).toEqual({ f1: 130 });
    });

    it.each([
      ["from its start", false],
      ["once set", true],
    ])(
      "keeps it through two quick steps %s, the view taking neither until both are made",
      async (_when, set) => {
        render(<Table />);
        if (set) {
          drag("Colour", -20);
          viewArrives();
        }
        await widen("Colour");
        await widen("Colour");
        viewArrives();
        expect(columnOf("code")).toBe("var(--column-width-1)");
        expect(startingWidths()[1]).toBe(kept);
      },
    );

    it.each([
      ["hidden", { hidden: ["f1"] }],
      ["moved before it", { order: ["name", "f1", "code"] }],
      ["set by another view", { widths: { f1: 200 } }],
    ])(
      "lets it go for good once that column is %s, even when a later view sets the same width",
      (_how, change) => {
        // Given Code keeping its width beside Colour
        const { rerender } = render(<Table />);
        const start = startingWidths()[1];
        drag("Colour", -20);
        viewArrives();
        const dragged = latest.view;
        expect(startingWidths()[1]).toBe(kept);

        // When Colour is changed, then the view as dragged is shown again
        rerender(<Table shown={{ ...dragged, ...change }} />);
        expect(startingWidths()).not.toContain(kept);
        rerender(<Table shown={dragged} />);

        // Then Code has its start
        expect(startingWidths()[1]).toBe(start);
      },
    );

    it("keeps it through Back and Forward between the widths set", async () => {
      // Given Code keeping its width beside Colour, dragged then widened a step
      const { rerender } = render(<Table />);
      drag("Colour", -20);
      viewArrives();
      const dragged = latest.view;
      await widen("Colour");
      viewArrives();
      const widened = latest.view;

      // When the browser goes back a step, then forward
      rerender(<Table shown={dragged} />);
      const back = startingWidths()[1];
      rerender(<Table shown={widened} />);

      // Then Code keeps its width at each
      expect([back, startingWidths()[1]]).toEqual([kept, kept]);
    });

    it("gives it the room again once Clear all puts the widths back", async () => {
      render(<Table />);
      drag("Colour", -20);
      viewArrives();
      await userEvent.click(screen.getByRole("button", { name: "Clear all" }));
      viewArrives();
      expect(columnOf("code")).toBe("auto");
    });

    it("lets it be set and reset itself, back to its start", async () => {
      render(<Table />);
      const start = startingWidths()[1];
      drag("Colour", -20);
      viewArrives();
      drag("Code", 40);
      viewArrives();
      expect(latest.view.widths).toEqual({ f1: 80, code: 140 });
      await userEvent.click(await menuItem("Code", "Reset width"));
      viewArrives();
      expect(startingWidths()[1]).toBe(start);
    });

    it("goes back to its start once its own edge is double-clicked", () => {
      render(<Table />);
      const start = startingWidths()[1];
      drag("Colour", -20);
      viewArrives();
      fireEvent.doubleClick(edgeOf("Code"));
      expect(startingWidths()[1]).toBe(start);
    });

    it("keeps its own while another kept its width for a column further on, through a step of either", async () => {
      // Given Colour dragged, after Code, then Finish, after Shade, which is cut less than Code
      render(
        <Table
          record={gadget("g1", {
            code: "C".repeat(80),
            values: { f8: ["c1", "c2"] },
          })}
          fields={[
            colour,
            { ...colour, id: "f8", name: "Shade", multiple: true },
            { ...colour, id: "f9", name: "Finish" },
          ]}
          list={twoLong}
        />,
      );
      drag("Colour", -20);
      viewArrives();
      expect(columnOf("f8")).toBe("auto");
      drag("Finish", -20);
      viewArrives();

      // When each is widened a step
      for (const label of ["Colour", "Finish"]) {
        await widen(label);
        viewArrives();

        // Then Code and Shade keep their widths
        expect(startingWidths()[1]).toBe(kept);
        expect(startingWidths()[3]).toBe(kept);
      }
    });

    it("leaves a live copy beside it as wide as it was", () => {
      // Given Colour, its choices cut, with its live copy beside it, before Shade
      render(
        <Table
          record={gadget("g1", { values: { f1: ["c1", "c2"] } })}
          fields={[
            { ...colour, multiple: true, draft: renamed },
            { ...colour, id: "f9", name: "Shade" },
          ]}
          list={twoLong}
        />,
      );
      expect(columnOf("f1")).toBe("auto");
      const [, , , liveStart] = startingWidths();

      // When Shade is dragged
      drag("Shade", -20);
      viewArrives();

      // Then Colour alone keeps the width it had
      expect(startingWidths().slice(2, 5)).toEqual([
        `${String(takerWidth)}px`,
        liveStart,
        "80px",
      ]);
    });
  });

  it("keeps a dragged last column under the pointer on a table with no ⋯ column, an empty column after it taking the room", () => {
    // Given a table a reader can't change, with no ⋯ column
    measuredAs(1000);
    render(
      <MantineProvider theme={testTheme}>
        <RecordGrid
          records={[gadget("g1")]}
          table={gadgetTable()}
          fields={[colour]}
          order={[]}
          lists={[colours]}
          canEdit={false}
          canEditColumns={false}
          view={{ ...emptyView, widths: { f1: 120 } }}
          onView={vi.fn()}
          actions={actions()}
        />
      </MantineProvider>,
    );
    const widths = () =>
      [...document.querySelectorAll("col")].map(({ style }) => style.width);
    expect(widths().at(-1)).toBe("auto");

    // When its last column's edge is dragged
    const edge = grabbable(edgeOf("Colour"));
    fireEvent.pointerDown(edge, { pointerId: 1, clientX: 100 });
    fireEvent.pointerMove(edge, { pointerId: 1, clientX: 140 });

    // Then the column is as wide as dragged, and the empty column after it takes the room
    expect(widths().slice(-2)).toEqual(["var(--column-width-2)", "auto"]);
    expect(startingWidths()[2]).toBe("140px");
  });

  it("keeps the width reached when the browser cancels a drag", () => {
    measuredAs(1000);
    const onView = vi.fn();
    renderGadgets({ gadgets: [gadget("g1")], onView });
    const edge = grabbable(edgeOf("Code"));
    fireEvent.pointerDown(edge, { pointerId: 1, clientX: 100 });
    fireEvent.pointerMove(edge, { pointerId: 1, clientX: 180 });
    fireEvent.pointerCancel(edge, { pointerId: 1 });
    expect(onView).toHaveBeenLastCalledWith(
      expect.objectContaining({ widths: { code: 180 } }),
    );
  });

  it("changes nothing for a pointer moved before a press, a press with another button, or a press let go without moving", () => {
    measuredAs(1000);
    const onView = vi.fn();
    renderGadgets({ gadgets: [gadget("g1")], onView });
    const edge = grabbable(edgeOf("Code"));
    fireEvent.pointerMove(edge, { pointerId: 1, clientX: 500 });
    fireEvent.pointerDown(edge, { pointerId: 1, button: 2 });
    fireEvent.pointerMove(edge, { pointerId: 1, clientX: 500 });
    expect(setWidths()).toEqual(["", "", "", ""]);
    fireEvent.pointerDown(edge, { pointerId: 1, clientX: 100 });
    fireEvent.pointerUp(edge, { pointerId: 1 });
    expect(onView).not.toHaveBeenCalled();
  });

  it("refuses to drag the header whose edge is pressed, so the column never moves", () => {
    const onView = vi.fn();
    renderGadgets({
      gadgets: [gadget("g1")],
      onView,
    });
    const header = headerOf("Code").closest("th") as HTMLElement;
    fireEvent.pointerDown(grabbable(edgeOf("Code")), { pointerId: 1 });
    expect(fireEvent.dragStart(header)).toBe(false);
    fireEvent.drop(headerOf("Name").closest("th") as HTMLElement);
    expect(onView).not.toHaveBeenCalled();
  });

  it("moves the frozen columns after a frozen one as its edge is dragged", () => {
    measuredAs(1000);
    renderGadgets({
      gadgets: [gadget("g1")],
      view: { ...emptyView, frozen: 2 },
    });
    const edge = grabbable(edgeOf("Name"));
    fireEvent.pointerDown(edge, { pointerId: 1, clientX: 100 });
    fireEvent.pointerMove(edge, { pointerId: 1, clientX: 140 });
    expect(frozenPlace(headerOf("Code").closest("th"))).toBe("140px");
    const panel = screen.getByRole("grid").parentElement?.parentElement;
    expect(panel?.style.getPropertyValue("--frozen-width")).toBe("240px");
  });

  it("lets a column fit what it holds again once its edge is double-clicked", () => {
    const onView = vi.fn();
    renderGadgets({
      gadgets: [gadget("g1")],
      view: { ...emptyView, widths: { code: 300 } },
      onView,
    });
    fireEvent.click(edgeOf("Code"));
    fireEvent.doubleClick(edgeOf("Code"));
    expect(onView).toHaveBeenCalledTimes(1);
    expect(onView).toHaveBeenLastCalledWith(
      expect.objectContaining({ widths: undefined }),
    );
  });

  it("puts the widths back with Clear all, shown for a view that sets only widths, and with Clear view", async () => {
    const onView = vi.fn();
    renderGadgets({
      gadgets: [gadget("g1")],
      view: { ...emptyView, widths: { code: 300 } },
      onView,
    });
    await userEvent.click(screen.getByRole("button", { name: "Clear all" }));
    expect(onView).toHaveBeenLastCalledWith(
      expect.not.objectContaining({ widths: expect.anything() as unknown }),
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Views, changed" }),
    );
    await userEvent.click(
      await screen.findByRole("menuitem", { name: "Clear view" }),
    );
    expect(onView).toHaveBeenLastCalledWith(emptyView, false, true);
  });

  it("names the columns whose widths are set in the Views menu, putting them back", async () => {
    const onView = vi.fn();
    renderGadgets({
      gadgets: [gadget("g1")],
      view: { ...emptyView, widths: { code: 300, name: 200 } },
      onView,
    });
    await userEvent.click(
      screen.getByRole("button", { name: "Views, changed" }),
    );
    await userEvent.click(
      await screen.findByRole("menuitem", {
        name: "Widths: Name, Code, reset",
      }),
    );
    expect(onView).toHaveBeenLastCalledWith(
      expect.objectContaining({ widths: undefined }),
    );
  });
});
