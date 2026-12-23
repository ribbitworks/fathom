// SPDX-License-Identifier: Apache-2.0

// Tests for the actions under Manage views in a table's Views menu: listed whether or not the view
// has changes, greyed while it has none, and turned on in place as it changes with the menu open.

import type { SavedView } from "@fathom/shared";
import { MantineProvider } from "@mantine/core";
import { render, screen, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { followLastInput } from "./last-input.ts";
import { emptyView, hiddenColumnsOf } from "./table-view.ts";
import { gadgetColumns } from "./test-gadgets.tsx";
import { turnedOffItem, viewsMenu } from "./test-menus.tsx";
import { tipOn } from "./test-tips.tsx";
import { testTheme } from "./test-support.tsx";
import { type SavedViews, ViewsMenu } from "./views-menu.tsx";

// The gadgets' columns, with Code hidden until shown from the menu.
const columns = gadgetColumns([], [], []).map((column) =>
  column.key === "code" ? { ...column, hiddenAtFirst: true } : column,
);

const own: SavedView = {
  id: "00000000-0000-4000-8000-000000000001",
  name: "Harbour gadgets",
  scope: "personal",
  definition: { sort: ["-name"] },
  canChange: true,
  canShare: true,
};

const savedViews = (applied: SavedView | undefined): SavedViews => ({
  views: applied === undefined ? [] : [applied],
  unusable: [],
  applied: applied?.id,
  keptOn: () => undefined,
  keepsTime: false,
  timeChanged: () => false,
  onApply: vi.fn(),
  onSave: vi.fn(),
  onRename: vi.fn(),
  onUpdate: vi.fn(),
  onDelete: vi.fn(),
  onDeleteUnusable: vi.fn(),
  onScope: vi.fn(),
});

// The Views menu keeping its view, as a page does, starting from the saved view applied, if any.
function Menu({ saved, onClear }: { saved: SavedViews; onClear: () => void }) {
  const [view, setView] = useState(
    saved.applied === undefined
      ? emptyView
      : { ...emptyView, sort: [{ key: "name", descending: true }] },
  );
  return (
    <MantineProvider theme={testTheme}>
      <ViewsMenu
        saved={saved}
        columns={columns}
        view={view}
        onView={setView}
        onClear={onClear}
      />
    </MantineProvider>
  );
}

const openMenu = async (applied?: SavedView) => {
  const saved = savedViews(applied);
  const onClear = vi.fn();
  render(<Menu saved={saved} onClear={onClear} />);
  const menu = await viewsMenu();
  return { menu, saved, onClear };
};

const unchanged = "The view has no changes.";

// As the app does, so a menu opened with a click focuses its first item with no tip.
let stopFollowing: () => void = () => undefined;
beforeEach(() => {
  stopFollowing = followLastInput();
});
afterEach(() => {
  stopFollowing();
  document.documentElement.removeAttribute("data-pointing");
});

const item = (menu: HTMLElement, name: string | RegExp) =>
  within(menu).getByRole("menuitem", { name });

// An action greyed while the view has no changes, saying so as its tip.
async function greyed(menu: HTMLElement, name: string) {
  const action = turnedOffItem(menu, name, unchanged);
  expect(await tipOn(action)).toBe(unchanged);
}

function on(menu: HTMLElement, name: string) {
  const action = item(menu, name);
  expect(action.hasAttribute("aria-disabled")).toBe(false);
  // Its tip, were it greyed, would be the line describing it.
  expect(action.hasAttribute("aria-describedby")).toBe(false);
}

// Each item's place in the menu, to tell that nothing has moved, whether or not it is ticked.
const places = (menu: HTMLElement) =>
  within(menu)
    .getAllByRole("menuitem")
    .map((each) => each.textContent.replace(/, chosen$/u, ""));

describe("the actions under Manage views", () => {
  it("are greyed while the view has no changes, saying why", async () => {
    // Given no view applied, and the view as it opens
    // When the menu is opened
    const { menu } = await openMenu();

    // Then Clear view and Save view… are listed, greyed, saying the view has no changes
    await greyed(menu, "Clear view");
    await greyed(menu, "Save view…");
  });

  it("turn on in place as the view changes with the menu open, and grey again as it changes back", async () => {
    // Given the menu open on a view with no changes
    const { menu } = await openMenu();
    const before = places(menu);

    // When a hidden column is shown from it
    await userEvent.click(item(menu, "Show Code"));

    // Then Clear view and Save view… turn on, and nothing in the menu moves
    on(menu, "Clear view");
    on(menu, "Save view…");
    expect(places(menu)).toEqual(before);

    // And when the column is hidden again, they are greyed again
    await userEvent.click(item(menu, /^Show Code/u));
    await greyed(menu, "Clear view");
    await greyed(menu, "Save view…");
  });

  it("do nothing while greyed, keeping the menu open", async () => {
    // Given the menu open on a view with no changes
    const { menu, saved, onClear } = await openMenu();

    // When the greyed actions are clicked
    await userEvent.click(item(menu, "Clear view"));
    await userEvent.click(item(menu, "Save view…"));

    // Then nothing is cleared or saved, and the menu stays
    expect(onClear).not.toHaveBeenCalled();
    expect(saved.onSave).not.toHaveBeenCalled();
    expect(screen.getByRole("menu")).toBe(menu);
  });

  it("with a view of one's own applied, grey only Update view until the view changes", async () => {
    // Given a view of one's own applied, with no changes
    const { menu, saved } = await openMenu(own);
    on(menu, "Clear view");
    on(menu, "Save as new view…");
    await greyed(menu, "Update view");
    on(menu, "Rename…");
    on(menu, "Delete view");
    const before = places(menu);

    // When a hidden column is shown, then Update view is picked
    await userEvent.click(item(menu, "Show Code"));
    expect(places(menu)).toEqual(before);
    await userEvent.click(item(menu, "Update view"));

    // Then the view applied is updated to the view now, showing Code
    const update = vi.mocked(saved.onUpdate).mock.calls.at(0);
    expect(update?.[0]).toBe(own);
    // With no update, Code would still be hidden.
    expect(hiddenColumnsOf(update?.[1] ?? emptyView, columns)).toEqual([]);
  });
});
