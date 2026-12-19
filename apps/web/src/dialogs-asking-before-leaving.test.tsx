// SPDX-License-Identifier: Apache-2.0

// The role and account dialogs: leaving one with changes asks first, by Cancel, Esc or the ×.

import { screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  accountList,
  generated,
  holdingRoles,
  manager,
  openEditFor,
  own,
  planner,
  productManagerRole,
  roleList as accountRoleList,
  showsGeneratedPassword,
  teamMemberRole,
} from "./test-accounts-page.tsx";
import {
  box,
  openDialog,
  openFromMenu,
  roleEditor,
  roleList,
} from "./test-roles-page.tsx";
import { renderApp, serverAnswers } from "./test-support.tsx";

afterEach(() => {
  vi.unstubAllGlobals();
});

const question = (title: string) =>
  screen.findByRole("dialog", { name: title });

async function answer(title: string, button: string) {
  await userEvent.click(
    within(await question(title)).getByRole("button", { name: button }),
  );
}

async function closesAtOnce() {
  await waitFor(() => {
    expect(screen.queryByRole("dialog")).toBeNull();
  });
}

const closeButton = (dialog: HTMLElement) =>
  within(dialog).getByRole("button", { name: "Close dialog" });

describe("the role dialog", () => {
  const openRoles = () => {
    serverAnswers({
      "GET /api/session": roleEditor,
      "GET /api/roles": roleList,
    });
    renderApp("/roles");
  };

  it("asks before a new role with a name typed is left, keeping it until discarded", async () => {
    openRoles();
    const dialog = await openDialog("New role", "New role");
    await userEvent.type(within(dialog).getByLabelText("Name"), "Planners");
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Cancel" }),
    );
    await answer("Discard the new role?", "Keep adding");
    expect(within(dialog).getByLabelText<HTMLInputElement>("Name").value).toBe(
      "Planners",
    );
    await userEvent.keyboard("{Escape}");
    await answer("Discard the new role?", "Discard");
    await closesAtOnce();
  });

  it("asks before a role with a box changed is left by the ×", async () => {
    openRoles();
    const dialog = await openFromMenu(
      "Fictional Auditors",
      "Edit…",
      "Edit Fictional Auditors",
    );
    await userEvent.click(box(dialog, "View People"));
    await userEvent.click(closeButton(dialog));
    await answer("Discard changes to the role?", "Discard");
    await closesAtOnce();
  });

  it("closes at once when nothing has changed", async () => {
    openRoles();
    const dialog = await openFromMenu(
      "Fictional Auditors",
      "Copy…",
      "Copy Fictional Auditors",
    );
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Cancel" }),
    );
    await closesAtOnce();
  });
});

describe("the account dialogs", () => {
  const openAccounts = () => {
    serverAnswers({
      "GET /api/session": manager,
      "GET /api/roles": accountRoleList,
      "GET /api/accounts": accountList,
    });
    renderApp("/accounts");
  };

  it("asks before a new account with a name typed is left by Esc, keeping it until discarded", async () => {
    openAccounts();
    await userEvent.click(
      await screen.findByRole("button", { name: "New account" }),
    );
    const dialog = await screen.findByRole("dialog", { name: "New account" });
    await userEvent.type(
      within(dialog).getByLabelText("Name"),
      "Fictional Hire",
    );
    await userEvent.keyboard("{Escape}");
    await answer("Discard the new account?", "Keep adding");
    expect(within(dialog).getByLabelText<HTMLInputElement>("Name").value).toBe(
      "Fictional Hire",
    );
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Cancel" }),
    );
    await answer("Discard the new account?", "Discard");
    await closesAtOnce();
  });

  it("asks before a changed account is left, and not before an unchanged one", async () => {
    openAccounts();
    const unchanged = await openEditFor("Fictional Planner");
    await userEvent.click(
      within(unchanged).getByRole("button", { name: "Cancel" }),
    );
    await closesAtOnce();
    const dialog = await openEditFor("Fictional Planner");
    await userEvent.type(within(dialog).getByLabelText("Name"), " Two");
    await userEvent.click(closeButton(dialog));
    await answer("Discard changes to the account?", "Discard");
    await closesAtOnce();
  });

  it("asks nothing when an account's roles are only ticked again in another order", async () => {
    serverAnswers({
      "GET /api/session": manager,
      "GET /api/roles": accountRoleList,
      "GET /api/accounts": () =>
        Response.json({
          accounts: [
            own,
            {
              ...planner,
              ...holdingRoles(productManagerRole, teamMemberRole),
            },
          ],
        }),
    });
    renderApp("/accounts");
    const dialog = await openEditFor("Fictional Planner");
    const productManager = within(dialog).getByRole("checkbox", {
      name: /^Product Manager/u,
    });
    await userEvent.click(productManager);
    await userEvent.click(productManager);
    await userEvent.click(
      within(dialog).getByRole("radio", { name: "Product Manager" }),
    );
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Cancel" }),
    );
    await closesAtOnce();
  });

  it("asks nothing about the new account once created and its password copied", async () => {
    serverAnswers({
      "GET /api/session": manager,
      "GET /api/roles": accountRoleList,
      "GET /api/accounts": accountList,
      "POST /api/accounts": () =>
        Response.json(
          {
            account: { ...planner, name: "Fictional Hire" },
            password: generated,
          },
          { status: 201 },
        ),
    });
    renderApp("/accounts");
    await userEvent.click(
      await screen.findByRole("button", { name: "New account" }),
    );
    const dialog = await screen.findByRole("dialog", { name: "New account" });
    await userEvent.type(
      within(dialog).getByLabelText("Name"),
      "Fictional Hire",
    );
    await userEvent.type(
      within(dialog).getByLabelText("Email address"),
      "hire@example.test",
    );
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Create account" }),
    );
    await showsGeneratedPassword("Fictional Hire");
    await userEvent.keyboard("{Escape}");
    await closesAtOnce();
  });
});
