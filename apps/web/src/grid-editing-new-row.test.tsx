// SPDX-License-Identifier: Apache-2.0

// Tests for typing across the shared table's empty row, with a made-up kind of record, gadgets:
// Tab goes on to each cell the role can change, typing in place where the cell is typed in.

import { act, screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { RecordActions } from "./record-table.ts";
import { formatDay } from "./day-formats.ts";
import {
  type Gadget,
  type GadgetChange,
  actions,
  nameThen,
  nextColumn,
  renderGadgets,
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

  it("passes over a cell it can't change, on to editing the next", async () => {
    renderGadgets({
      gadgets: [],
      fields: [],
      table: nameThen(
        { ...nextColumn("text", "worked", "Worked"), readOnly: true },
        nextColumn("text"),
      ),
    });
    await typeNameAndTab();
    await waitFor(() => {
      expect(document.activeElement).toBe(
        screen.getByRole("textbox", { name: "Next" }),
      );
    });
    expect(screen.getByText("Widget")).toBeTruthy();
  });

  it("goes back with Shift+Tab over a cell it can't change", async () => {
    renderGadgets({
      gadgets: [],
      fields: [],
      table: nameThen(
        { ...nextColumn("text", "worked", "Worked"), readOnly: true },
        nextColumn("text"),
      ),
    });
    await typeNameAndTab();
    await screen.findByRole("textbox", { name: "Next" });
    await userEvent.keyboard("{Shift>}{Tab}{/Shift}");
    await waitFor(() => {
      expect(document.activeElement).toBe(
        screen.getByRole("textbox", { name: "Name" }),
      );
    });
  });

  it("stays on a last cell it can change when only cells it can't change follow, Tab after Tab", async () => {
    renderGadgets({
      gadgets: [],
      fields: [],
      table: nameThen({
        ...nextColumn("text", "worked", "Worked"),
        readOnly: true,
      }),
    });
    await typeNameAndTab();
    await waitFor(() => {
      expect(document.activeElement?.id).toBe("cell-new-0-name");
    });
    await userEvent.keyboard("{Tab}");
    expect(document.activeElement?.id).toBe("cell-new-0-name");
  });

  it("moves onto a note without opening it, and on across the row from there", async () => {
    renderGadgets({
      gadgets: [],
      fields: [],
      table: nameThen(nextColumn("note", "note", "Note"), nextColumn("text")),
    });
    await typeNameAndTab();
    await waitFor(() => {
      expect(document.activeElement?.id).toBe("cell-new-0-note");
    });
    expect(screen.queryByRole("textbox", { name: "Note" })).toBeNull();
    await userEvent.keyboard("{Tab}x");
    await waitFor(() => {
      expect(
        screen.getByRole<HTMLInputElement>("textbox", { name: "Next" }).value,
      ).toBe("x");
    });
  });

  it("passes over a cell it can't change from a cell not being edited, on to editing the next", async () => {
    renderGadgets({
      gadgets: [],
      fields: [],
      table: nameThen(
        nextColumn("flag"),
        { ...nextColumn("text", "worked", "Worked"), readOnly: true },
        nextColumn("text", "after", "After"),
      ),
    });
    await typeNameAndTab();
    await focusMovesToNext();
    await userEvent.keyboard("{Tab}");
    await waitFor(() => {
      expect(document.activeElement).toBe(
        screen.getByRole("textbox", { name: "After" }),
      );
    });
  });

  it("moves onto a note from a cell not being edited, without opening it", async () => {
    renderGadgets({
      gadgets: [],
      fields: [],
      table: nameThen(nextColumn("flag"), nextColumn("note", "note", "Note")),
    });
    await typeNameAndTab();
    await focusMovesToNext();
    await userEvent.keyboard("{Tab}");
    await waitFor(() => {
      expect(document.activeElement?.id).toBe("cell-new-0-note");
    });
    expect(screen.queryByRole("textbox", { name: "Note" })).toBeNull();
  });

  it("opens a note it can't change with Enter, to read, rather than adding the row", async () => {
    const add =
      vi.fn<RecordActions<Gadget, GadgetChange, GadgetChange>["add"]>();
    renderGadgets({
      gadgets: [],
      fields: [],
      table: nameThen({
        ...nextColumn("note", "note", "Note"),
        readOnly: true,
      }),
      given: actions({ add }),
    });
    await typeNameAndTab();
    act(() => {
      document.getElementById("cell-new-0-note")?.focus();
    });
    await userEvent.keyboard("{Enter}");
    expect(add).not.toHaveBeenCalled();
  });

  it("adds the row on a table without drafts from the last cell it can change, when only cells it can't change follow", async () => {
    const add =
      vi.fn<RecordActions<Gadget, GadgetChange, GadgetChange>["add"]>();
    renderGadgets({
      gadgets: [],
      fields: [],
      table: nameThen({
        ...nextColumn("text", "worked", "Worked"),
        readOnly: true,
      }),
      given: actions({ add }),
      withDrafts: false,
    });
    await typeNameAndTab();
    await waitFor(() => {
      expect(add.mock.calls.at(0)?.[0].map(({ request }) => request)).toEqual([
        { name: "Widget" },
      ]);
    });
  });

  it("goes back with Shift+Tab onto a note without opening it", async () => {
    renderGadgets({
      gadgets: [],
      fields: [],
      table: nameThen(nextColumn("note", "note", "Note"), nextColumn("text")),
    });
    act(() => {
      document.getElementById("cell-new-0-next")?.focus();
    });
    await userEvent.keyboard("x{Shift>}{Tab}{/Shift}");
    await waitFor(() => {
      expect(document.activeElement?.id).toBe("cell-new-0-note");
    });
    expect(screen.queryByRole("textbox", { name: "Note" })).toBeNull();
  });

  it("scrolls the cell it opens for typing into view, as a cell beyond the table's edge may be", async () => {
    const scrolled = vi.spyOn(Element.prototype, "scrollIntoView");
    renderGadgets({
      gadgets: [],
      fields: [],
      table: nameThen(nextColumn("text")),
    });
    await typeNameAndTab();
    await screen.findByRole("textbox", { name: "Next" });
    const next = document.getElementById("cell-new-0-next");
    expect(scrolled.mock.contexts.some((element) => element === next)).toBe(
      true,
    );
    expect(scrolled).toHaveBeenCalledWith({
      block: "nearest",
      inline: "nearest",
    });
    scrolled.mockRestore();
  });
});
