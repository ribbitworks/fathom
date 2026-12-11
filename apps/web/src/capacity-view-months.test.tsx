// SPDX-License-Identifier: Apache-2.0

// Tests of a saved view on Capacity keeping the month its grid shows, against a simulated server.

import { screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { openAllocations } from "./test-capacity.tsx";
import { answer, featureTeamsAt, reader } from "./test-feature-teams.tsx";
import {
  bodyOf,
  fictionalTeamMonths,
  gridNow,
  monthsUrl,
  renderApp,
} from "./test-support.tsx";

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(`${gridNow}T12:00:00Z`));
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("a saved view keeping its month", () => {
  const later = {
    id: "00000000-0000-4000-8000-0000000000c1",
    name: "Autumn",
    scope: "personal",
    definition: { grouping: "manager", day: "2027-09-01" },
    canChange: true,
    canShare: false,
  };

  function open(search: string, views: object[] = []) {
    const fetch = answer({
      "GET /api/session": reader,
      [monthsUrl]: () => Response.json(fictionalTeamMonths),
      "GET /api/views/feature-assignments": () => Response.json(views),
      "POST /api/views/feature-assignments": () =>
        Response.json({ view: later, changeSetId: null }, { status: 201 }),
    });
    const history = renderApp(featureTeamsAt(search));
    return { fetch, history };
  }

  const counted = async () => (await screen.findByRole("status")).textContent;

  it("keeps the month counted when Keep this month is ticked", async () => {
    // Given the grid on the current month
    const { fetch } = open("?grouping=manager");

    // When the view is saved keeping the month
    await userEvent.click(
      await screen.findByRole("button", { name: "Views, changed" }),
    );
    await userEvent.click(
      await screen.findByRole("menuitem", { name: "Save view…" }),
    );
    const dialog = await screen.findByRole("dialog", { name: "Save view" });
    await userEvent.click(
      within(dialog).getByRole("checkbox", { name: "Keep this month" }),
    );
    await userEvent.type(
      within(dialog).getByRole("textbox", { name: "Name" }),
      "Autumn{Enter}",
    );

    // Then the month's first day is saved with it
    await waitFor(() => {
      expect(bodyOf(fetch, "POST", "/api/views/feature-assignments")).toEqual([
        {
          name: "Autumn",
          scope: "personal",
          definition: { grouping: "manager", day: "2027-03-01" },
        },
      ]);
    });
  });

  it("names the month beside a view keeping one, and moves the grid to it", async () => {
    // Given the grid on the current month, with a view kept on a later one
    const { history } = open("", [later]);
    expect(await counted()).toMatch(/^Mar 2027: /u);

    // When the view is chosen
    await userEvent.click(screen.getByRole("button", { name: "Views" }));
    await userEvent.click(
      await screen.findByRole("menuitem", { name: "Autumn, Sep 2027" }),
    );

    // Then the grid counts that month
    await waitFor(() => {
      expect(screen.getByRole("status").textContent).toMatch(/^Sep 2027: /u);
    });
    expect(history.location.search).toContain("day=2027-09-01");
  });

  it("applies the view just saved on the month it keeps", async () => {
    // Given the grid on the current month
    const { history } = open("?grouping=manager");

    // When the view is saved keeping the month
    await userEvent.click(
      await screen.findByRole("button", { name: "Views, changed" }),
    );
    await userEvent.click(
      await screen.findByRole("menuitem", { name: "Save view…" }),
    );
    const dialog = await screen.findByRole("dialog", { name: "Save view" });
    await userEvent.click(
      within(dialog).getByRole("checkbox", { name: "Keep this month" }),
    );
    await userEvent.type(
      within(dialog).getByRole("textbox", { name: "Name" }),
      "Autumn{Enter}",
    );

    // Then the address names the month the saved view keeps
    await waitFor(() => {
      expect(history.location.search).toContain(`view=${later.id}`);
    });
    expect(history.location.search).toContain("day=2027-09-01");
  });

  it("moves the grid to the view's month each time it is applied", async () => {
    // Given the view applied, then the grid moved back to today
    open("", [later]);
    await counted();
    await userEvent.click(screen.getByRole("button", { name: "Views" }));
    await userEvent.click(
      await screen.findByRole("menuitem", { name: "Autumn, Sep 2027" }),
    );
    await waitFor(() => {
      expect(screen.getByRole("status").textContent).toMatch(/^Sep 2027: /u);
    });
    await userEvent.click(screen.getByRole("button", { name: "Today" }));
    await waitFor(() => {
      expect(screen.getByRole("status").textContent).toMatch(/^Mar 2027: /u);
    });

    // When it is applied again
    await userEvent.click(screen.getByRole("button", { name: /^Views/u }));
    await userEvent.click(
      await screen.findByRole("menuitem", { name: /^Autumn, Sep 2027/u }),
    );

    // Then the grid counts its month again
    await waitFor(() => {
      expect(screen.getByRole("status").textContent).toMatch(/^Sep 2027: /u);
    });
  });

  it("keeps the month on Allocations too", async () => {
    // Given Allocations, with a view kept on a later month
    const allocationsView = { ...later, definition: { day: "2027-09-01" } };
    const history = openAllocations("", {
      more: {
        "GET /api/views/capacity": () => Response.json([allocationsView]),
      },
    });
    expect(await counted()).toMatch(/^Mar 2027: /u);

    // When the view is chosen
    await userEvent.click(screen.getByRole("button", { name: /^Views/u }));
    await userEvent.click(
      await screen.findByRole("menuitem", { name: /^Autumn, Sep 2027/u }),
    );

    // Then the grid counts that month
    await waitFor(() => {
      expect(screen.getByRole("status").textContent).toMatch(/^Sep 2027: /u);
    });
    expect(history.location.search).toContain("day=2027-09-01");
  });

  it("opens on the month the address names", async () => {
    open("?day=2027-09-01");

    expect(await counted()).toMatch(/^Sep 2027: /u);
  });

  it("opens on the current month for a month the grid doesn't hold", async () => {
    open("?day=2031-01-01");

    expect(await counted()).toMatch(/^Mar 2027: /u);
  });
});
