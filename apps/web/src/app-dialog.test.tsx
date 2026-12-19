// SPDX-License-Identifier: Apache-2.0

// Tests of where a dialog's focus starts when its fields come only once something has loaded.

import { Loader, MantineProvider, TextInput } from "@mantine/core";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it } from "vitest";
import { AppDialog } from "./dialog-actions.tsx";
import { testTheme } from "./test-support.tsx";

// A dialog whose field comes once loaded, with a button outside it that closes it and loads at once.
function LoadingDialog() {
  const [opened, setOpened] = useState(true);
  const [loaded, setLoaded] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => {
          setOpened(false);
          setLoaded(true);
        }}
      >
        Close and load
      </button>
      <button
        type="button"
        onClick={() => {
          setLoaded(true);
        }}
      >
        Load
      </button>
      <AppDialog
        opened={opened}
        onClose={() => {
          setOpened(false);
        }}
        title="Fictional dialog"
        transitionProps={{ duration: 1000 }}
      >
        {loaded ? (
          <TextInput label="Name" />
        ) : (
          <Loader role="status" aria-label="Loading" />
        )}
      </AppDialog>
    </>
  );
}

describe("a dialog whose fields come once loaded", () => {
  it("puts focus on its first field once drawn", async () => {
    render(
      <MantineProvider theme={testTheme}>
        <LoadingDialog />
      </MantineProvider>,
    );
    await screen.findByLabelText("Loading");
    fireEvent.click(screen.getByRole("button", { name: "Load", hidden: true }));
    const name = await screen.findByLabelText("Name");
    expect(document.activeElement).toBe(name);
  });

  it("leaves focus where it is when the dialog has closed meanwhile", async () => {
    render(
      <MantineProvider theme={testTheme}>
        <LoadingDialog />
      </MantineProvider>,
    );
    await screen.findByLabelText("Loading");
    const outside = screen.getByRole("button", {
      name: "Close and load",
      hidden: true,
    });
    act(() => {
      outside.focus();
    });
    fireEvent.click(outside);
    await screen.findByLabelText("Name");
    expect(document.activeElement).toBe(outside);
  });
});
