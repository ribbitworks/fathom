// SPDX-License-Identifier: Apache-2.0

// Tests for a name another account has, which the server refuses, on the Accounts page: the refusal
// shows under Name, with focus in it, in the New account and Edit dialogs.

import { screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  accountList,
  manager,
  openEditFor,
  roleList,
} from "./test-accounts-page.tsx";
import { refusal } from "./test-refusal.ts";
import { renderApp, serverAnswers } from "./test-support.tsx";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("a name another account has", () => {
  it("shows the refusal under Name in New account, with focus in it", async () => {
    serverAnswers({
      "GET /api/session": manager,
      "GET /api/roles": roleList,
      "GET /api/accounts": accountList,
      "POST /api/accounts": () =>
        refusal(409, "Another account has that name.", { field: "name" }),
    });
    renderApp("/accounts");
    await userEvent.click(
      await screen.findByRole("button", { name: "New account" }),
    );
    const dialog = await screen.findByRole("dialog");
    const name = within(dialog).getByLabelText("Name");
    await userEvent.type(name, "Fictional Planner");
    await userEvent.type(
      within(dialog).getByLabelText("Email address"),
      "twin@example.test",
    );
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Create account" }),
    );
    await waitFor(() => {
      expect(name.getAttribute("aria-invalid")).toBe("true");
    });
    expect(
      within(dialog).getByText("Another account has that name."),
    ).toBeDefined();
    expect(within(dialog).queryByRole("alert")).toBeNull();
    expect(document.activeElement).toBe(name);
  });

  it("shows the refusal under Name in Edit, with focus in it", async () => {
    serverAnswers({
      "GET /api/session": manager,
      "GET /api/roles": roleList,
      "GET /api/accounts": accountList,
      "PATCH /api/accounts/10000000-0000-4000-8000-000000000002": () =>
        refusal(409, "Another account has that name.", { field: "name" }),
    });
    renderApp("/accounts");
    const dialog = await openEditFor("Fictional Planner");
    const name = within(dialog).getByLabelText("Name");
    await userEvent.clear(name);
    await userEvent.type(name, "Fictional Former");
    await userEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    await waitFor(() => {
      expect(name.getAttribute("aria-invalid")).toBe("true");
    });
    expect(
      within(dialog).getByText("Another account has that name."),
    ).toBeDefined();
    expect(within(dialog).queryByRole("alert")).toBeNull();
    expect(document.activeElement).toBe(name);
  });
});
