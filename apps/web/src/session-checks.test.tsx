// SPDX-License-Identifier: Apache-2.0

// Tests for how often the session is checked, with the server's responses simulated.

import { fireEvent, screen, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { accountList, manager, roleList } from "./test-accounts-page.tsx";
import {
  fictionalUser,
  renderApp,
  serverAnswers,
  sidebar,
  signedIn,
  signedOut,
} from "./test-support.tsx";

const openAccounts = async (session: () => Response = manager) => {
  const fetch = serverAnswers({
    "GET /api/session": () => session(),
    "GET /api/roles": roleList,
    "GET /api/accounts": accountList,
  });
  const history = renderApp("/accounts");
  await screen.findByText("Fictional Planner");
  const checks = () =>
    fetch.mock.calls.filter(([called]) => called === "/api/session").length;
  return { history, checks };
};

const search = () => screen.getByPlaceholderText(/^Search/);

afterEach(() => {
  vi.useRealTimers();
});

describe("the session", () => {
  it("isn't asked for at each key typed in a search", async () => {
    const { history, checks } = await openAccounts();
    const before = checks();
    await userEvent.type(search(), "planner");
    expect(history.location.search).toContain("planner");
    expect(checks()).toBe(before);
  });

  it("is checked afresh, once, on a change of page", async () => {
    const { checks } = await openAccounts();
    const before = checks();
    await userEvent.click(
      within(sidebar()).getByRole("link", { name: "Roles" }),
    );
    await screen.findByRole("heading", { name: "Roles" });
    expect(checks()).toBe(before + 1);
  });

  it("leaves the page in place when a check of it fails", async () => {
    let session = manager;
    const { checks } = await openAccounts(() => session());
    const before = checks();
    session = () =>
      Response.json({ worded: true, error: "Too many" }, { status: 429 });
    // Use after a while keeps the session alive, which asks for it.
    vi.useFakeTimers({ toFake: ["Date"], now: Date.now() + 6 * 60_000 });
    fireEvent.keyDown(window);
    await vi.waitFor(() => {
      expect(checks()).toBeGreaterThan(before);
    });
    await userEvent.type(search(), "planner");
    expect(screen.getByText("Fictional Planner")).toBeDefined();
    expect(screen.queryByText(/could not reach its server/)).toBeNull();
  });

  it("is never kept for the next person to sign in on the same page", async () => {
    let session: () => Response = signedIn;
    serverAnswers({
      "GET /api/session": () => session(),
      "POST /api/auth/sign-out": () => {
        session = signedOut;
        return Response.json({ success: true });
      },
      "POST /api/auth/sign-in/email": () => {
        session = () =>
          Response.json({
            ...fictionalUser,
            user: { ...fictionalUser.user, name: "Another Person" },
          });
        return Response.json({});
      },
    });
    renderApp("/");
    await userEvent.click(
      await screen.findByRole("button", { name: "Account, Fictional Person" }),
    );
    await userEvent.click(
      await screen.findByRole("menuitem", { name: "Sign out" }),
    );
    await userEvent.type(
      await screen.findByLabelText("Email address"),
      "another@example.test",
    );
    await userEvent.type(screen.getByLabelText("Password"), "fictional");
    await userEvent.click(screen.getByRole("button", { name: "Sign in" }));
    expect(
      await screen.findByRole("button", { name: "Account, Another Person" }),
    ).toBeDefined();
  });
});
