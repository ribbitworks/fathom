// SPDX-License-Identifier: Apache-2.0

// Tests for changing a person's manager on an earlier day, from their panel beside the org chart.

import { screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import {
  bodyOf,
  positions,
  renderApp,
  serverAnswers,
} from "./test-support.tsx";
import {
  setUpEachTest,
  session,
  person,
  robin,
  sasha,
  uma,
  peopleAnswer,
  chart,
  panel,
} from "./test-person-panel.tsx";

setUpEachTest();

describe("changing a manager beside the org chart on an earlier day", () => {
  const day = "2025-01-01";
  const saved = Response.json.bind(Response, {
    changeSetId: "00000000-0000-4000-8000-0000000000c1",
  });
  const changesDates = [
    "people:view",
    "people:edit",
    "feature-teams:view",
    "personal:view",
    "personal:edit",
    "plan:view",
    "features:view",
  ];

  function onDay(
    permissions = changesDates,
    shown = day,
    people = [robin, sasha, uma],
    peopleThen = people,
  ) {
    const fetch = serverAnswers({
      "GET /api/session": session(permissions),
      "GET /api/people": peopleAnswer(people),
      [`GET /api/people?on=${shown}`]: peopleAnswer(peopleThen),
      "GET /api/lists": () => Response.json({ lists: [positions] }),
      "GET /api/unpublished": () => Response.json({ changes: [] }),
      "GET /api/org-chart": () =>
        Response.json({ people: chart, drafted: chart }),
      [`GET /api/org-chart?on=${shown}`]: () =>
        Response.json({ people: chart, drafted: chart }),
      "PATCH /api/people/3": saved,
    });
    return fetch;
  }

  const change = (label: string) =>
    screen.queryByRole("button", { name: `Change ${label}` });

  it("offers only the manager, and changes it from that day", async () => {
    const fetch = onDay();
    renderApp(`/org-chart?open=E3&day=${day}`);
    await panel("Uma Fictional");
    expect(change("Name")).toBeNull();
    expect(change("Position")).toBeNull();
    expect(change("Reporting since")).toBeNull();
    await userEvent.click(change("Reports to") as HTMLElement);
    await userEvent.click(
      await screen.findByRole("option", { name: /Robin Fictional/ }),
    );
    await waitFor(() => {
      expect(bodyOf(fetch, "PATCH", "/api/people/3")).toEqual([
        { managerId: "1", managerFrom: day },
      ]);
    });
  });

  const openOn = (employeeId: string) => {
    serverAnswers({
      "GET /api/session": session(changesDates),
      "GET /api/people": peopleAnswer([robin, sasha, uma]),
      [`GET /api/people?on=${day}`]: peopleAnswer([robin, sasha]),
      "GET /api/lists": () => Response.json({ lists: [positions] }),
      "GET /api/unpublished": () => Response.json({ changes: [] }),
      [`GET /api/org-chart?on=${day}`]: () =>
        Response.json({ people: chart, drafted: chart }),
    });
    renderApp(`/org-chart?open=${employeeId}&day=${day}`);
  };

  it("says someone isn't employed on that day, under their name as today's People has it", async () => {
    openOn("E3");
    expect(
      await screen.findByText((text) => text.startsWith("Not employed on ")),
    ).toBeDefined();
    expect(
      screen.getByRole("heading", { name: "Uma Fictional" }),
    ).toBeDefined();
  });

  // Today's People holds everyone the role is shown on any day, so an ID it lacks names nobody the
  // role may see, whatever the day.
  it("says no one has an ID today's People has nobody with, whatever the day", async () => {
    openOn("E9");
    expect(await screen.findByText("No one has ID E9.")).toBeDefined();
    expect(screen.getByRole("heading", { name: "Details" })).toBeDefined();
  });

  describe("a manager who has left by that day", () => {
    // Sasha left before the day, and Uma still reports to her then.
    const gone = person("2", "Sasha Fictional", {
      manager: { id: "1", preferredName: "Robin Fictional" },
      isManager: true,
      endDate: "2024-12-31",
    });

    it("shows their details, marked Left", async () => {
      onDay(changesDates, day, [robin, gone, uma], [robin, uma]);
      renderApp(`/org-chart?open=E2&day=${day}`);
      const details = await panel("Sasha Fictional");
      expect(within(details).getByText("Left")).toBeDefined();
    });

    it("warns on End of those still reporting to them", async () => {
      onDay(changesDates, day, [robin, gone, uma], [robin, uma]);
      renderApp(`/org-chart?open=E2&day=${day}`);
      const details = await panel("Sasha Fictional");
      expect(within(details).getByText("1 report")).toBeDefined();
    });

    it("offers nothing to change", async () => {
      onDay(changesDates, day, [robin, gone, uma], [robin, uma]);
      renderApp(`/org-chart?open=E2&day=${day}`);
      await panel("Sasha Fictional");
      expect(change("Reports to")).toBeNull();
    });

    it("says the details could not load while today's people fail to, and shows them after Try again", async () => {
      let failing = true;
      serverAnswers({
        "GET /api/session": session(changesDates),
        "GET /api/people": () =>
          failing
            ? new Response(null, { status: 500 })
            : peopleAnswer([robin, gone, uma])(),
        [`GET /api/people?on=${day}`]: peopleAnswer([robin, uma]),
        "GET /api/lists": () => Response.json({ lists: [positions] }),
        "GET /api/unpublished": () => Response.json({ changes: [] }),
        [`GET /api/org-chart?on=${day}`]: () =>
          Response.json({ people: chart, drafted: chart }),
      });
      renderApp(`/org-chart?open=E2&day=${day}`);
      expect(
        await screen.findByText("Fathom could not load this person."),
      ).toBeDefined();
      expect(screen.queryByText(/isn't employed/u)).toBeNull();
      failing = false;
      await userEvent.click(screen.getByRole("button", { name: "Try again" }));
      expect(await panel("Sasha Fictional")).toBeDefined();
    });
  });

  it("withdraws a drafted move when the live manager is chosen again, keeping the live line's date", async () => {
    // Given Uma drafted from Sasha, since 2024-05-01, to Robin
    const fetch = onDay(changesDates, day, [
      robin,
      sasha,
      person("3", "Uma Fictional", {
        manager: { id: "1", preferredName: "Robin Fictional" },
        managerFrom: day,
        draft: {
          action: "changed",
          changed: ["managerId", "managerFrom"],
          live: {
            managerId: "2",
            managerFrom: "2024-05-01",
            values: {},
            links: {},
          },
          state: "waiting",
          madeBy: null,
          madeAt: null,
        },
      }),
    ]);
    renderApp(`/org-chart?open=E3&day=${day}`);
    await panel("Uma Fictional");
    await userEvent.click(change("Reports to") as HTMLElement);
    await userEvent.click(
      await screen.findByRole("option", { name: /Sasha Fictional/ }),
    );
    await waitFor(() => {
      expect(bodyOf(fetch, "PATCH", "/api/people/3")).toEqual([
        { managerId: "2", managerFrom: "2024-05-01" },
      ]);
    });
  });

  it("offers no change to someone whose current line started after that day", async () => {
    // Given Sasha's current line, from 2024-03-01, after an earlier line in force on the day shown
    onDay(
      changesDates,
      "2024-02-29",
      [robin, sasha, uma],
      [robin, { ...sasha, managerFrom: "2023-01-01" }, uma],
    );
    renderApp("/org-chart?open=E2&day=2024-02-29");
    await panel("Sasha Fictional");
    expect(change("Reports to")).toBeNull();
  });

  it("offers Position on People where the manager can't change, for a role that may change past values", async () => {
    onDay(
      changesDates,
      "2024-02-29",
      [robin, sasha, uma],
      [robin, { ...sasha, managerFrom: "2023-01-01" }, uma],
    );
    renderApp("/people?open=E2&day=2024-02-29");
    await panel("Sasha Fictional");
    expect(change("Reports to")).toBeNull();
    expect(change("Position")).not.toBeNull();
  });

  it("offers no change to those who may not change Personal details", async () => {
    onDay(changesDates.filter((one) => one !== "personal:edit"));
    renderApp(`/org-chart?open=E3&day=${day}`);
    await panel("Uma Fictional");
    expect(change("Reports to")).toBeNull();
  });
});
