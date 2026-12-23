// SPDX-License-Identifier: Apache-2.0

// Tests for a control turned off with a line saying why, which describes the control to a screen
// reader, under a form's control or a menu's item alike.

import { Button, MantineProvider } from "@mantine/core";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { followLastInput } from "./last-input.ts";
import { MenuNote } from "./app-menu.tsx";
import { ReasonTip, useTurnedOff } from "./turned-off.tsx";
import { testTheme } from "./test-support.tsx";

const why = "Fictional Harbour needs a keeper";

function Control({
  reason,
  inMenu = false,
}: {
  reason: string | undefined;
  inMenu?: boolean;
}) {
  const { control, line } = useTurnedOff(reason, inMenu ? MenuNote : undefined);
  return (
    <MantineProvider theme={testTheme}>
      <Button {...control}>Retire</Button>
      {line}
    </MantineProvider>
  );
}

describe("a control turned off with its reason", () => {
  it("is turned off, with the reason in a line under it that describes it", () => {
    render(<Control reason={why} />);
    const button = screen.getByRole("button", {
      name: "Retire",
      description: why,
    });
    expect((button as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText(why)).toBeDefined();
  });

  it("is on, with no line and nothing describing it, without a reason", () => {
    render(<Control reason={undefined} />);
    const button = screen.getByRole("button", { name: "Retire" });
    expect((button as HTMLButtonElement).disabled).toBe(false);
    expect(button.hasAttribute("aria-describedby")).toBe(false);
    expect(screen.queryByText(why)).toBeNull();
  });

  it("describes a menu's item with the menu's own note", () => {
    render(<Control reason={why} inMenu />);
    expect(
      screen.getByRole("button", { name: "Retire", description: why }),
    ).toBeDefined();
  });
});

describe("a control's reason as its tip", () => {
  let stop: (() => void) | undefined;
  afterEach(() => {
    stop?.();
    document.documentElement.removeAttribute("data-pointing");
  });

  // The control with its reason as its tip, and another whose tip shows on hover, so a check that
  // the first shows none can wait for the other's.
  function tipped(reason: string | undefined) {
    stop = followLastInput();
    render(
      <MantineProvider theme={testTheme} env="test">
        <ReasonTip reason={reason}>
          <button type="button">Retire</button>
        </ReasonTip>
        <ReasonTip reason="Fictional other reason">
          <button type="button">Other</button>
        </ReasonTip>
      </MantineProvider>,
    );
    return screen.getByRole("button", { name: "Retire" });
  }
  const tips = () =>
    screen.queryAllByRole("tooltip").map((tip) => tip.textContent);
  // The tips shown once the other control's tip has come, which every tip shown would have done by.
  async function tipsOnceOtherShows() {
    fireEvent.mouseEnter(screen.getByRole("button", { name: "Other" }));
    await waitFor(() => {
      expect(tips()).toContain("Fictional other reason");
    });
    return tips();
  }

  it("shows on hover, and goes as the pointer leaves", async () => {
    const control = tipped(why);
    fireEvent.mouseEnter(control);
    await waitFor(() => {
      expect(tips()).toEqual([why]);
    });
    fireEvent.mouseLeave(control);
    await waitFor(() => {
      expect(tips()).toEqual([]);
    });
  });

  it("shows on focus the keyboard gave, and goes on blur", async () => {
    const control = tipped(why);
    document.dispatchEvent(new Event("pointerdown"));
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown" }));
    act(() => {
      control.focus();
    });
    await waitFor(() => {
      expect(tips()).toEqual([why]);
    });
    act(() => {
      control.blur();
    });
    await waitFor(() => {
      expect(tips()).toEqual([]);
    });
  });

  it("shows none on focus given after the pointer, nor for a modifier, until another key is pressed on it", async () => {
    const control = tipped(why);
    document.dispatchEvent(new Event("pointerdown"));
    act(() => {
      control.focus();
    });
    fireEvent.keyDown(control, { key: "Shift" });
    expect(await tipsOnceOtherShows()).toEqual(["Fictional other reason"]);

    fireEvent.keyDown(control, { key: "Home" });
    await waitFor(() => {
      expect(tips()).toContain(why);
    });
  });

  it("goes on Esc, leaving focus where it was", async () => {
    const control = tipped(why);
    fireEvent.mouseEnter(control);
    await waitFor(() => {
      expect(tips()).toEqual([why]);
    });
    fireEvent.keyDown(control, { key: "Escape" });
    await waitFor(() => {
      expect(tips()).toEqual([]);
    });
  });

  it("keeps the control's own handlers", () => {
    const own = {
      onMouseEnter: vi.fn(),
      onMouseLeave: vi.fn(),
      onFocus: vi.fn(),
      onBlur: vi.fn(),
      onKeyDown: vi.fn(),
    };
    render(
      <MantineProvider theme={testTheme} env="test">
        <ReasonTip reason={why}>
          <button type="button" {...own}>
            Retire
          </button>
        </ReasonTip>
      </MantineProvider>,
    );
    const control = screen.getByRole("button", { name: "Retire" });
    fireEvent.mouseEnter(control);
    fireEvent.mouseLeave(control);
    fireEvent.focus(control);
    fireEvent.blur(control);
    fireEvent.keyDown(control, { key: "Home" });
    for (const handler of Object.values(own)) {
      expect(handler).toHaveBeenCalledOnce();
    }
  });

  it("shows none without a reason", async () => {
    const control = tipped(undefined);
    fireEvent.mouseEnter(control);
    expect(await tipsOnceOtherShows()).toEqual(["Fictional other reason"]);
  });
});
