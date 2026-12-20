// SPDX-License-Identifier: Apache-2.0

// Tests of People leaving out those who have left until Show departed is chosen in the Views menu.

import { screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { tickInViews } from "./test-menus.tsx";
import {
  address,
  avery,
  blake,
  openAt,
  order,
  role,
  shownNames,
  site,
} from "./test-people-page.tsx";

afterEach(() => {
  vi.unstubAllGlobals();
});

const casey = {
  id: "p3",
  keyNumber: 3,
  preferredName: "Casey Fictional",
  employeeId: "E3",
  positionId: "position-1",
  startDate: "2018-05-01",
  endDate: "2020-01-31",
  values: {},
};

const withCasey = () =>
  Response.json({ people: [avery, blake, casey], fields: [site, role], order });

describe("Show departed", () => {
  it("leaves out those who have left until it's chosen, keeping the choice in the address", async () => {
    // Given Casey, who has left, among two who haven't
    const { history } = await openAt("/people", {
      "GET /api/people": withCasey,
    });
    expect(shownNames()).toEqual(["Avery Fictional", "Blake Fictional"]);

    // When Show departed is chosen
    await tickInViews("Show departed (1)");

    // Then Casey shows, and the address keeps the choice
    await waitFor(() => {
      expect(shownNames()).toEqual([
        "Avery Fictional",
        "Blake Fictional",
        "Casey Fictional",
      ]);
    });
    expect(address(history)).toContain("departed=shown");
  });

  it("is last in the Views menu, after the view's own items and its hidden columns", async () => {
    await openAt("/people?search=Fictional", { "GET /api/people": withCasey });
    await userEvent.click(screen.getByRole("button", { name: /^Views/u }));
    const items = within(
      await screen.findByRole("menu", { name: /^Views/u }),
    ).getAllByRole("menuitem");
    expect(items.map(({ textContent }) => textContent)).toEqual([
      "Clear view",
      "Save view…",
      "Show Key",
      "Show departed (1)",
    ]);
  });

  it("offers hiding them again while they show, though nobody has left", async () => {
    const { history } = await openAt("/people?departed=shown");
    await tickInViews("Show departed (0), chosen");
    await waitFor(() => {
      expect(address(history)).not.toContain("departed");
    });
  });

  it("still opens the details of someone who has left", async () => {
    await openAt("/people?open=E3", { "GET /api/people": withCasey });
    expect(
      await screen.findByRole("heading", { name: /Casey Fictional/u }),
    ).toBeTruthy();
    expect(shownNames()).not.toContain("Casey Fictional");
  });
});
