// SPDX-License-Identifier: Apache-2.0

// Helpers for the tests of menus: a menu's items, and the Views menu.

import {
  type ByRoleOptions,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { expect } from "vitest";

// A menu's item turned off, described by the line saying why, and still reached by the arrow keys,
// which skip an item marked disabled.
export function turnedOffItem(
  menu: HTMLElement,
  name: NonNullable<ByRoleOptions["name"]>,
  reason: string,
): HTMLElement {
  const item = within(menu).getByRole("menuitem", {
    name,
    description: reason,
  });
  expect(item.getAttribute("aria-disabled")).toBe("true");
  expect(item.hasAttribute("data-disabled")).toBe(false);
  return item;
}

// A row's Show details as its menu reads, with the shortcut beside it.
export const detailsItem = "Show detailsCtrl+Enter";

export const viewsButton = () =>
  screen.getByRole("button", { name: (name) => name.startsWith("Views") });

// Found by name, since a column's menu just used may still be closing.
export async function viewsMenu() {
  await userEvent.click(viewsButton());
  return screen.findByRole("menu", { name: /^Views/ });
}

// Ticks an item of the Views menu, which leaves it open, then closes it. Closing hands focus back to
// Views a moment later, which would take it from whatever the test focuses next.
export async function tickInViews(item: string | RegExp) {
  await userEvent.click(
    within(await viewsMenu()).getByRole("menuitem", { name: item }),
  );
  await userEvent.click(viewsButton());
  await waitFor(() => {
    expect(screen.queryByRole("menu")).toBeNull();
    expect(document.activeElement).toBe(viewsButton());
  });
}
