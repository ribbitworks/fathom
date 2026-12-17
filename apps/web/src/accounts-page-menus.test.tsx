// SPDX-License-Identifier: Apache-2.0

// Tests for an account's row menu and its details' ⋯ on the Accounts page, with the server's
// responses simulated: what each offers to those who manage accounts and to those who only see
// them, and where focus goes once a dialog they open closes.

import { screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import {
  accountList,
  generated,
  manager,
  openPanelFor,
  own,
  planner,
  roleList,
} from "./test-accounts-page.tsx";
import {
  fictionalUser,
  findRowActions,
  recordCell,
  renderApp,
  serverAnswers,
} from "./test-support.tsx";
import { detailsItem } from "./test-menus.tsx";

const itemNames = (menu: HTMLElement) =>
  within(menu)
    .getAllByRole("menuitem")
    .map(({ textContent }) => textContent);

async function rowMenu(name: string) {
  await userEvent.click(await findRowActions(name));
  return screen.findByRole("menu");
}

const managing = () => {
  serverAnswers({
    "GET /api/session": manager,
    "GET /api/roles": roleList,
    "GET /api/accounts": accountList,
  });
  renderApp("/accounts");
};

describe("an account's row menu", () => {
  it("offers Edit…, Reset password… and Deactivate… after its details and link", async () => {
    managing();
    expect(itemNames(await rowMenu("Fictional Planner"))).toEqual([
      detailsItem,
      "Copy link",
      "Edit…",
      "Reset password…",
      "Deactivate…",
      "Add to timeline",
    ]);
  });

  it("offers no Reset password… on one's own account, which needs the current one", async () => {
    managing();
    expect(itemNames(await rowMenu(own.name))).toEqual([
      detailsItem,
      "Copy link",
      "Edit…",
      "Deactivate…",
      "Add to timeline",
    ]);
  });

  it("offers Reactivate… on a deactivated account", async () => {
    managing();
    expect(itemNames(await rowMenu("Fictional Former"))).toContain(
      "Reactivate…",
    );
  });

  it("offers only the details and link to those who may only see accounts", async () => {
    serverAnswers({
      "GET /api/session": () =>
        Response.json({
          ...fictionalUser,
          permissions: ["administration:view"],
        }),
      "GET /api/accounts": accountList,
    });
    renderApp("/accounts");
    expect(itemNames(await rowMenu("Fictional Planner"))).toEqual([
      detailsItem,
      "Copy link",
      "Add to timeline",
    ]);
  });

  it.each([
    ["Edit…", "Edit Fictional Planner"],
    ["Reset password…", "Reset the password for Fictional Planner"],
  ])(
    "opens %s, and puts focus back on the account's name once it closes",
    async (item, title) => {
      // Given
      managing();
      await userEvent.click(
        within(await rowMenu("Fictional Planner")).getByRole("menuitem", {
          name: item,
        }),
      );
      await screen.findByRole("dialog", { name: title });
      // When
      await userEvent.keyboard("{Escape}");
      // Then
      await waitFor(() => {
        expect(document.activeElement).toBe(recordCell(planner.id, "name"));
      });
    },
  );
});

describe("an account's details", () => {
  it("offer the row's menu, less Show details, in the panel's ⋯", async () => {
    managing();
    const panel = await openPanelFor("Fictional Planner");
    await userEvent.click(
      within(panel).getByRole("button", {
        name: "Actions for Fictional Planner",
      }),
    );
    expect(itemNames(await screen.findByRole("menu"))).toEqual([
      "Copy link",
      "Edit…",
      "Reset password…",
      "Deactivate…",
    ]);
  });

  it("put focus back on their ⋯ once a dialog its item opened closes", async () => {
    // Given
    managing();
    const panel = await openPanelFor("Fictional Planner");
    const more = within(panel).getByRole("button", {
      name: "Actions for Fictional Planner",
    });
    await userEvent.click(more);
    await userEvent.click(
      await screen.findByRole("menuitem", { name: "Reset password…" }),
    );
    await screen.findByRole("dialog", {
      name: "Reset the password for Fictional Planner",
    });
    // When
    await userEvent.keyboard("{Escape}");
    // Then
    await waitFor(() => {
      expect(document.activeElement).toBe(more);
    });
  });

  it("put focus back on the button at their foot once its dialog closes", async () => {
    // Given
    managing();
    const panel = await openPanelFor("Fictional Planner");
    const edit = within(panel).getByRole("button", { name: "Edit…" });
    await userEvent.click(edit);
    await screen.findByRole("dialog", { name: "Edit Fictional Planner" });
    // When
    await userEvent.keyboard("{Escape}");
    // Then
    await waitFor(() => {
      expect(document.activeElement).toBe(edit);
    });
  });
});

describe("after a new password is shown", () => {
  const resetting = () => {
    serverAnswers({
      "GET /api/session": manager,
      "GET /api/roles": roleList,
      "GET /api/accounts": accountList,
      [`POST /api/accounts/${planner.id}/password`]: () =>
        Response.json({ password: generated }),
    });
    renderApp("/accounts");
  };

  // Resets the password in the dialog open, then closes the new password's dialog with Done.
  async function resetAndDone() {
    const dialog = await screen.findByRole("dialog", {
      name: "Reset the password for Fictional Planner",
    });
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Reset password" }),
    );
    const shown = await screen.findByRole("dialog", {
      name: "Password for Fictional Planner",
    });
    await userEvent.click(within(shown).getByRole("button", { name: "Done" }));
  }

  it("puts focus back on the account's name, from its row's menu", async () => {
    resetting();
    await userEvent.click(
      within(await rowMenu("Fictional Planner")).getByRole("menuitem", {
        name: "Reset password…",
      }),
    );
    await resetAndDone();
    await waitFor(() => {
      expect(document.activeElement).toBe(recordCell(planner.id, "name"));
    });
  });

  it("puts focus back on the panel's ⋯, from its menu", async () => {
    resetting();
    const panel = await openPanelFor("Fictional Planner");
    const more = within(panel).getByRole("button", {
      name: "Actions for Fictional Planner",
    });
    await userEvent.click(more);
    await userEvent.click(
      await screen.findByRole("menuitem", { name: "Reset password…" }),
    );
    await resetAndDone();
    await waitFor(() => {
      expect(document.activeElement).toBe(more);
    });
  });

  it("puts focus back on the button at the panel's foot", async () => {
    resetting();
    const panel = await openPanelFor("Fictional Planner");
    const button = within(panel).getByRole("button", {
      name: "Reset password…",
    });
    await userEvent.click(button);
    await resetAndDone();
    await waitFor(() => {
      expect(document.activeElement).toBe(button);
    });
  });
});

describe("the last active account able to manage accounts", () => {
  const lastManager = () => {
    serverAnswers({
      "GET /api/session": manager,
      "GET /api/roles": roleList,
      "GET /api/accounts": () => Response.json({ accounts: [own, planner] }),
    });
    renderApp("/accounts");
  };

  const turnedOff = (menu: HTMLElement) => {
    const item = within(menu).getByRole("menuitem", { name: "Deactivate…" });
    return [
      item.getAttribute("aria-disabled"),
      document.getElementById(item.getAttribute("aria-describedby") ?? "")
        ?.textContent,
    ];
  };

  it("turns Deactivate… off in its row's menu, saying why", async () => {
    lastManager();
    await waitFor(async () => {
      expect(turnedOff(await rowMenu(own.name))).toEqual([
        "true",
        "No other account can manage accounts.",
      ]);
    });
  });

  it("turns Deactivate… off in its details' ⋯, saying why", async () => {
    lastManager();
    const panel = await openPanelFor(own.name);
    await userEvent.click(
      within(panel).getByRole("button", { name: `Actions for ${own.name}` }),
    );
    expect(turnedOff(await screen.findByRole("menu"))).toEqual([
      "true",
      "No other account can manage accounts.",
    ]);
  });
});
