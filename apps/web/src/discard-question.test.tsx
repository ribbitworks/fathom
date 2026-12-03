// SPDX-License-Identifier: Apache-2.0

// Tests for Esc in a dialog that asks before it's left, with focus in it or on the page.

import { fireEvent, render, renderHook, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { escapeLeaves, useEscapeLeaves } from "./discard-question.tsx";

describe("Esc with focus on the page", () => {
  it.each([
    ["leaves the open dialog", { opened: true, busy: false }, "{Escape}", 1],
    ["waits while it saves", { opened: true, busy: true }, "{Escape}", 0],
    [
      "leaves nothing closed or under a question",
      { opened: false, busy: false },
      "{Escape}",
      0,
    ],
    ["is no other key", { opened: true, busy: false }, "{Enter}", 0],
  ])("%s", async (_, state, key, times) => {
    const leave = vi.fn();
    renderHook(() => useEscapeLeaves({ leave, ...state }));
    await userEvent.keyboard(key);
    expect(leave).toHaveBeenCalledTimes(times);
  });
});

describe("Esc in the dialog", () => {
  it("leaves it, but not while it ends a word being composed", () => {
    const leave = vi.fn();
    render(<input aria-label="Name" onKeyDown={escapeLeaves(leave, false)} />);
    const field = screen.getByRole("textbox", { name: "Name" });

    fireEvent.keyDown(field, { key: "Escape", isComposing: true });
    expect(leave).not.toHaveBeenCalled();

    fireEvent.keyDown(field, { key: "Escape" });
    expect(leave).toHaveBeenCalledOnce();
  });
});
