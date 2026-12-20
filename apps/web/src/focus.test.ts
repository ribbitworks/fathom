// SPDX-License-Identifier: Apache-2.0

// Tests for moving focus once the page has drawn: waiting a few frames for a control drawn or turned
// back on later, selecting a field's text only where it has text to select, and holding what is
// typed meanwhile.

import { afterEach, describe, expect, it, vi } from "vitest";
import {
  focusOrigin,
  focusFoundSoon,
  focusInViewSoon,
  focusOnceGone,
  focusRefusedSoon,
  focusSoon,
  focusWithInViewSoon,
  holdKeys,
  selectSoon,
  wholeInItsFrame,
} from "./focus.ts";
import { frameMark, panelTitleOr } from "./panel-frame.ts";
import { focusRoomProperty } from "./theme.ts";

afterEach(() => {
  document.body.replaceChildren();
  vi.useRealTimers();
});

describe("focusing a field opened to change its value", () => {
  it("focuses what is not a text field, selecting nothing", () => {
    vi.useFakeTimers();
    const picker = document.createElement("div");
    picker.id = "picker";
    picker.tabIndex = 0;
    document.body.append(picker);

    selectSoon("picker");
    vi.runAllTimers();

    expect(document.activeElement).toBe(picker);
  });
});

// About one frame, so a frame passes before the control is drawn.
const framesTime = 20;

describe("focusing a control a change draws", () => {
  it("waits for a control drawn a few frames after the change, such as a panel opened through the address", () => {
    vi.useFakeTimers();
    focusSoon("panel-title");
    vi.advanceTimersByTime(0);

    const title = document.createElement("h2");
    title.id = "panel-title";
    title.tabIndex = -1;
    document.body.append(title);
    vi.runAllTimers();

    expect(document.activeElement).toBe(title);
  });

  it("passes over a control that is hidden to the next one named", () => {
    vi.useFakeTimers();
    const hidden = document.createElement("div");
    hidden.hidden = true;
    const editor = document.createElement("input");
    editor.id = "editor";
    hidden.append(editor);
    const title = document.createElement("h2");
    title.id = "title";
    title.tabIndex = -1;
    document.body.append(hidden, title);

    focusSoon("editor", "title");
    vi.runAllTimers();

    expect(document.activeElement).toBe(title);
  });

  it("waits for a button turned off, such as while a change saves, to be turned back on", () => {
    vi.useFakeTimers();
    const change = document.createElement("button");
    change.id = "change";
    change.disabled = true;
    document.body.append(change);
    focusSoon("change");
    vi.advanceTimersByTime(framesTime);
    expect(document.activeElement).not.toBe(change);

    change.disabled = false;
    vi.runAllTimers();

    expect(document.activeElement).toBe(change);
  });

  it.each(["pointerdown", "keydown"])(
    "gives way to a %s elsewhere even when the control is drawn by the next frame",
    (moving) => {
      vi.useFakeTimers();
      const elsewhere = document.createElement("input");
      document.body.append(elsewhere);
      focusSoon("change");
      vi.advanceTimersByTime(0);

      elsewhere.dispatchEvent(new Event(moving, { bubbles: true }));
      elsewhere.focus();
      const change = document.createElement("button");
      change.id = "change";
      document.body.append(change);
      vi.runAllTimers();

      expect(document.activeElement).toBe(elsewhere);
    },
  );

  // A busy page may take a click or a key before it first looks for the control.
  it.each([
    ["gives way to a click", "pointerdown", "elsewhere"],
    [
      "still focuses it after a key, often typing meant for it",
      "keydown",
      "change",
    ],
  ])("%s made before it first looks", (_, moving, focused) => {
    vi.useFakeTimers();
    const elsewhere = document.createElement("input");
    elsewhere.id = "elsewhere";
    const change = document.createElement("button");
    change.id = "change";
    document.body.append(elsewhere, change);
    focusSoon("change");

    elsewhere.dispatchEvent(new Event(moving, { bubbles: true }));
    elsewhere.focus();
    vi.runAllTimers();

    expect(document.activeElement?.id).toBe(focused);
  });

  it("gives way to the press that made it, such as on another value's pencil, leaving an editor open", () => {
    vi.useFakeTimers();
    const pencil = document.createElement("button");
    pencil.id = "pencil";
    const other = document.createElement("button");
    document.body.append(pencil, other);
    other.dispatchEvent(new Event("pointerdown", { bubbles: true }));

    // The editor is left, so focus goes back to its pencil, as the press goes on.
    focusSoon("pencil");
    other.focus();
    other.dispatchEvent(new Event("mouseup", { bubbles: true }));
    vi.runAllTimers();

    expect(document.activeElement).toBe(other);
  });

  it("keeps waiting after a key pressed before it first looks, for a control drawn later", () => {
    vi.useFakeTimers();
    focusSoon("change");
    document.dispatchEvent(new Event("keydown"));
    vi.advanceTimersByTime(framesTime);

    const change = document.createElement("button");
    change.id = "change";
    document.body.append(change);
    vi.runAllTimers();

    expect(document.activeElement).toBe(change);
  });

  it("keeps waiting while focus moves by itself, such as back to a menu's button", () => {
    vi.useFakeTimers();
    const button = document.createElement("button");
    document.body.append(button);
    focusSoon("panel-title");
    vi.advanceTimersByTime(0);

    button.focus();
    vi.advanceTimersByTime(framesTime);
    const title = document.createElement("h2");
    title.id = "panel-title";
    title.tabIndex = -1;
    document.body.append(title);
    vi.runAllTimers();

    expect(document.activeElement).toBe(title);
  });

  // Such as New list, focused after a list the table doesn't show is removed.
  it("leaves focus put elsewhere meanwhile, rather than focusing the control found otherwise", () => {
    vi.useFakeTimers();
    const [put, otherwise] = [
      document.createElement("button"),
      document.createElement("button"),
    ];
    document.body.append(put, otherwise);

    focusFoundSoon(
      () => undefined,
      () => otherwise,
    );
    put.focus();
    vi.runAllTimers();

    expect(document.activeElement).toBe(put);
  });

  it("stops waiting for a control that is never drawn", () => {
    vi.useFakeTimers();
    focusSoon("never-drawn");

    vi.runAllTimers();

    expect(vi.getTimerCount()).toBe(0);
  });
});

// Sets what jsdom doesn't lay out: an element's height, the height of what it holds, and its top.
const laidOut = (
  element: HTMLElement,
  { height, holds, top }: { height: number; holds: number; top: number },
) => {
  Object.defineProperty(element, "clientHeight", {
    value: height,
    configurable: true,
  });
  Object.defineProperty(element, "scrollHeight", {
    value: holds,
    configurable: true,
  });
  element.getBoundingClientRect = () => new DOMRect(0, top, 0, height);
};

describe("focusing a control in a list, with what holds it at the list's top", () => {
  const drawn = () => {
    const page = document.createElement("div");
    page.style.overflowY = "auto";
    laidOut(page, { height: 900, holds: 2000, top: 0 });
    const list = document.createElement("ul");
    list.style.overflowY = "auto";
    laidOut(list, { height: 400, holds: 1200, top: 100 });
    list.scrollTop = 300;
    const wrapper = document.createElement("div");
    laidOut(wrapper, { height: 1200, holds: 1200, top: 0 });
    const message = document.createElement("li");
    message.id = "message";
    laidOut(message, { height: 200, holds: 200, top: 350 });
    const editor = document.createElement("div");
    editor.id = "editor";
    editor.tabIndex = 0;
    laidOut(editor, { height: 160, holds: 480, top: 380 });
    message.append(editor);
    wrapper.append(message);
    list.append(wrapper);
    page.append(list);
    document.body.append(page);
    return { page, list, editor };
  };

  it("scrolls only the list, so the message starts at its top, and shows the editor's end", () => {
    vi.useFakeTimers();
    const { page, list, editor } = drawn();

    focusInViewSoon("editor", "message");
    vi.runAllTimers();

    expect(document.activeElement).toBe(editor);
    expect(list.scrollTop).toBe(550);
    expect(page.scrollTop).toBe(0);
    expect(editor.scrollTop).toBe(480);
  });

  it("shows the buttons that go with an editor, though the browser scrolls them away as it's focused", () => {
    vi.useFakeTimers();
    const { page, list, editor } = drawn();
    const buttons = document.createElement("div");
    buttons.id = "buttons";
    laidOut(buttons, { height: 40, holds: 40, top: 520 });
    list.append(buttons);
    editor.addEventListener("focus", () => {
      list.scrollTop = 250;
    });

    focusWithInViewSoon(["markdown", "editor"], "buttons");
    vi.runAllTimers();

    expect(document.activeElement).toBe(editor);
    expect(list.scrollTop).toBe(310);
    expect(page.scrollTop).toBe(0);
  });

  it("focuses an editor whose buttons have gone, scrolling nothing", () => {
    vi.useFakeTimers();
    const { list, editor } = drawn();

    focusWithInViewSoon(["editor"], "buttons");
    vi.runAllTimers();

    expect(document.activeElement).toBe(editor);
    expect(list.scrollTop).toBe(300);
  });

  it("ends a message taller than the list at the list's foot, so its editor's end shows", () => {
    vi.useFakeTimers();
    const { list } = drawn();
    const message = document.getElementById("message");
    if (message === null) throw new Error("No message drawn");
    laidOut(message, { height: 500, holds: 500, top: 350 });

    focusInViewSoon("editor", "message");
    vi.runAllTimers();

    expect(list.scrollTop).toBe(650);
  });

  it("starts a message exactly the list's height at the list's top", () => {
    vi.useFakeTimers();
    const { list } = drawn();
    const message = document.getElementById("message");
    if (message === null) throw new Error("No message drawn");
    laidOut(message, { height: 400, holds: 400, top: 350 });

    focusInViewSoon("editor", "message");
    vi.runAllTimers();

    expect(list.scrollTop).toBe(550);
  });

  it("scrolls only the list, just far enough, to show what passes its foot", () => {
    const { page, list } = drawn();
    const message = document.getElementById("message");

    wholeInItsFrame(message);

    expect(list.scrollTop).toBe(350);
    expect(page.scrollTop).toBe(0);
  });

  it("leaves the room for a focus ring past what passes the list's foot", () => {
    const { list } = drawn();
    list.style.setProperty(focusRoomProperty, "4px");
    const message = document.getElementById("message");

    wholeInItsFrame(message);

    expect(list.scrollTop).toBe(354);
  });

  it("leaves the room for a focus ring above what starts above the list's top", () => {
    const { list } = drawn();
    list.style.setProperty(focusRoomProperty, "4px");
    const message = document.getElementById("message");
    if (message === null) throw new Error("No message drawn");
    laidOut(message, { height: 100, holds: 100, top: 50 });

    wholeInItsFrame(message);

    expect(list.scrollTop).toBe(246);
  });

  it("leaves no more room past the list's foot than keeps the top in view", () => {
    const { list } = drawn();
    list.style.setProperty(focusRoomProperty, "4px");
    const message = document.getElementById("message");
    if (message === null) throw new Error("No message drawn");
    laidOut(message, { height: 398, holds: 398, top: 101 });

    wholeInItsFrame(message);

    expect(list.scrollTop).toBe(301);
  });

  it("scrolls whole pixels, so no part of one stays hidden", () => {
    const { list } = drawn();
    const message = document.getElementById("message");
    if (message === null) throw new Error("No message drawn");
    laidOut(message, { height: 200.4, holds: 200, top: 350 });

    wholeInItsFrame(message);

    expect(list.scrollTop).toBe(351);
  });

  it("scrolls the list back to show what starts above its top", () => {
    const { list } = drawn();
    const message = document.getElementById("message");
    if (message === null) throw new Error("No message drawn");
    laidOut(message, { height: 100, holds: 100, top: 50 });

    wholeInItsFrame(message);

    expect(list.scrollTop).toBe(250);
  });

  it("leaves the list as it is when all of it shows", () => {
    const { list } = drawn();
    const message = document.getElementById("message");
    if (message === null) throw new Error("No message drawn");
    laidOut(message, { height: 100, holds: 100, top: 150 });

    wholeInItsFrame(message);

    expect(list.scrollTop).toBe(300);
  });

  it("leaves every frame as it is when nothing is given", () => {
    const { page, list } = drawn();

    wholeInItsFrame(null);

    expect([page.scrollTop, list.scrollTop]).toEqual([0, 300]);
  });

  it("leaves every frame as it is when nothing holding it scrolls", () => {
    const message = document.createElement("li");
    laidOut(message, { height: 100, holds: 100, top: 900 });
    document.body.append(message);

    wholeInItsFrame(message);

    expect(document.documentElement.scrollTop).toBe(0);
  });

  it("leaves the page as it is when the list holding it isn't full", () => {
    vi.useFakeTimers();
    const { page, list, editor } = drawn();
    laidOut(list, { height: 1200, holds: 1200, top: 100 });
    list.scrollTop = 0;

    focusInViewSoon("editor", "message");
    vi.runAllTimers();

    expect(document.activeElement).toBe(editor);
    expect(list.scrollTop).toBe(0);
    expect(page.scrollTop).toBe(0);
  });

  it("leaves every frame as it is when nothing holding it scrolls", () => {
    vi.useFakeTimers();
    const message = document.createElement("li");
    message.id = "message";
    const editor = document.createElement("div");
    editor.id = "editor";
    editor.tabIndex = 0;
    message.append(editor);
    document.body.append(message);

    focusInViewSoon("editor", "message");
    vi.runAllTimers();

    expect(document.activeElement).toBe(editor);
    expect(document.documentElement.scrollTop).toBe(0);
  });

  it("shows the control whole when what holds it has gone", () => {
    vi.useFakeTimers();
    const editor = document.createElement("div");
    editor.id = "editor";
    editor.tabIndex = 0;
    const shown = vi.fn();
    editor.scrollIntoView = shown;
    document.body.append(editor);

    focusInViewSoon("editor", "message");
    vi.runAllTimers();

    expect(shown).toHaveBeenCalledWith({ block: "nearest", inline: "nearest" });
  });
});

describe("focusing the field a save refused", () => {
  it("focuses the first field marked refused in the form, once drawn", () => {
    vi.useFakeTimers();
    const form = document.createElement("form");
    const fields = ["kept", "refused", "also refused"].map((name) => {
      const field = document.createElement("input");
      field.name = name;
      if (name !== "kept") field.setAttribute("aria-invalid", "true");
      return field;
    });
    form.append(...fields);
    document.body.append(form);

    focusRefusedSoon(form);
    vi.runAllTimers();

    expect(document.activeElement).toBe(fields[1]);
  });

  it("puts focus back on the button that saves when no field is marked refused and the save dropped it", () => {
    vi.useFakeTimers();
    const form = document.createElement("form");
    const save = document.createElement("button");
    save.type = "submit";
    form.append(document.createElement("input"), save);
    document.body.append(form);
    (document.activeElement as HTMLElement | null)?.blur();

    focusRefusedSoon(form);
    vi.runAllTimers();

    expect(document.activeElement).toBe(save);
  });

  it("leaves focus where it was when no field is marked refused", () => {
    vi.useFakeTimers();
    const form = document.createElement("form");
    const button = document.createElement("button");
    form.append(document.createElement("input"), button);
    document.body.append(form);
    button.focus();

    focusRefusedSoon(form);
    vi.runAllTimers();

    expect(document.activeElement).toBe(button);
  });
});

describe("focusing a control on a page being opened, holding what is typed", () => {
  const press = (key: string, options: KeyboardEventInit = {}) =>
    document.dispatchEvent(
      new KeyboardEvent("keydown", { key, bubbles: true, ...options }),
    );
  const frames = (count: number) =>
    vi.advanceTimersByTimeAsync(count * framesTime);

  it("gives the control the characters typed before it was drawn, and lets other keys go", async () => {
    vi.useFakeTimers({ toFake: ["requestAnimationFrame", "performance"] });
    const held = holdKeys();
    press("A");
    press("s");
    press("Shift");
    press("k", { metaKey: true });
    held.giveTo("first-row");
    await frames(3);

    const row = document.createElement("div");
    row.id = "first-row";
    row.tabIndex = 0;
    const given: string[] = [];
    row.addEventListener("keydown", (event) => {
      given.push(event.key);
    });
    document.body.append(row);
    // A key typed while the held ones are being given comes after them
    press("k");
    await frames(5);

    expect(document.activeElement).toBe(row);
    expect(given).toEqual(["A", "s", "k"]);
  });

  it("stops holding keys once the page takes too long to draw", async () => {
    vi.useFakeTimers({ toFake: ["requestAnimationFrame", "performance"] });
    holdKeys().giveTo("never-drawn");
    await vi.advanceTimersByTimeAsync(4000);
    const pressed = new KeyboardEvent("keydown", {
      key: "A",
      bubbles: true,
      cancelable: true,
    });
    document.dispatchEvent(pressed);
    expect(pressed.defaultPrevented).toBe(false);
  });

  it("lets keys go once stopped, such as when the page can't be made", () => {
    holdKeys().stop();
    const pressed = new KeyboardEvent("keydown", {
      key: "A",
      bubbles: true,
      cancelable: true,
    });
    document.dispatchEvent(pressed);
    expect(pressed.defaultPrevented).toBe(false);
  });
});

describe("where focus goes back to once a question closes", () => {
  it("is nowhere where nothing had focus", () => {
    const active = vi
      .spyOn(document, "activeElement", "get")
      .mockReturnValue(null);
    expect(focusOrigin()()).toBeUndefined();
    active.mockRestore();
  });
});

describe("focusing once a control goes", () => {
  const drawnButton = (label = "Actions for Fictional Row") => {
    const button = document.createElement("button");
    button.ariaLabel = label;
    document.body.append(button);
    return button;
  };
  // The removal is told of in a microtask, before any timer.
  const settled = async () => {
    await Promise.resolve();
    vi.runAllTimers();
  };

  // The ⋯ that asked, focused, and where focus goes instead.
  const waiting = () => {
    vi.useFakeTimers();
    const asked = drawnButton();
    const instead = drawnButton("Instead");
    asked.focus();
    focusOnceGone(focusOrigin(), () => instead);
    return { asked, instead };
  };

  it("focuses the one found otherwise, however long the control stays", async () => {
    const { asked, instead } = waiting();
    await settled();
    expect(document.activeElement).toBe(asked);

    asked.remove();
    await settled();

    expect(document.activeElement).toBe(instead);
  });

  it("focuses it though a panel's own frame has focus, as after a click on a button that takes none", async () => {
    const { asked, instead } = waiting();
    const frame = document.createElement("section");
    frame.setAttribute(frameMark, "");
    frame.tabIndex = -1;
    document.body.append(frame);
    frame.focus();

    asked.remove();
    await settled();

    expect(document.activeElement).toBe(instead);
  });

  it("focuses the control drawn anew", async () => {
    const { asked } = waiting();

    asked.remove();
    const anew = drawnButton();
    await settled();

    expect(document.activeElement).toBe(anew);
  });

  it("looks for the control drawn anew only in the panel it was in, while that is open", async () => {
    // Given a panel's ⋯ with the same name as its row's
    vi.useFakeTimers();
    drawnButton();
    const panel = document.createElement("section");
    panel.setAttribute(frameMark, "");
    const title = document.createElement("h2");
    title.tabIndex = -1;
    const asked = document.createElement("button");
    asked.ariaLabel = "Actions for Fictional Row";
    panel.append(title, asked);
    document.body.append(panel);
    asked.focus();
    focusOnceGone(
      focusOrigin(),
      panelTitleOr(asked, () => null),
    );

    // When the panel's goes, Then focus stays in the panel
    asked.remove();
    await settled();
    expect(document.activeElement).toBe(title);
  });

  it("leaves focus put elsewhere before the control goes", async () => {
    const { asked } = waiting();
    const elsewhere = drawnButton("Elsewhere");

    elsewhere.focus();
    asked.remove();
    await settled();

    expect(document.activeElement).toBe(elsewhere);
  });

  it.each(["pointerdown", "keydown"])(
    "gives way to a %s before the control goes",
    async (press) => {
      const { asked } = waiting();

      document.body.dispatchEvent(new Event(press, { bubbles: true }));
      asked.remove();
      await settled();

      expect(document.activeElement).toBe(document.body);
    },
  );

  it("does nothing where no control was focused", async () => {
    vi.useFakeTimers();
    const instead = drawnButton("Instead");
    focusOnceGone(
      () => undefined,
      () => instead,
    );

    drawnButton().remove();
    await settled();

    expect(document.activeElement).toBe(document.body);
  });
});
