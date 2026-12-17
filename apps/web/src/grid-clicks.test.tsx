// SPDX-License-Identifier: Apache-2.0

// Tests for one click and two in the shared table's cells: what one shows and when, what two edit,
// a second that comes late or over a question, taps, and what cancels the wait.

import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { secondClickWait } from "./second-click.ts";
import {
  actions,
  gadget,
  gadgetGrid,
  gadgetTable,
  nameThen,
  nextColumn,
  renderGadgets,
} from "./test-gadgets.tsx";

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

const cell = (key = "name", id = "g1") =>
  document.getElementById(`cell-${id}-${key}`) as HTMLElement;

const editor = () => screen.queryByRole("textbox", { name: "Name" });

const click = (element: HTMLElement, detail = 1) => {
  fireEvent.click(element, { detail });
  if (detail === 2) fireEvent.doubleClick(element, { detail });
};

const pass = (milliseconds: number) => {
  act(() => {
    vi.advanceTimersByTime(milliseconds);
  });
};

// Gadgets g1 and g2 in a table that shows their details.
function withDetails(more: Partial<Parameters<typeof renderGadgets>[0]> = {}) {
  const showDetails = vi.fn();
  renderGadgets({
    gadgets: [gadget("g1"), gadget("g2")],
    fields: [],
    table: { ...gadgetTable(), showDetails },
    ...more,
  });
  return showDetails;
}

describe("a click on a name", () => {
  it("shows the record's details once no second click has come", () => {
    const showDetails = withDetails();

    click(cell());
    pass(secondClickWait - 1);
    expect(showDetails).not.toHaveBeenCalled();
    pass(1);

    expect(showDetails).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ id: "g1" }),
    );
  });

  it("shows them at once where the name can't be changed", () => {
    const showDetails = withDetails({ canEdit: false });

    click(cell());

    expect(showDetails).toHaveBeenCalledOnce();
  });

  it("edits the name on a second click in time, showing no details", () => {
    const showDetails = withDetails();

    click(cell());
    pass(secondClickWait - 1);
    click(cell(), 2);
    pass(secondClickWait);

    expect(editor()).not.toBeNull();
    expect(showDetails).not.toHaveBeenCalled();
  });

  it("edits the name on a late second click, whatever has slid over it", () => {
    const showDetails = withDetails();

    click(cell());
    pass(secondClickWait);
    const over = vi.fn();
    document.body.addEventListener("click", over);
    click(document.body, 2);
    document.body.removeEventListener("click", over);

    expect(showDetails).toHaveBeenCalledOnce();
    expect(editor()).not.toBeNull();
    expect(over).not.toHaveBeenCalled();
  });

  it("takes a new click elsewhere as its own", () => {
    const showDetails = withDetails();

    click(cell());
    click(cell("name", "g2"));
    pass(secondClickWait);

    expect(showDetails).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ id: "g2" }),
    );
    expect(editor()).toBeNull();
  });

  it("leaves a question the first click asked waiting for its answer", () => {
    withDetails();
    click(cell());
    pass(secondClickWait);
    const question = document.createElement("div");
    question.setAttribute("role", "dialog");
    question.setAttribute("aria-modal", "true");
    const answered = vi.fn();
    question.addEventListener("click", answered);
    document.body.append(question);

    click(question, 2);
    question.remove();

    expect(answered).not.toHaveBeenCalled();
    expect(editor()).toBeNull();
  });

  it.each([
    ["key", new KeyboardEvent("keydown", { bubbles: true, key: "ArrowDown" })],
    ["right-click", new MouseEvent("contextmenu", { bubbles: true })],
  ])("shows nothing when a %s comes first", (_, event) => {
    const showDetails = withDetails();

    click(cell());
    fireEvent(cell(), event);
    pass(secondClickWait);

    expect(showDetails).not.toHaveBeenCalled();
  });

  it("shows the details though Shift is pressed meanwhile", () => {
    const showDetails = withDetails();

    click(cell());
    fireEvent.keyDown(cell(), { key: "Shift" });
    pass(secondClickWait);

    expect(showDetails).toHaveBeenCalledOnce();
  });

  it("edits nothing on a second once its row has gone", () => {
    const table = { ...gadgetTable(), showDetails: vi.fn() };
    const { rerender } = render(
      gadgetGrid({ gadgets: [gadget("g1"), gadget("g2")], table }),
    );
    click(cell());
    rerender(gadgetGrid({ gadgets: [gadget("g2")], table }));

    click(document.body, 2);

    expect(editor()).toBeNull();
  });

  it("leaves details already open as they are", () => {
    const showDetails = withDetails({ selected: "g1" });

    click(cell());
    pass(secondClickWait);

    expect(showDetails).not.toHaveBeenCalled();
  });

  it("only selects where its table shows no details", () => {
    renderGadgets({ gadgets: [gadget("g1")], fields: [] });

    click(cell());
    pass(secondClickWait);

    expect(editor()).toBeNull();
  });
});

describe("a tap", () => {
  const tap = (element: HTMLElement, detail = 1) => {
    fireEvent.pointerDown(element, { pointerType: "touch" });
    click(element, detail);
  };

  it("shows a name's details at once, and edits no name on a second", () => {
    const showDetails = withDetails();

    tap(cell());
    expect(showDetails).toHaveBeenCalledOnce();
    tap(cell(), 2);

    expect(editor()).toBeNull();
  });

  it("edits another cell on a second", () => {
    withDetails();

    tap(cell("code"));
    tap(cell("code"), 2);

    expect(screen.getByRole("textbox", { name: "Code" })).toBeDefined();
  });
});

describe("a tick box's cell", () => {
  it("is ticked by one click, and not again by the double click two make", () => {
    const update = vi.fn();
    renderGadgets({
      gadgets: [gadget("g1")],
      fields: [],
      table: nameThen(nextColumn("flag")),
      given: actions({ update }),
    });

    click(cell("next"));
    fireEvent.doubleClick(cell("next"));

    expect(update).toHaveBeenCalledOnce();
  });
});

describe("the keyboard in a cell", () => {
  it.each([{ ctrlKey: true }, { metaKey: true }])(
    "shows the details from Enter with %o on a name",
    (keys) => {
      const showDetails = withDetails();

      fireEvent.keyDown(cell(), { key: "Enter", ...keys });

      expect(showDetails).toHaveBeenCalledOnce();
      expect(editor()).toBeNull();
    },
  );

  it("shows none from another cell, or with Alt held too", () => {
    const showDetails = withDetails();

    fireEvent.keyDown(cell("code"), { key: "Enter", ctrlKey: true });
    fireEvent.keyDown(cell(), { key: "Enter", ctrlKey: true, altKey: true });

    expect(showDetails).not.toHaveBeenCalled();
  });

  it("closes the details with Esc", () => {
    const closeSelected = vi.fn();
    withDetails({ selected: "g1", closeSelected });

    fireEvent.keyDown(cell("code"), { key: "Escape" });

    expect(closeSelected).toHaveBeenCalledExactlyOnceWith("g1");
  });

  it("closes nothing with Esc while no details are open", () => {
    const closeSelected = vi.fn();
    withDetails({ closeSelected });

    fireEvent.keyDown(cell("code"), { key: "Escape" });

    expect(closeSelected).not.toHaveBeenCalled();
  });
});
