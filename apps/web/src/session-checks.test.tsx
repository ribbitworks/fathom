// SPDX-License-Identifier: Apache-2.0

// Tests for how often the session is checked, with the server's responses simulated: typing changes the
// page's address at every key, and the server allows each client only so many requests a minute.

import { screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { accountList, manager, roleList } from "./test-accounts-page.tsx";
import { renderApp, serverAnswers, sidebar } from "./test-support.tsx";

const openAccounts = async () => {
  const fetch = serverAnswers({
    "GET /api/session": manager,
    "GET /api/roles": roleList,
    "GET /api/accounts": accountList,
  });
  const history = renderApp("/accounts");
  await screen.findByText("Fictional Planner");
  const checks = () =>
    fetch.mock.calls.filter(([called]) => called === "/api/session").length;
  return { history, checks };
};

describe("the session", () => {
  it("isn't asked for at each key typed in a search", async () => {
    const { history, checks } = await openAccounts();
    const before = checks();
    await userEvent.type(screen.getByPlaceholderText(/^Search/), "planner");
    expect(history.location.search).toContain("planner");
    expect(checks()).toBe(before);
  });

  it("is checked afresh on a change of page", async () => {
    const { checks } = await openAccounts();
    const before = checks();
    await userEvent.click(
      within(sidebar()).getByRole("link", { name: "Roles" }),
    );
    await waitFor(() => {
      expect(checks()).toBe(before + 1);
    });
  });
});
