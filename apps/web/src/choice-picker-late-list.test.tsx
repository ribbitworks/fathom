// SPDX-License-Identifier: Apache-2.0

// Tests for a picker whose list of choices is not drawn yet when Enter or Tab arrives.

import { MantineProvider } from "@mantine/core";
import { render } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { createElement, type ComponentProps } from "react";
import { describe, expect, it, vi } from "vitest";
import { ChoicePicker } from "./choice-picker.tsx";
import { testTheme } from "./test-support.tsx";

// The list is drawn in a portal a moment after the picker; here it is never drawn, so the combobox
// has nothing highlighted.
vi.mock("@mantine/core", async (importOriginal) => {
  const mantine = await importOriginal<typeof import("@mantine/core")>();
  const Combobox = Object.assign(
    (props: ComponentProps<typeof mantine.Combobox>) =>
      createElement(mantine.Combobox, props),
    mantine.Combobox,
    { Options: () => null },
  );
  return { ...mantine, Combobox };
});

describe("keys typed before the list is drawn", () => {
  it.each([
    ["Enter", "{Enter}", "enter"],
    ["Tab", "{Tab}", "next"],
  ])("pick the first match once with %s", async (_, key, finish) => {
    // Given a picker where one can be picked, opened by keys that narrow it to Beta
    const onDone = vi.fn();
    render(
      <MantineProvider theme={testTheme}>
        <ChoicePicker
          id="picker"
          label="Teams"
          options={[
            { value: "a", label: "Alpha" },
            { value: "b", label: "Beta" },
          ]}
          multiple={false}
          initial={[]}
          typed="Bet"
          onDone={onDone}
          onCancel={() => undefined}
        />
      </MantineProvider>,
    );

    // When the key is pressed before the list is drawn
    await userEvent.keyboard(key);

    // Then Beta is picked, once
    expect(onDone).toHaveBeenCalledExactlyOnceWith(["b"], finish);
  });
});
