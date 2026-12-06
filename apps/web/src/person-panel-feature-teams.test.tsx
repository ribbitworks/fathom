// SPDX-License-Identifier: Apache-2.0

// Tests for a person's feature teams in their details, with the server's responses simulated.

import { screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { positions, renderApp, serverAnswers } from "./test-support.tsx";
import {
  setUpEachTest,
  viewer,
  peopleAnswer,
  chart,
  panel,
  row,
} from "./test-person-panel.tsx";

setUpEachTest();

describe("a person's feature teams", () => {
  const team = (id: string, name: string, leadId: string | null) => ({
    id,
    keyNumber: 1,
    name,
    leadId,
    colour: null,
    members: ["2"],
    names: {},
  });
  const featureTeams = [
    team("00000000-0000-4000-8000-0000000000f1", "Fictional Beacon", "2"),
    team("00000000-0000-4000-8000-0000000000f2", "Fictional Lighthouse", "1"),
    team("00000000-0000-4000-8000-0000000000f3", "Fictional Pier", "gone"),
    team("00000000-0000-4000-8000-0000000000f4", "Fictional Quay", null),
    {
      ...team("00000000-0000-4000-8000-0000000000f5", "Fictional Wharf", "1"),
      members: ["1"],
    },
  ];
  const open = (teams: object[]) => {
    serverAnswers({
      "GET /api/session": viewer,
      "GET /api/people": peopleAnswer(),
      "GET /api/lists": () => Response.json({ lists: [positions] }),
      "GET /api/unpublished": () => Response.json({ changes: [] }),
      "GET /api/org-chart": () =>
        Response.json({ people: chart, drafted: chart }),
      "GET /api/feature-teams": () => Response.json({ teams }),
    });
    return renderApp("/people?open=E2");
  };
  const section = () => screen.getByRole("region", { name: "Feature teams" });

  it("lists those they lead alone, linking to the team on the org chart", async () => {
    open(featureTeams);
    await panel("Sasha Fictional");
    await waitFor(() => {
      expect(
        [...section().querySelectorAll("li")].map(
          ({ textContent }) => textContent,
        ),
      ).toEqual(["Fictional Beacon"]);
    });
    expect(
      [...section().querySelectorAll("dt")].map(
        ({ textContent }) => textContent,
      ),
    ).toEqual(["Leads"]);
    expect(
      within(section())
        .getByRole("link", { name: "Fictional Beacon" })
        .getAttribute("href"),
    ).toBe(
      "/org-chart?view=feature-teams&featureTeam=00000000-0000-4000-8000-0000000000f1&open=E2",
    );
  });

  it("reads None under Leads for someone who leads no team", async () => {
    open(featureTeams.filter(({ leadId }) => leadId !== "2"));
    await panel("Sasha Fictional");
    await waitFor(() => {
      expect(
        within(section()).getByText("Leads").nextElementSibling?.textContent,
      ).toBe("None");
    });
  });

  it("names their reporting team apart from feature teams beside People", async () => {
    open([]);
    await panel("Sasha Fictional");
    expect([
      row("Reporting team").textContent,
      within(row("Team name")).getByText("Fictional crew"),
    ]).toEqual([expect.stringContaining("Fictional team"), expect.anything()]);
  });
});
