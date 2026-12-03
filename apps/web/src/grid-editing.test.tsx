// SPDX-License-Identifier: Apache-2.0

// Tests for editing the shared table's cells, with a made-up kind of record, gadgets.

import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { RecordActions } from "./record-table.ts";
import { formatDay } from "./day-formats.ts";
import { recordCell } from "./test-support.tsx";
import {
  type Gadget,
  type GadgetChange,
  actions,
  gadget,
  gadgetTable,
  nameThen,
  nextColumn,
  renderGadgets,
  site,
} from "./test-gadgets.tsx";

describe("Tab across a new row", () => {
  const typeNameAndTab = async () => {
    act(() => {
      document.getElementById("cell-new-0-name")?.focus();
    });
    await userEvent.keyboard("Widget{Tab}");
  };
  const focusMovesToNext = () =>
    waitFor(() => {
      expect(document.activeElement?.id).toBe("cell-new-0-next");
    });

  it("moves onto a checkbox without changing it, closing the cell it left", async () => {
    const add =
      vi.fn<RecordActions<Gadget, GadgetChange, GadgetChange>["add"]>();
    renderGadgets({
      gadgets: [],
      fields: [],
      table: nameThen(nextColumn("flag")),
      given: actions({ add }),
    });
    await typeNameAndTab();
    await focusMovesToNext();
    expect(screen.queryByRole("textbox", { name: "Name" })).toBeNull();
    await userEvent.keyboard("{Enter}");
    expect(add.mock.calls.at(0)?.[0].map(({ request }) => request)).toEqual([
      { name: "Widget", next: false },
    ]);
  });

  it("leaves a checkbox's cell blank in the empty row, showing its box once something is typed", async () => {
    renderGadgets({
      gadgets: [],
      fields: [],
      table: nameThen(nextColumn("flag")),
      given: actions({}),
    });
    const box = () =>
      document
        .getElementById("cell-new-0-next")
        ?.querySelector('input[type="checkbox"]');
    expect(box()).toBeNull();
    await typeNameAndTab();
    await waitFor(() => {
      expect(box()).not.toBeNull();
    });
  });

  it("lays out a date's digits as they are typed, and shows a date once left", async () => {
    renderGadgets({
      gadgets: [],
      fields: [],
      table: nameThen(nextColumn("date")),
    });
    act(() => {
      document.getElementById("cell-new-0-next")?.focus();
    });
    await userEvent.keyboard("203009");
    const editor = screen.getByRole<HTMLInputElement>("textbox", {
      name: "Next",
    });
    expect(editor.value).toBe("2030-09");
    await userEvent.keyboard("01{Tab}");
    expect(document.getElementById("cell-new-0-next")?.textContent).toContain(
      formatDay("2030-09-01"),
    );
  });

  it("leaves a date's other digits and the cursor in place when a digit in the middle is deleted", async () => {
    renderGadgets({
      gadgets: [],
      fields: [],
      table: nameThen(nextColumn("date")),
    });
    act(() => {
      document.getElementById("cell-new-0-next")?.focus();
    });
    await userEvent.keyboard("20261108");
    const editor = screen.getByRole<HTMLInputElement>("textbox", {
      name: "Next",
    });
    editor.setSelectionRange("2026".length, "2026".length);
    await userEvent.keyboard("{Backspace}");
    expect([editor.value, editor.selectionStart]).toEqual(["202-11-08", 3]);
    await userEvent.keyboard("7");
    expect([editor.value, editor.selectionStart]).toEqual(["2027-11-08", 4]);
  });

  it("ignores a digit typed in the middle of a date that holds all its digits", async () => {
    renderGadgets({
      gadgets: [],
      fields: [],
      table: nameThen(nextColumn("date")),
    });
    act(() => {
      document.getElementById("cell-new-0-next")?.focus();
    });
    await userEvent.keyboard("20261108");
    const editor = screen.getByRole<HTMLInputElement>("textbox", {
      name: "Next",
    });
    editor.setSelectionRange("2026-1".length, "2026-1".length);
    await userEvent.keyboard("0");
    expect([editor.value, editor.selectionStart]).toEqual(["2026-11-08", 6]);
  });

  it("moves onto a read-only cell, closing the cell it left", async () => {
    renderGadgets({
      gadgets: [],
      fields: [],
      table: nameThen({ ...nextColumn("text"), readOnly: true }),
    });
    await typeNameAndTab();
    await focusMovesToNext();
    expect(screen.queryByRole("textbox", { name: "Name" })).toBeNull();
    expect(screen.getByText("Widget")).toBeTruthy();
  });
});

describe("a refused value", () => {
  it("keeps a record's value when clearing it is refused, leaving the row as it was", async () => {
    const update = vi.fn();
    renderGadgets({ gadgets: [gadget("g1")], given: actions({ update }) });
    act(() => {
      document.getElementById("cell-g1-name")?.focus();
    });
    await userEvent.keyboard("{Delete}");
    // The row is as it was, so nothing is named or marked in it.
    expect(screen.queryByRole("alert")).toBeNull();
    const cell = document.getElementById("cell-g1-name");
    expect(cell?.textContent).toContain("Gadget g1");
    expect(cell?.className).not.toContain("recordProblemCell");
    expect(cell?.getAttribute("aria-invalid")).toBeNull();
    expect(update).not.toHaveBeenCalled();
  });

  it("marks a choice editor whose choice is refused, described by the problem under the row", async () => {
    renderGadgets({
      gadgets: [gadget("g1")],
      table: gadgetTable((_values, _others, changed) =>
        changed === "f1" ? { message: "Not that colour" } : undefined,
      ),
    });
    act(() => {
      document.getElementById("cell-g1-f1")?.focus();
    });
    await userEvent.keyboard("Teal{Enter}");
    const editor = screen.getByRole("textbox", { name: "Colour" });
    expect(editor.getAttribute("aria-invalid")).toBe("true");
    expect(editor.className).toContain("recordEditorInvalid");
    const alert = screen.getByRole("alert");
    expect(editor.getAttribute("aria-describedby")).toBe(alert.id);
  });

  it("marks a web link's address when the link is refused, described by the problem under the row", async () => {
    renderGadgets({
      gadgets: [gadget("g1")],
      fields: [site],
      table: gadgetTable((_values, _others, changed) =>
        changed === "f2" ? { message: "Not that site" } : undefined,
      ),
    });
    act(() => {
      document.getElementById("cell-g1-f2")?.focus();
    });
    await userEvent.keyboard("{Enter}");
    await userEvent.type(
      await screen.findByRole("textbox", { name: "Address" }),
      "example.test{Enter}",
    );
    const address = screen.getByRole("textbox", { name: "Address" });
    expect(address.getAttribute("aria-invalid")).toBe("true");
    expect(
      screen
        .getByRole("form", { name: "Site" })
        .getAttribute("aria-describedby"),
    ).toBe(screen.getByRole("alert").id);
  });

  it("describes an editor by a new row's mark only while the mark is shown", async () => {
    renderGadgets({
      gadgets: [gadget("g1")],
      table: gadgetTable((values) =>
        values.code === "G1"
          ? { message: "Another gadget has that code", column: "code" }
          : undefined,
      ),
    });
    act(() => {
      document.getElementById("cell-new-0-code")?.focus();
    });
    await userEvent.keyboard("G1{Tab}{Escape}");
    const cell = document.getElementById("cell-new-0-code");
    expect(cell?.getAttribute("aria-invalid")).toBe("true");
    expect(cell?.className).toContain("recordProblemCell");
    act(() => {
      cell?.focus();
    });
    await userEvent.keyboard("{F2}");
    const editor = screen.getByRole("textbox", { name: "Code" });
    const named = document.getElementById(
      editor.getAttribute("aria-describedby") ?? "",
    );
    expect(named?.textContent).toBe("Another gadget has that code");
  });

  it("describes no first-column editor by a mark hidden while it is edited", async () => {
    renderGadgets({ gadgets: [] });
    act(() => {
      document.getElementById("cell-new-0-name")?.focus();
    });
    await userEvent.keyboard("Far too long a name{Tab}{Escape}");
    act(() => {
      document.getElementById("cell-new-0-name")?.focus();
    });
    await userEvent.keyboard("{F2}");
    const editor = screen.getByRole("textbox", { name: "Name" });
    expect(editor.getAttribute("aria-invalid")).toBe("true");
    expect(editor.getAttribute("aria-describedby")).toBeNull();
  });

  it("clears a new row from the keyboard, putting focus on the row after it", async () => {
    renderGadgets({ gadgets: [] });
    act(() => {
      document.getElementById("cell-new-0-name")?.focus();
    });
    await userEvent.paste("Widget\tW1\nFar too long a name\tS1");
    const [first] = screen.getAllByRole("row", { name: "New gadget" });
    act(() => {
      (first?.querySelector("[role='gridcell']") as HTMLElement).focus();
    });
    await userEvent.keyboard("{Shift>}{F10}{/Shift}");
    await screen.findByRole("menuitem", { name: "Clear row" });
    await userEvent.keyboard("{ArrowDown}{Enter}");
    expect(screen.queryByText("Widget")).toBeNull();
    expect(document.activeElement?.closest("tr")?.textContent).toContain("S1");
  });
});

// A table of two gadgets, counting each time the second's name is read to be drawn.
function watchingTheSecondRow() {
  const otherRowReads = vi.fn();
  const base = gadgetTable();
  const table = {
    ...base,
    columnsFor: (...given: Parameters<typeof base.columnsFor>) =>
      base.columnsFor(...given).map((column) =>
        column.key === "name"
          ? {
              ...column,
              value: (record: Gadget) => {
                if (record.id === "g2") otherRowReads();
                return column.value(record);
              },
            }
          : column,
      ),
  };
  renderGadgets({ gadgets: [gadget("g1"), gadget("g2")], fields: [], table });
  act(() => {
    document.getElementById("cell-g1-name")?.focus();
  });
  otherRowReads.mockClear();
  return otherRowReads;
}

describe("starting an edit", () => {
  it.each([
    ["Enter", "{Enter}"],
    ["a key typed", "x"],
  ])(
    "draws only the row of the cell whose edit %s starts",
    async (_how, keys) => {
      // Given a table of two gadgets, with the first's name selected
      const otherRowReads = watchingTheSecondRow();
      // When the edit of the first gadget's name starts
      await userEvent.keyboard(keys);
      // Then its editor opens, and the second gadget's row isn't drawn again
      expect(screen.getByRole("textbox", { name: "Name" })).toBeDefined();
      expect(otherRowReads).not.toHaveBeenCalled();
    },
  );
});

describe("typing in a cell", () => {
  it("draws only the cell being typed in, not the table's other rows", async () => {
    // Given a table of two gadgets, watching when the second's name is read to be drawn
    const otherRowReads = vi.fn();
    const base = gadgetTable();
    const table = {
      ...base,
      columnsFor: (...given: Parameters<typeof base.columnsFor>) =>
        base.columnsFor(...given).map((column) =>
          column.key === "name"
            ? {
                ...column,
                value: (record: Gadget) => {
                  if (record.id === "g2") otherRowReads();
                  return column.value(record);
                },
              }
            : column,
        ),
    };
    renderGadgets({ gadgets: [gadget("g1"), gadget("g2")], fields: [], table });
    act(() => {
      document.getElementById("cell-g1-name")?.focus();
    });
    await userEvent.keyboard("{Enter}");
    otherRowReads.mockClear();

    // When several keys are typed into the first gadget's name
    await userEvent.keyboard("abc");

    // Then the second gadget's row isn't drawn again
    expect(screen.getByRole("textbox", { name: "Name" })).toHaveProperty(
      "value",
      "Gadget g1abc",
    );
    expect(otherRowReads).not.toHaveBeenCalled();
  });

  it("keeps what is typed when the editor is double-clicked, and saves it", async () => {
    // Given a gadget's name being typed
    const update = vi.fn();
    renderGadgets({
      gadgets: [gadget("g1")],
      fields: [],
      given: actions({ update }),
    });
    act(() => {
      document.getElementById("cell-g1-name")?.focus();
    });
    await userEvent.keyboard("{Enter}{Control>}a{/Control}Gizmo");

    // When the editor is double-clicked, then Enter is pressed
    await userEvent.dblClick(screen.getByRole("textbox", { name: "Name" }));
    expect(screen.getByRole("textbox", { name: "Name" })).toHaveProperty(
      "value",
      "Gizmo",
    );
    await userEvent.keyboard("{Enter}");

    // Then what was typed is saved
    expect(update).toHaveBeenCalledWith(expect.objectContaining({ id: "g1" }), {
      name: "Gizmo",
    });
  });

  it("keeps what is typed in a refused value's editor, and saves it whole once more is typed", async () => {
    // Given a code another gadget has typed and refused
    const update = vi.fn();
    renderGadgets({
      gadgets: [gadget("g1"), gadget("g2")],
      fields: [],
      table: gadgetTable((values, others, changed) =>
        changed === "code" && others().some(({ code }) => code === values.code)
          ? { message: "Another gadget has that code" }
          : undefined,
      ),
      given: actions({ update }),
    });
    act(() => {
      document.getElementById("cell-g1-code")?.focus();
    });
    await userEvent.keyboard("G2{Enter}");
    expect(screen.getByRole("alert").textContent).toBe(
      "Another gadget has that code",
    );
    expect(screen.getByRole("textbox", { name: "Code" })).toHaveProperty(
      "value",
      "G2",
    );

    // When more is typed and Enter is pressed
    await userEvent.keyboard("X{Enter}");

    // Then the whole of it is saved
    expect(update).toHaveBeenCalledWith(expect.objectContaining({ id: "g1" }), {
      code: "G2X",
    });
  });
});

describe("Enter in a new row", () => {
  it("opens the cell though the row holds something, and adds the row from the editor", async () => {
    // Given a new row with its name typed, on its next cell
    const add = vi.fn();
    renderGadgets({
      gadgets: [],
      fields: [],
      table: nameThen(nextColumn("text")),
      given: actions({ add }),
    });
    act(() => {
      document.getElementById("cell-new-0-name")?.focus();
    });
    await userEvent.keyboard("Widget{Tab}{Escape}");
    expect(document.activeElement?.id).toBe("cell-new-0-next");

    // When Enter is pressed
    await userEvent.keyboard("{Enter}");

    // Then the cell opens, and the row isn't added
    expect(document.activeElement?.id).toBe("cell-new-0-next-editor");
    expect(add).not.toHaveBeenCalled();

    // When Enter is pressed in its editor
    await userEvent.keyboard("{Enter}");

    // Then the row is added
    expect(add).toHaveBeenCalledOnce();
  });

  it("keeps a pasted row back, though another cell is saved, until the value refused is given", async () => {
    // Given a pasted row whose second value is no choice of its column
    const add = vi.fn();
    renderGadgets({
      gadgets: [],
      fields: [],
      table: nameThen(nextColumn("choice")),
      given: actions({ add }),
    });
    act(() => {
      document.getElementById("cell-new-0-name")?.focus();
    });
    await userEvent.paste("Widget\tNowhere");
    const refusal = screen.getByRole("alert").textContent;

    // When its name is opened and saved as it is
    await userEvent.keyboard("{Enter}{Enter}");

    // Then the row isn't added, and still names the value
    expect(add).not.toHaveBeenCalled();
    expect(screen.getByRole("alert").textContent).toBe(refusal);

    // When the value is left empty instead
    await userEvent.keyboard("{ArrowRight}{Delete}{Enter}{Enter}");

    // Then the row is added
    expect(add).toHaveBeenCalledOnce();
  });
});

describe("typing fast into a cell", () => {
  it.each([
    ["name", "text", "Wid", "Wid"],
    ["next", "date", "203009", "2030-09"],
    ["next", "choice", "Wid", "Wid"],
    ["next", "link", "exa", "exa"],
    ["name", "text", "Wi d", "Wi d"],
    ["next", "choice", "Wi d", "Wi d"],
  ] as const)(
    "keeps the keys typed into the %s cell, a %s, before its editor has focus",
    async (key, kind, typed, shown) => {
      renderGadgets({
        gadgets: [],
        fields: [],
        table: nameThen(nextColumn(kind)),
      });
      const cell = document.getElementById(`cell-new-0-${key}`) as HTMLElement;
      act(() => {
        cell.focus();
      });
      for (const one of typed) fireEvent.keyDown(cell, { key: one });
      const editor = () =>
        document.getElementById(`cell-new-0-${key}-editor`) as HTMLInputElement;
      await waitFor(() => {
        expect(editor().value).toBe(shown);
      });
    },
  );

  it("keeps a space typed into a ticking table's first cell, rather than ticking the row", async () => {
    // Given a table whose rows can be ticked, with Space on the first cell ticking its row
    const onTick = vi.fn();
    renderGadgets({
      gadgets: [gadget("g1")],
      fields: [],
      table: nameThen(nextColumn("text")),
      ticks: {
        ticked: new Set(),
        onTick,
        tickable: () => true,
        label: (one) => `Select ${one.name}`,
        allLabel: "Select all",
      },
    });
    const cell = recordCell("g1", "name") as HTMLElement;
    act(() => {
      cell.focus();
    });
    // When a name with a space is typed fast, before the cell's editor has focus
    for (const one of "Wi d") fireEvent.keyDown(cell, { key: one });
    // Then the space is in the name, and the row stays unticked
    await waitFor(() => {
      expect(
        (document.getElementById(`${cell.id}-editor`) as HTMLInputElement)
          .value,
      ).toBe("Wi d");
    });
    expect(onTick).not.toHaveBeenCalled();
  });

  // Keys typed into a cell with no pause between them, each going where a browser sends it: to the
  // cell, or its editor once that has focus, with its code and its default action, such as a form's
  // submit on Enter. Keys are written as user-event writes them, such as Gizmo{Enter}.
  const typeFastInto = async (cellId: string, keys: string) => {
    act(() => {
      document.getElementById(cellId)?.focus();
    });
    await userEvent.setup({ delay: null }).keyboard(keys);
  };

  // Keys that reach a cell itself, as they did before its editor had focus.
  const pressInCell = (
    cellId: string,
    typed: string,
    ...finishing: readonly string[]
  ) => {
    const cell = document.getElementById(cellId) as HTMLElement;
    act(() => {
      cell.focus();
    });
    for (const key of typed) fireEvent.keyDown(cell, { key });
    for (const key of finishing) fireEvent.keyDown(cell, { key });
  };

  it.each([
    ["Enter", "cell-g2-name"],
    ["Tab", "cell-g1-code"],
  ])(
    "saves what is typed when %s follows before the editor has focus, going on as it asks",
    async (finishing, next) => {
      // Given two gadgets
      const update = vi.fn();
      renderGadgets({
        gadgets: [gadget("g1"), gadget("g2")],
        fields: [],
        given: actions({ update }),
      });
      // When a name and the finishing key are typed before the editor has focus
      pressInCell("cell-g1-name", "Gizmo", finishing);
      // Then the name is saved, and focus goes on as the key asks
      expect(update).toHaveBeenCalledWith(
        expect.objectContaining({ id: "g1" }),
        { name: "Gizmo" },
      );
      await waitFor(() => {
        expect(document.activeElement?.id).toBe(next);
      });
    },
  );

  it("goes on to edit a new row's next cell when Tab follows before the editor has focus", async () => {
    // Given an empty new row
    renderGadgets({
      gadgets: [],
      fields: [],
      table: nameThen(nextColumn("text")),
    });
    // When a name and Tab are typed before the name's editor has focus
    pressInCell("cell-new-0-name", "Widget", "Tab");
    // Then the next cell's editor opens, and the row keeps the name
    await waitFor(() => {
      expect(document.activeElement?.id).toBe("cell-new-0-next-editor");
    });
    expect(document.getElementById("cell-new-0-name")?.textContent).toContain(
      "Widget",
    );
  });

  it("gives a new row's next cell's editor focus as Tab opens it, so a key typed at once lands there", async () => {
    // Given a new row's name being typed in its editor
    renderGadgets({
      gadgets: [],
      fields: [],
      table: nameThen(nextColumn("text")),
    });
    act(() => {
      document.getElementById("cell-new-0-name")?.focus();
    });
    fireEvent.keyDown(document.activeElement as HTMLElement, { key: "W" });
    await waitFor(() => {
      expect(document.activeElement?.id).toBe("cell-new-0-name-editor");
    });
    // When Tab is pressed in it
    fireEvent.keyDown(document.activeElement as HTMLElement, { key: "Tab" });
    // Then the next cell's editor has focus straight away, before any later key arrives
    expect(document.activeElement?.id).toBe("cell-new-0-next-editor");
  });

  it("names a refused value when Enter follows before the editor has focus", () => {
    // Given a code another gadget has
    const update = vi.fn();
    renderGadgets({
      gadgets: [gadget("g1"), gadget("g2")],
      fields: [],
      table: gadgetTable((values, others, changed) =>
        changed === "code" && others().some(({ code }) => code === values.code)
          ? { message: "Another gadget has that code" }
          : undefined,
      ),
      given: actions({ update }),
    });
    // When that code and Enter are typed before the editor has focus
    pressInCell("cell-g1-code", "G2", "Enter");
    // Then the refusal is named, and nothing is saved
    expect(screen.getByRole("alert").textContent).toBe(
      "Another gadget has that code",
    );
    expect(update).not.toHaveBeenCalled();
  });

  it("saves nothing when Enter or Tab follows a search for a choice that matches nothing", async () => {
    // Given a gadget with a choice column that offers no choices
    const update = vi.fn();
    renderGadgets({
      gadgets: [gadget("g1")],
      fields: [],
      table: nameThen(nextColumn("choice")),
      given: actions({ update }),
    });
    // When a search, Enter and Tab are typed fast
    await typeFastInto("cell-g1-next", "Wid{Enter}{Tab}");
    // Then the editor has closed, and the search is not saved as the choice
    await waitFor(() => {
      expect(document.getElementById("cell-g1-next-editor")).toBeNull();
    });
    expect(update).not.toHaveBeenCalled();
  });

  it.each([
    ["Enter", "{Enter}", "cell-g2-f1"],
    ["Tab", "{Tab}", "cell-g1-f1"],
    ["Shift+Tab", "{Shift>}{Tab}{/Shift}", "cell-g1-code"],
  ])(
    "picks the choice a search finds when %s is typed fast after it, going on as it asks",
    async (_, finishing, next) => {
      // Given a gadget with a Colour column offering Teal
      const update = vi.fn();
      renderGadgets({
        gadgets: [gadget("g1"), gadget("g2")],
        given: actions({ update }),
      });
      // When a search for Teal and the finishing key are typed fast
      await typeFastInto("cell-g1-f1", `Te${finishing}`);
      // Then Teal is saved, and focus goes on as the key asks
      await waitFor(() => {
        expect(update).toHaveBeenCalledWith(
          expect.objectContaining({ id: "g1" }),
          { values: { f1: ["c1"] } },
        );
      });
      await waitFor(() => {
        expect(document.activeElement?.id).toBe(next);
      });
    },
  );

  it("saves nothing when Enter or Tab reaches a choice cell itself, since its editor reads the search", () => {
    // Given a gadget with a Colour column offering Teal
    const update = vi.fn();
    renderGadgets({
      gadgets: [gadget("g1")],
      given: actions({ update }),
    });
    // When a search, Enter and Tab reach the cell itself, before its editor has focus
    pressInCell("cell-g1-f1", "Te", "Enter", "Tab");
    // Then the search is not saved as the choice
    expect(update).not.toHaveBeenCalled();
  });

  it("saves the address typed fast into a link cell when Enter follows", async () => {
    // Given a gadget with a Site column
    const update = vi.fn();
    renderGadgets({
      gadgets: [gadget("g1")],
      fields: [site],
      given: actions({ update }),
    });
    // When an address and Enter are typed fast
    await typeFastInto("cell-g1-f2", "example.com{Enter}");
    // Then the address is saved
    await waitFor(() => {
      expect(update).toHaveBeenCalledWith(
        expect.objectContaining({ id: "g1" }),
        {
          links: {
            f2: expect.objectContaining({
              address: expect.stringContaining("example.com") as string,
            }) as object,
          },
        },
      );
    });
  });

  it("closes the editor, saving nothing, when Escape follows before the editor has focus", async () => {
    // Given a gadget
    const update = vi.fn();
    renderGadgets({
      gadgets: [gadget("g1")],
      fields: [],
      given: actions({ update }),
    });
    // When part of a name and Escape are typed before the editor has focus
    pressInCell("cell-g1-name", "Giz", "Escape");
    // Then the editor closes, and the name is as it was
    await waitFor(() => {
      expect(document.getElementById("cell-g1-name-editor")).toBeNull();
    });
    expect(document.getElementById("cell-g1-name")?.textContent).toContain(
      "Gadget g1",
    );
    expect(update).not.toHaveBeenCalled();
  });
});
