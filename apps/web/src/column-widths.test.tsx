// SPDX-License-Identifier: Apache-2.0

// Tests for the widths people set a table's columns to, from the keyboard, a column's menu or a drag
// of its header's edge, with a made-up kind of record, gadgets.

import { MantineProvider } from "@mantine/core";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { gridRows } from "./grid-row.tsx";
import { RecordGrid } from "./record-grid.tsx";
import { type View, emptyView } from "./table-view.ts";
import { frozenPlace, startingWidths, testTheme } from "./test-support.tsx";
import {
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
      fields: [
        {
          ...colour,
          draft: {
            state: "waiting",
            madeBy: null,
            madeAt: null,
            action: "changed",
            changed: ["name", "multiple"],
            live: { name: "Hue", multiple: true },
          },
        },
      ],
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
    expect(lastWidth()).toBe("var(--column-width-3)");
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

    // Then Code keeps its width, and the last column takes the room while the edge moves
    expect([widthOf(1), widthOf(2), widthOf(-1)]).toEqual([
      "100px",
      "var(--column-width-2)",
      "auto",
    ]);
    fireEvent.pointerUp(edge, { pointerId: 1 });
    expect([widthOf(1), widthOf(-1)]).toEqual([
      "auto",
      "var(--column-width-3)",
    ]);
  });

  it("keeps a column taking the room to spare as wide as it was once a column after it is let go, or set a step wider, so no edge moves", async () => {
    // Given a code too long for its column, which takes the room to spare, drawn a fraction of a
    // pixel wider than a whole width
    measuredAs(1000, 100.4);
    const onView = vi.fn();
    renderGadgets({
      gadgets: [gadget("g1", { code: "C".repeat(40) })],
      onView,
    });

    // When the edge of Colour, after it, is dragged and let go
    const edge = grabbable(edgeOf("Colour"));
    fireEvent.pointerDown(edge, { pointerId: 1, clientX: 100 });
    fireEvent.pointerMove(edge, { pointerId: 1, clientX: 80 });
    fireEvent.pointerUp(edge, { pointerId: 1 });

    // Then Code keeps the width it had, in whole pixels as a view keeps it, as Colour takes its own
    expect(onView).toHaveBeenLastCalledWith(
      expect.objectContaining({ widths: { code: 100, f1: 80 } }),
    );

    // And so it does for Colour set a step wider
    headerOf("Colour").focus();
    await userEvent.keyboard("{Shift>}{Alt>}{ArrowRight}{/Alt}{/Shift}");
    expect(onView).toHaveBeenLastCalledWith(
      expect.objectContaining({ widths: { code: 100, f1: 116 } }),
    );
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
    expect(onView).toHaveBeenLastCalledWith(emptyView);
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
