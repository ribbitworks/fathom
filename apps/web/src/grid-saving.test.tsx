// SPDX-License-Identifier: Apache-2.0

// Tests for saving cells' values and adding new rows in the shared table, with a made-up kind of
// record, gadgets.

import { act, screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { plainTextNeeded } from "@fathom/shared";
import { describe, expect, it, type Mock, vi } from "vitest";
import { newRecordProblems } from "./grid-saving.ts";
import type { RecordActions } from "./record-table.ts";
import { rowActions } from "./test-support.tsx";
import {
  type Gadget,
  type GadgetChange,
  actions,
  colour,
  gadget,
  gadgetColumns,
  gadgetTable,
  nameThen,
  nextColumn,
  renderGadgets,
} from "./test-gadgets.tsx";

type AddGadgets = RecordActions<Gadget, GadgetChange, GadgetChange>["add"];

// Lets timers of no delay run, as leaving a new row waits for focus to land.
const settled = () =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });

describe("the empty row", () => {
  it("shows no starting value until something is typed in it, then shows and adds it", async () => {
    // Given a column that starts new rows on a value
    const add = vi.fn<AddGadgets>();
    renderGadgets({
      gadgets: [],
      fields: [],
      table: nameThen({ ...nextColumn("text"), newRowValue: () => "Starter" }),
      given: actions({ add }),
    });
    const next = () => document.getElementById("cell-new-0-next");
    expect(next()?.textContent).toBe("");

    // When a name is typed in the empty row
    act(() => {
      document.getElementById("cell-new-0-name")?.focus();
    });
    await userEvent.keyboard("Widget{Tab}{Escape}");

    // Then the starting value shows, and is added with the record
    expect(next()?.textContent).toBe("Starter");
    await userEvent.keyboard("{Enter}{Enter}");
    expect(add.mock.calls.at(0)?.[0].map(({ request }) => request)).toEqual([
      { name: "Widget", next: "Starter" },
    ]);
  });
  const startingTeal = {
    ...gadgetTable(),
    columnsFor: (...given: Parameters<typeof gadgetColumns>) =>
      gadgetColumns(...given).map((column) =>
        column.key === colour.id
          ? { ...column, newRowValue: () => ["c1"] }
          : column,
      ),
  };

  it("stays empty when its list is opened and left without a choice", async () => {
    // Given an empty row whose Colour starts on Teal
    const add = vi.fn();
    renderGadgets({
      gadgets: [gadget("g1")],
      table: startingTeal,
      given: actions({ add }),
    });

    // When its list is opened, then another row's cell selected
    act(() => {
      document.getElementById(`cell-new-0-${colour.id}`)?.focus();
    });
    await userEvent.keyboard("{Enter}");
    await screen.findByRole("listbox");
    await userEvent.click(screen.getByText("Gadget g1"));

    // Then the row holds nothing and names no problem
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.queryByText("Teal")).toBeNull();
    expect(add).not.toHaveBeenCalled();
  });

  it("stays empty, adding nothing, when Tab passes its last cell's list unchanged on a table without drafts", async () => {
    // Given an empty row whose last cell, Colour, starts on Teal, where values save at once
    const add = vi.fn();
    renderGadgets({
      gadgets: [],
      table: startingTeal,
      given: actions({ add }),
      withDrafts: false,
    });

    // When its list is opened and Tab pressed
    act(() => {
      document.getElementById(`cell-new-0-${colour.id}`)?.focus();
    });
    await userEvent.keyboard("{Enter}");
    await screen.findByRole("listbox");
    await userEvent.keyboard("{Tab}");
    await settled();

    // Then nothing is added and the row holds nothing
    expect(add).not.toHaveBeenCalled();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.queryByText("Teal")).toBeNull();
  });
});

describe("problems with a row", () => {
  it("refuses a name with a character that turns the words after it round, saving nothing", async () => {
    const update = vi.fn();
    renderGadgets({ gadgets: [gadget("g1")], given: actions({ update }) });
    act(() => {
      document.getElementById("cell-g1-name")?.focus();
    });
    await userEvent.keyboard("Ab\u202Ecd{Tab}");
    expect(screen.getByRole("alert").textContent).toBe(plainTextNeeded);
    expect(update).not.toHaveBeenCalled();
  });

  it("names a value its first column cannot take in that cell, and marks the editor", async () => {
    const update = vi.fn();
    renderGadgets({ gadgets: [gadget("g1")], given: actions({ update }) });
    act(() => {
      document.getElementById("cell-g1-name")?.focus();
    });
    await userEvent.keyboard("Far too long a name{Tab}");
    const alert = screen.getByRole("alert");
    expect(alert.textContent).toBe(
      "Name is too long. Use 10 characters or fewer.",
    );
    const editor = screen.getByRole("textbox", { name: "Name" });
    expect(editor.getAttribute("aria-invalid")).toBe("true");
    expect(editor.getAttribute("aria-describedby")).toBe(alert.id);
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("alert")).toBeNull();
    expect(update).not.toHaveBeenCalled();
  });

  it("marks the editor of a refused value in a later column, names it under the row, and leaves the row as it was once the cell is left", async () => {
    const recordProblem = vi.fn(
      (_values: unknown, _others: unknown, changed?: string) =>
        changed === "code" ? { message: "Codes are fixed" } : undefined,
    );
    renderGadgets({
      gadgets: [gadget("g1")],
      table: gadgetTable(recordProblem),
    });
    act(() => {
      document.getElementById("cell-g1-code")?.focus();
    });
    await userEvent.keyboard("NEW{Tab}");
    const editor = screen.getByRole("textbox", { name: "Code" });
    expect(editor.getAttribute("aria-invalid")).toBe("true");
    const alert = screen.getByRole("alert");
    expect(alert.textContent).toBe("Codes are fixed");
    expect(editor.getAttribute("aria-describedby")).toBe(alert.id);
    expect(document.getElementById("cell-g1-name")?.contains(alert)).toBe(true);
    const cell = document.getElementById("cell-g1-code");
    expect(cell?.textContent).not.toContain("Codes are fixed");
    expect(editor.className).toContain("recordEditorInvalid");
    expect(cell?.className).not.toContain("recordProblemCell");
    act(() => {
      editor.blur();
    });
    // The cell has its own value back, which is not the one refused.
    expect(cell?.textContent).toBe("G1");
    expect(cell?.className).not.toContain("recordProblemCell");
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("drops a refusal once the cell is given its own value again", async () => {
    // Given a refused Code, still being edited
    const update = vi.fn();
    const recordProblem = (
      _values: unknown,
      _others: unknown,
      changed?: string,
    ) => (changed === "code" ? { message: "Codes are fixed" } : undefined);
    renderGadgets({
      gadgets: [gadget("g1")],
      table: gadgetTable(recordProblem),
      given: actions({ update }),
    });
    act(() => {
      document.getElementById("cell-g1-code")?.focus();
    });
    await userEvent.keyboard("NEW{Tab}");
    expect(screen.getByRole("alert").textContent).toBe("Codes are fixed");

    // When its own value is put back and saved
    await userEvent.clear(screen.getByRole("textbox", { name: "Code" }));
    await userEvent.keyboard("G1{Tab}");

    // Then the refusal goes, and nothing is saved
    expect(screen.queryByRole("alert")).toBeNull();
    expect(update).not.toHaveBeenCalled();
  });

  it("names a whole record's problem before a value still needed, and a value its column cannot take before both", async () => {
    const add = vi.fn();
    renderGadgets({
      gadgets: [gadget("g1")],
      table: gadgetTable(() => ({
        message: "Another gadget has that code",
        column: "code",
      })),
      given: actions({ add }),
    });
    act(() => {
      document.getElementById("cell-new-0-code")?.focus();
    });
    await userEvent.keyboard("G1{Enter}");
    expect(screen.getByRole("alert").textContent).toBe(
      "Another gadget has that code",
    );
    expect(document.getElementById("cell-new-0-code")?.className).toContain(
      "recordProblemCell",
    );
    act(() => {
      document.getElementById("cell-new-0-name")?.focus();
    });
    await userEvent.keyboard("Far too long a name{Enter}");
    expect(screen.getByRole("alert").textContent).toBe(
      "Name is too long. Use 10 characters or fewer.",
    );
    expect(document.getElementById("cell-new-0-name")?.className).toContain(
      "recordProblemCell",
    );
    expect(add).not.toHaveBeenCalled();
  });

  it("names a value still needed beside its cell when nothing else is wrong", async () => {
    renderGadgets({ gadgets: [] });
    act(() => {
      document.getElementById("cell-new-0-code")?.focus();
    });
    await userEvent.keyboard("W1{Enter}");
    expect(screen.getByRole("alert").textContent).toBe("Name needed");
  });
});

describe("clearing a new row", () => {
  it("takes away a new row and what it holds from its menu, leaving an empty row to fill", async () => {
    const add = vi.fn();
    renderGadgets({ gadgets: [], given: actions({ add }) });
    expect(
      screen.queryAllByRole("button", { name: "Actions for new gadget" }),
    ).toHaveLength(0);
    act(() => {
      document.getElementById("cell-new-0-code")?.focus();
    });
    await userEvent.keyboard("W1{Enter}");
    expect(screen.getByRole("alert").textContent).toBe("Name needed");
    await userEvent.keyboard("{Shift>}{F10}{/Shift}");
    const menu = await screen.findByRole("menu");
    await userEvent.click(within(menu).getByText("New gadget"));
    await waitFor(() => {
      expect(screen.queryByRole("menu")).toBeNull();
    });
    await userEvent.click(rowActions("new gadget"));
    await userEvent.click(
      await screen.findByRole("menuitem", { name: "Clear row" }),
    );
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getAllByRole("row", { name: "New gadget" })).toHaveLength(1);
    expect(screen.queryByText("W1")).toBeNull();
    expect(add).not.toHaveBeenCalled();
  });

  it("clears one of several new rows from its button, keeping the others", async () => {
    renderGadgets({ gadgets: [] });
    act(() => {
      document.getElementById("cell-new-0-name")?.focus();
    });
    await userEvent.paste("Widget\tW1\nFar too long a name\tS1");
    const filled = screen.getAllByRole("row", { name: "New gadget" }).filter(
      (row) =>
        within(row).queryAllByRole("button", {
          name: "Actions for new gadget",
        }).length > 0,
    );
    expect(filled).toHaveLength(2);
    await userEvent.click(
      within(filled[1] as HTMLElement).getAllByRole("button", {
        name: "Actions for new gadget",
      })[0] as HTMLElement,
    );
    await userEvent.click(
      await screen.findByRole("menuitem", { name: "Clear row" }),
    );
    expect(screen.queryByText("S1")).toBeNull();
    expect(screen.getByText("Widget")).toBeTruthy();
  });

  it("clears the only new row, typed in but not added, leaving an empty one", async () => {
    renderGadgets({ gadgets: [] });
    act(() => {
      document.getElementById("cell-new-0-name")?.focus();
    });
    await userEvent.keyboard("Widget{Tab}{Escape}");
    expect(screen.getByText("Widget")).toBeTruthy();
    await userEvent.click(rowActions("new gadget"));
    await userEvent.click(
      await screen.findByRole("menuitem", { name: "Clear row" }),
    );
    expect(screen.queryByText("Widget")).toBeNull();
    expect(screen.getAllByRole("row", { name: "New gadget" })).toHaveLength(1);
    expect(document.activeElement?.id).toMatch(/^cell-new-\d+-name$/);
  });
  const addedNames = (add: Mock<AddGadgets>) =>
    add.mock.calls.map(([rows]) => rows.map(({ request }) => request.name));
  const filledWithoutDrafts = async () => {
    const add = vi.fn<AddGadgets>();
    renderGadgets({
      gadgets: [gadget("g1")],
      given: actions({ add }),
      withDrafts: false,
    });
    act(() => {
      document.getElementById("cell-new-0-name")?.focus();
    });
    await userEvent.keyboard("Widget{Tab}");
    return add;
  };

  it("keeps a new row on a table without drafts unadded once its menu closes with Esc, back on its cell", async () => {
    // Given a new row filled in where values save at once, with its menu open from the keys
    const add = await filledWithoutDrafts();
    await userEvent.keyboard("{Escape}{Shift>}{F10}{/Shift}");
    await screen.findByRole("menu");

    // When Esc closes the menu
    await userEvent.keyboard("{Escape}");
    await settled();

    // Then focus is back in the row, and nothing is added
    expect(document.activeElement?.closest("td")?.id).toMatch(/^cell-new-0-/);
    expect(add).not.toHaveBeenCalled();
  });

  it("keeps a new row on a table without drafts unadded while its menu is open, so Clear row takes it away", async () => {
    // Given a new row filled in where values save at once
    const add = await filledWithoutDrafts();

    // When its ⋯ menu opens and Clear row is chosen
    await userEvent.click(rowActions("new gadget"));
    await userEvent.click(
      await screen.findByRole("menuitem", { name: "Clear row" }),
    );
    await settled();

    // Then nothing was added and the row is gone
    expect(add).not.toHaveBeenCalled();
    expect(screen.queryByText("Widget")).toBeNull();
  });

  it.each([
    [
      "⋯",
      async () => {
        await userEvent.click(rowActions("new gadget"));
      },
    ],
    [
      "Shift+F10",
      async () => {
        await userEvent.keyboard("{Escape}{Shift>}{F10}{/Shift}");
      },
    ],
  ])(
    "adds a new row on a table without drafts once its menu, opened by %s, closes on another row",
    async (_, opens) => {
      // Given a new row filled in where values save at once, with its menu open
      const add = await filledWithoutDrafts();
      await opens();
      await screen.findByRole("menu");
      await settled();
      expect(add).not.toHaveBeenCalled();

      // When another row's cell is selected
      await userEvent.click(screen.getByText("Gadget g1"));
      await settled();

      // Then the row is added
      expect(addedNames(add)).toEqual([["Widget"]]);
    },
  );
});

describe("the problems with a new record", () => {
  const columns = gadgetColumns([], [], []);
  const problems = (
    values: Record<string, string>,
    whole: { message: string; column?: string } | undefined,
  ) =>
    newRecordProblems(
      columns,
      "record",
      values,
      () => whole,
      () => [],
    );

  it("names values taken together in the first column when they name none", () => {
    expect(problems({ name: "Gizmo" }, { message: "Not unique" })).toEqual([
      { message: "Not unique", column: "name" },
    ]);
  });

  it("names values taken together before the columns' own problems", () => {
    expect(
      problems(
        { name: "", code: "X" },
        { message: "Codes are fixed", column: "code" },
      ),
    ).toEqual([
      { message: "Codes are fixed", column: "code" },
      { message: "Name needed", column: "name" },
    ]);
  });

  it("names only the column's own problem when values taken together name the same column", () => {
    expect(
      problems(
        { name: "", code: "" },
        { message: "Not unique", column: "name" },
      ),
    ).toEqual([{ message: "Name needed", column: "name" }]);
  });
});

// Gadgets and gizmos, where a gizmo has no code and a row named Gizmo is one, which can't be added.
function gizmoTable() {
  const base = gadgetTable((values) =>
    values.name === "Gizmo" ? { message: "Gizmos are refused" } : undefined,
  );
  return {
    ...base,
    kinds: ["gadget", "gizmo"],
    newRowKinds: {
      of: (values: Record<string, unknown>) =>
        values.name === "Gizmo" ? "gizmo" : undefined,
      noun: (kind: string) => kind,
    },
    columnsFor: (...given: Parameters<typeof base.columnsFor>) =>
      base
        .columnsFor(...given)
        .map((column) =>
          column.key === "code"
            ? { ...column, offeredOn: (kind: string) => kind !== "gizmo" }
            : column,
        ),
  };
}

describe("adding rows refused, by the page or the server", () => {
  // A gadget's code is another's only once.
  const codeTaken = gadgetTable((values, others) =>
    others().some(({ code }) => code !== undefined && code === values.code)
      ? { message: "Another gadget has that code", column: "code" }
      : undefined,
  );
  const pasteInto = async (text: string) => {
    act(() => {
      document.getElementById("cell-new-0-name")?.focus();
    });
    await userEvent.paste(text);
  };
  const rowOf = (text: string) =>
    screen
      .getAllByRole("row", { name: "New gadget" })
      .find((row) => row.textContent.includes(text));

  it("refuses the second of two pasted rows sharing a value only one may have, before sending either", async () => {
    // Given gadgets whose codes are each one's own
    const add = vi.fn();
    renderGadgets({
      gadgets: [],
      fields: [],
      table: codeTaken,
      given: actions({ add }),
    });

    // When two rows with one code are pasted
    await pasteInto("Widget\tW1\nSprocket\tW1");

    // Then neither is sent, the second names why, and focus is in it
    expect(add).not.toHaveBeenCalled();
    const second = rowOf("Sprocket");
    expect(second?.textContent).toContain("Another gadget has that code");
    expect(rowOf("Widget")?.textContent).not.toContain("Another gadget");
    expect(second?.contains(document.activeElement)).toBe(true);
  });

  it("keeps a pasted row holding only a value it couldn't read, naming why", async () => {
    // Given a column of choices
    const add = vi.fn();
    renderGadgets({
      gadgets: [],
      fields: [],
      table: nameThen(nextColumn("choice")),
      given: actions({ add }),
    });

    // When a row holding only a choice the column doesn't have is pasted
    act(() => {
      document.getElementById("cell-new-0-next")?.focus();
    });
    await userEvent.paste("Nowhere");

    // Then the row stays, naming the value, and nothing is sent
    expect(add).not.toHaveBeenCalled();
    expect(screen.getByRole("alert").textContent).toContain("Nowhere");
  });

  it("drops the line saying the table is empty while a pasted row waits", async () => {
    renderGadgets({
      gadgets: [],
      fields: [],
      table: nameThen(nextColumn("choice")),
    });
    expect(screen.getByText("No gadgets yet")).toBeTruthy();
    act(() => {
      document.getElementById("cell-new-0-next")?.focus();
    });
    await userEvent.paste("Nowhere");
    expect(screen.getByRole("alert").textContent).toContain("Nowhere");
    expect(screen.queryByText("No gadgets yet")).toBeNull();
  });

  it("names each row the server refuses under it, with focus in the first, and goes on to the next once one is put right", async () => {
    // Given a server refusing the first and third rows added
    const add = vi.fn<AddGadgets>((_added, _onAdded, onFailed, onRefused) => {
      // As the server answers, once the rows are sent.
      queueMicrotask(() => {
        onFailed();
        onRefused?.({
          reason: "Widget is refused",
          field: "code",
          rows: [
            { row: 0, reason: "Widget is refused", field: "code" },
            { row: 2, reason: "Gear is refused" },
          ],
        });
      });
    });
    renderGadgets({
      gadgets: [],
      fields: [],
      given: actions({ add }),
    });

    // When three rows are pasted
    await pasteInto("Widget\tW1\nSprocket\tS1\nGear\tG1");

    // Then each refused row names why, its cell marked where the server named one, and focus is in
    // the first
    await waitFor(() => {
      expect(rowOf("Widget")?.textContent).toContain("Widget is refused");
    });
    expect(rowOf("Gear")?.textContent).toContain("Gear is refused");
    expect(rowOf("Sprocket")?.textContent).not.toContain("refused");
    const code = () =>
      within(rowOf("Widget") as HTMLElement).getByRole("gridcell", {
        name: /W\d/,
      });
    expect(code().getAttribute("aria-invalid")).toBe("true");
    expect(rowOf("Widget")?.contains(document.activeElement)).toBe(true);

    // When the first row's code is put right and the rows added again
    act(() => {
      code().focus();
    });
    await userEvent.keyboard("{Enter}{Control>}a{/Control}W2{Enter}{Enter}");

    // Then nothing more is sent, the first row no longer names a refusal, and focus moves to the
    // next refused row
    expect(add).toHaveBeenCalledOnce();
    expect(rowOf("Widget")?.textContent).not.toContain("refused");
    expect(rowOf("Gear")?.contains(document.activeElement)).toBe(true);
  });

  it("names under the only row sent the server's refusal naming no row or field", async () => {
    // Given a server refusing the one row added, for a reason with no column
    const add = vi.fn<AddGadgets>((_added, _onAdded, onFailed, onRefused) => {
      queueMicrotask(() => {
        onFailed();
        onRefused?.({ reason: "Widgets are closed" });
      });
    });
    renderGadgets({ gadgets: [], fields: [], given: actions({ add }) });

    // When one row is pasted
    await pasteInto("Widget\tW1");

    // Then the row names why, and focus is in it
    await waitFor(() => {
      expect(rowOf("Widget")?.textContent).toContain("Widgets are closed");
    });
    expect(rowOf("Widget")?.contains(document.activeElement)).toBe(true);
  });

  it("leaves to a notification the server's refusal of several rows that names none", async () => {
    // Given a server refusing the rows added without naming any
    let shownInPlace: boolean | undefined;
    const add = vi.fn<AddGadgets>((_added, _onAdded, onFailed, onRefused) => {
      queueMicrotask(() => {
        onFailed();
        shownInPlace = onRefused?.({ reason: "Gadgets are closed" });
      });
    });
    renderGadgets({ gadgets: [], fields: [], given: actions({ add }) });

    // When two rows are pasted
    await pasteInto("Widget\tW1\nSprocket\tS1");

    // Then neither row names it, so it goes to a notification
    await waitFor(() => {
      expect(shownInPlace).toBe(false);
    });
    expect(rowOf("Widget")?.textContent).not.toContain("closed");
    expect(rowOf("Sprocket")?.textContent).not.toContain("closed");
  });

  it("names nothing cleared when a new row's change of kind keeps every value", async () => {
    // Given gadgets and gizmos
    renderGadgets({
      gadgets: [],
      fields: [],
      table: gizmoTable(),
      given: actions(),
    });

    // When only a name that makes the empty row a gizmo is typed
    act(() => {
      document.getElementById("cell-new-0-name")?.focus();
    });
    await userEvent.keyboard("Gizmo{Tab}{Escape}");

    // Then the row names nothing cleared
    expect(
      screen.getAllByRole("row", { name: "New gadget" })[0]?.textContent,
    ).not.toContain("cleared");
  });

  it("names what a new row's change of kind cleared, and still once adding it is refused", async () => {
    // Given gadgets and gizmos, where a gizmo has no code and a row named Gizmo is one, which can't
    // be added
    const add = vi.fn();
    const table = gizmoTable();
    renderGadgets({ gadgets: [], fields: [], table, given: actions({ add }) });

    // When a code is typed in the empty row, then a name that makes it a gizmo
    act(() => {
      document.getElementById("cell-new-0-code")?.focus();
    });
    await userEvent.keyboard("C1{Enter}");
    act(() => {
      document.getElementById("cell-new-0-code")?.focus();
    });
    await userEvent.keyboard("C1{Enter}");
    act(() => {
      document.getElementById("cell-new-0-name")?.focus();
    });
    await userEvent.keyboard("Gizmo{Tab}{Escape}");

    // Then the row says its code was cleared, and why
    expect(
      screen.getAllByRole("row", { name: "New gadget" })[0]?.textContent,
    ).toContain("A gizmo has no Code, so it was cleared.");

    // When the row is added
    act(() => {
      document.getElementById("cell-new-0-name")?.focus();
    });
    await userEvent.keyboard("{Enter}{Enter}");

    // Then it says both what was cleared and why it can't be added
    expect(add).not.toHaveBeenCalled();
    expect(
      screen.getAllByRole("row", { name: "New gadget" })[0]?.textContent,
    ).toContain("A gizmo has no Code, so it was cleared. Gizmos are refused");
  });
});
