// SPDX-License-Identifier: Apache-2.0

// Tests for the Draft menu: what a choice and a tick do to it, and its filter turned off.

import { MantineProvider } from "@mantine/core";
import { render, screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { DraftMenu } from "./draft-menu.tsx";
import { draftColumn } from "./grid-drafts.ts";
import { emptyView, type View } from "./table-view.ts";
import { testTheme } from "./test-support.tsx";

async function opened(view: View = emptyView) {
  const onShow = vi.fn();
  const onView = vi.fn();
  render(
    <MantineProvider theme={testTheme}>
      <DraftMenu
        show={view.show}
        onShow={onShow}
        filter={{ column: draftColumn, view, onView }}
      />
    </MantineProvider>,
  );
  await userEvent.click(screen.getByRole("button", { name: /^Draft: / }));
  await screen.findByRole("menu");
  return { onShow, onView };
}
const item = (name: string) => screen.getByRole("menuitem", { name });
const closed = () =>
  waitFor(() => {
    expect(screen.queryByRole("menu")).toBeNull();
  });

describe("the Draft menu", () => {
  it("closes once what to show is chosen", async () => {
    const { onShow } = await opened();

    await userEvent.click(item("Live only"));

    expect(onShow).toHaveBeenCalledExactlyOnceWith("live");
    await closed();
  });

  it("stays open as its filter is ticked", async () => {
    const { onView } = await opened();

    await userEvent.click(item("Waiting"));
    await userEvent.click(item("No draft"));

    expect(onView).toHaveBeenCalledTimes(2);
    expect(screen.getByRole("menu")).toBeDefined();
  });

  it("unticks what the filter has", async () => {
    const filter = { any: ["waiting"], empty: true };
    const { onView } = await opened({
      ...emptyView,
      filters: { [draftColumn.key]: filter },
    });

    await userEvent.click(item("Waiting, chosen"));
    await userEvent.click(item("No draft, chosen"));

    expect(onView.mock.calls.map(([view]) => (view as View).filters)).toEqual([
      { [draftColumn.key]: { any: [], empty: true } },
      { [draftColumn.key]: { any: ["waiting"] } },
    ]);
  });

  it("filters nothing while the live records alone show, saying why", async () => {
    const { onView } = await opened({ ...emptyView, show: "live" });

    await userEvent.click(item("Waiting"));

    expect(onView).not.toHaveBeenCalled();
    expect(item("Waiting").getAttribute("aria-disabled")).toBe("true");
    expect(screen.getByText("Shown with drafts")).toBeDefined();
  });
});
