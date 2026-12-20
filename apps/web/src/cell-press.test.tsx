// SPDX-License-Identifier: Apache-2.0

// Tests for clicks in the shared table as it changes under the pointer: the cell first pressed is the
// one clicked, whatever row or page has come under the pointer since, and selecting words is no click.

import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { followPresses } from "./cell-press.ts";
import { secondClickWait } from "./second-click.ts";
import { rowActions } from "./test-support.tsx";
import { gadget, gadgetGrid, gadgetTable } from "./test-gadgets.tsx";

let stop: () => void;

beforeEach(() => {
  vi.useFakeTimers();
  stop = followPresses();
});

// The rows of the cells named stand lower from now on, as with a live row come in above them.
const moveDown = (...cells: Element[]) => {
  for (const each of cells) {
    vi.spyOn(each, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 40));
  }
};

afterEach(() => {
  stop();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

const cell = (key = "name", id = "g1") =>
  document.getElementById(`cell-${id}-${key}`) as HTMLElement;

const box = (id: string, key = "name") =>
  cell(key, id).querySelector("input[type=text], input:not([type])");

const pass = (milliseconds = secondClickWait) => {
  act(() => {
    vi.advanceTimersByTime(milliseconds);
  });
};

// A press on one element let go on another, as the browser tells them, with the click and double
// click where they were let go.
function press(
  element: Element,
  {
    detail = 1,
    landed = element,
    x = 0,
    clicks = true,
    moves = false,
    held = {},
  } = {},
) {
  fireEvent.mouseDown(element, { detail });
  if (moves) moveDown(element.closest("td") ?? element);
  fireEvent.mouseUp(landed, { detail, clientX: x, ...held });
  if (!clicks) return;
  fireEvent.click(landed, { detail });
  if (detail === 2) fireEvent.doubleClick(landed, { detail });
}

function open() {
  const showDetails = vi.fn();
  const table = { ...gadgetTable(), showDetails };
  const { rerender, unmount } = render(
    gadgetGrid({ gadgets: [gadget("g1"), gadget("g2")], table }),
  );
  return {
    showDetails,
    unmount,
    only: (id: string) => {
      rerender(gadgetGrid({ gadgets: [gadget(id)], table }));
    },
  };
}

const shown = (id: string) => expect.objectContaining({ id }) as unknown;

describe("a press let go on another row", () => {
  it.each([
    ["clicks nothing", false],
    ["clicks what the two share", true],
  ])(
    "shows the details of the name pressed where the browser %s",
    (_, clicks) => {
      const { showDetails } = open();

      press(cell(), { landed: cell("name", "g2"), clicks, moves: true });
      pass(0);
      pass();

      expect(showDetails).toHaveBeenCalledExactlyOnceWith(shown("g1"));
    },
  );

  it("clicks the part of the cell pressed, or the cell once that is drawn again", () => {
    const { showDetails } = open();
    const part = document.createElement("span");
    cell().append(part);

    press(part, {
      landed: cell("name", "g2"),
      clicks: false,
      moves: true,
    });
    part.remove();
    pass(0);
    pass();

    expect(showDetails).toHaveBeenCalledExactlyOnceWith(shown("g1"));
  });

  it("clicks with the keys held", () => {
    open();
    const clicked = vi.fn();
    document.addEventListener("click", clicked, { once: true });

    press(cell(), {
      landed: cell("name", "g2"),
      clicks: false,
      moves: true,
      held: { shiftKey: true, metaKey: true },
    });
    pass(0);

    expect(clicked).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ shiftKey: true, metaKey: true }),
    );
  });

  it("clicks nothing once the row has gone", () => {
    const { only, showDetails } = open();
    fireEvent.mouseDown(cell(), { detail: 1 });
    only("g2");

    fireEvent.mouseUp(cell("name", "g2"), { detail: 1 });
    fireEvent.click(cell("name", "g2"), { detail: 1 });
    pass(0);
    pass();

    expect(showDetails).not.toHaveBeenCalled();
  });
});

describe("a press on a row's end", () => {
  it("opens the menu of the row whose ⋯ was pressed, though the rows moved before the release", () => {
    open();
    const more = rowActions("Gadget g1");

    press(more, {
      landed: rowActions("Gadget g2"),
      clicks: false,
      moves: true,
    });
    pass(0);

    expect(more.getAttribute("aria-expanded")).toBe("true");
  });
});

describe("a press the browser clicks by itself", () => {
  const clicksAfter = (act: () => void) => {
    const clicked = vi.fn();
    document.addEventListener("click", clicked);
    act();
    pass(0);
    document.removeEventListener("click", clicked);
    return clicked;
  };

  it("is left alone where it is let go on another part of a cell that hasn't moved", () => {
    open();
    const part = document.createElement("button");
    cell().append(part);

    const clicked = clicksAfter(() => {
      press(part, { landed: cell(), clicks: false });
    });

    expect(clicked).not.toHaveBeenCalled();
  });

  it.each([
    [
      "the right button",
      () => {
        fireEvent.mouseDown(cell(), { detail: 1, button: 2 });
        moveDown(cell());
        fireEvent.mouseUp(document.body, { detail: 1, button: 2 });
      },
    ],
    [
      "Ctrl, opening a menu",
      () => {
        fireEvent.mouseDown(cell(), { detail: 1, ctrlKey: true });
        fireEvent.contextMenu(cell(), { ctrlKey: true });
        moveDown(cell());
        fireEvent.mouseUp(document.body, { detail: 1, ctrlKey: true });
      },
    ],
  ])("clicks nothing from %s", (_, act) => {
    open();

    expect(clicksAfter(act)).not.toHaveBeenCalled();
  });

  it("follows no press once stopped", () => {
    open();
    stop();

    const clicked = clicksAfter(() => {
      press(cell(), {
        landed: cell("name", "g2"),
        clicks: false,
        moves: true,
      });
    });

    expect(clicked).not.toHaveBeenCalled();
  });

  it("shows the details of a name clicked from the keyboard after two clicks elsewhere", () => {
    const { showDetails } = open();
    press(cell("code"));
    press(cell("code"), { detail: 2 });

    fireEvent.click(cell("name", "g2"), { detail: 0 });
    pass();

    expect(showDetails).toHaveBeenCalledExactlyOnceWith(shown("g2"));
  });
});

describe("a second click on another row", () => {
  it("edits the name first clicked", () => {
    const { showDetails } = open();

    press(cell());
    press(cell("name", "g2"), { detail: 2 });
    pass();

    expect(box("g1")).not.toBeNull();
    expect(box("g2")).toBeNull();
    expect(showDetails).not.toHaveBeenCalled();
  });

  it("edits a cell one click shows nothing from, and gives the other no focus", () => {
    open();

    press(cell("code"));
    const kept = fireEvent.mouseDown(cell("code", "g2"), { detail: 2 });
    press(cell("code", "g2"), { detail: 2 });

    expect(kept).toBe(false);
    expect(box("g1", "code")).not.toBeNull();
    expect(box("g2", "code")).toBeNull();
  });

  it("keeps the focus it gives the cell first clicked", () => {
    open();

    press(cell("code"));

    expect(fireEvent.mouseDown(cell("code"), { detail: 2 })).toBe(true);
  });

  it("edits the cell first clicked from between the cells", () => {
    open();

    press(cell("code"));
    press(screen.getByRole("grid"), { detail: 2 });

    expect(box("g1", "code")).not.toBeNull();
  });

  it("edits nothing where the first click's row has gone", () => {
    const { only } = open();

    press(cell("code"));
    only("g2");
    press(cell("code", "g2"), { detail: 2 });

    expect(box("g2", "code")).toBeNull();
  });

  it("edits nothing where the first click was on another page", () => {
    const other = document.createElement("a");
    document.body.append(other);
    press(other);
    other.remove();
    const { showDetails } = open();

    press(cell(), { detail: 2 });
    press(screen.getByRole("grid"), { detail: 2 });
    pass();

    expect(box("g1")).toBeNull();
    expect(showDetails).not.toHaveBeenCalled();
  });

  it("does nothing once the table has gone", () => {
    const { showDetails, unmount } = open();
    press(cell());
    unmount();
    const clicked = vi.fn();
    document.body.addEventListener("click", clicked);

    press(document.body, { detail: 2 });
    pass();
    document.body.removeEventListener("click", clicked);

    expect(clicked).not.toHaveBeenCalled();
    expect(showDetails).not.toHaveBeenCalled();
  });
});

describe("a press moved across a name", () => {
  it.each([
    ["shows nothing once it has selected words", false, "g1", 0],
    ["shows the details with none selected", true, "g1", 1],
    ["shows the details with words elsewhere selected", false, "g2", 1],
  ])("%s", (_, isCollapsed, from, times) => {
    const { showDetails } = open();
    vi.spyOn(document, "getSelection").mockReturnValue({
      isCollapsed,
      anchorNode: cell("name", from),
    } as unknown as Selection);

    press(cell(), { x: 40 });
    pass();

    expect(showDetails).toHaveBeenCalledTimes(times);
  });

  it("leaves the next click on it as any other", () => {
    const { showDetails } = open();
    vi.spyOn(document, "getSelection").mockReturnValue({
      isCollapsed: false,
      anchorNode: cell(),
    } as unknown as Selection);

    press(cell(), { x: 40 });
    pass();
    fireEvent.click(cell());
    pass();

    expect(showDetails).toHaveBeenCalledOnce();
  });
});
