// SPDX-License-Identifier: Apache-2.0

// Tests for a text field with an × to empty it: shown only while there is text, keeping focus in the
// field when pressed, and beside a count of characters, with "(optional)" in an optional field's name.

import { MantineProvider } from "@mantine/core";
import { render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { ClearableInput } from "./clearable-input.tsx";
import { CountedInput, countRoom } from "./counted-input.tsx";
import { testTheme } from "./test-support.tsx";

function Field({ start, onClear }: { start: string; onClear: () => void }) {
  const [text, setText] = useState(start);
  return (
    <ClearableInput
      aria-label="Name"
      clearLabel="Clear Name"
      value={text}
      onChange={(event) => {
        setText(event.currentTarget.value);
      }}
      onClear={() => {
        onClear();
        setText("");
      }}
    />
  );
}

const field = (start: string, onClear = vi.fn()) => {
  render(
    <MantineProvider theme={testTheme}>
      <Field start={start} onClear={onClear} />
    </MantineProvider>,
  );
  return screen.getByRole("textbox", { name: "Name" });
};

describe("a clearable field", () => {
  it("offers no × while it is empty", () => {
    field("");
    expect(screen.queryByRole("button", { name: "Clear Name" })).toBeNull();
  });

  it("offers the × once text is typed", async () => {
    await userEvent.type(field(""), "Fictional");
    expect(screen.getByRole("button", { name: "Clear Name" })).toBeDefined();
  });

  it("empties itself with the ×, keeping focus in the field", async () => {
    // Given a field holding text, with focus in it
    const onClear = vi.fn();
    const input = field("Fictional", onClear);
    await userEvent.click(input);
    // When the × is pressed
    await userEvent.click(screen.getByRole("button", { name: "Clear Name" }));
    // Then it is cleared, the × goes, and focus stays in the field
    expect(onClear).toHaveBeenCalledOnce();
    expect(input).toHaveProperty("value", "");
    expect(screen.queryByRole("button", { name: "Clear Name" })).toBeNull();
    expect(document.activeElement).toBe(input);
  });
});

describe("a counted field", () => {
  function Counted({ start }: { start: string }) {
    const [text, setText] = useState(start);
    return (
      <CountedInput label="Name" maximum={40} value={text} onValue={setText} />
    );
  }

  it("offers the × beside its count, and empties itself with it", async () => {
    // Given a counted field holding text near its limit
    render(
      <MantineProvider theme={testTheme}>
        <Counted start={"x".repeat(38)} />
      </MantineProvider>,
    );
    const input = screen.getByRole("textbox", { name: "Name" });
    expect(screen.getByText("38/40")).toBeDefined();

    // When its × is pressed
    await userEvent.click(screen.getByRole("button", { name: "Clear Name" }));

    // Then it is empty, with focus in it
    expect(input).toHaveProperty("value", "");
    expect(document.activeElement).toBe(input);
  });

  it("adds (optional) to an optional field's name, but not to its ×", () => {
    render(
      <MantineProvider theme={testTheme}>
        <CountedInput
          label="Text to show"
          optional
          maximum={40}
          value="Wiki"
          onValue={vi.fn()}
        />
      </MantineProvider>,
    );

    expect(
      screen.getByRole("textbox", { name: "Text to show (optional)" }),
    ).toBeDefined();
    expect(
      screen.getByRole("button", { name: "Clear Text to show" }),
    ).toBeDefined();
  });
});

describe("a count's room beside its field", () => {
  it("grows with the digits of the field's limit, so the text never runs under the count", () => {
    expect(countRoom(105, 100)).toBeLessThan(countRoom(2007, 2000));
    expect(countRoom(2007, 2000) - countRoom(105, 100)).toBe(2 * 7);
  });

  it("grows with a count longer than its limit", () => {
    expect(countRoom(10000, 2000)).toBeGreaterThan(countRoom(2007, 2000));
  });
});
