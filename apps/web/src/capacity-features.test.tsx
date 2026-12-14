// SPDX-License-Identifier: Apache-2.0

// Tests for Capacity's Features tab: a row per feature and activity naming who is on it each month,
// Short or Over against its team size, its feature team's heading with its lead, and the people
// each month sums to.

import type { Allocations } from "@fathom/shared";
import { screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { anyMonthKey } from "./team-months.tsx";
import {
  allocations,
  featureTeams,
  openAllocations,
  seesAllocations,
} from "./test-capacity.tsx";
import {
  fictionalRelease,
  fictionalStream,
  streamId,
  streamsAnswer,
} from "./test-releases.ts";
import { gridNow, mobile } from "./test-support.tsx";

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(`${gridNow}T12:00:00Z`));
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

// Checkout on Mobile apps, needing two people from Mar 2027 to Apr 2027, and an activity on no team.
const staffed: Allocations = {
  ...allocations,
  features: [
    {
      id: "f-checkout",
      name: "Checkout",
      meaning: "in-progress",
      colour: null,
      teamId: mobile.id,
      effort: {
        live: {
          estimate: 100,
          needed: 120,
          firstMonth: "2027-03",
          lastMonth: "2027-04",
          ends: null,
          team: {
            people: 2,
            first: "2027-03-01",
            last: "2027-04-30",
            hoursEach: 120,
            bufferPercent: 20,
            months: 2,
          },
        },
      },
    },
  ],
  activities: [
    {
      id: "a-general",
      name: "General",
      owner: "Crane Control",
      meaning: "in-progress",
      colour: null,
      teamId: null,
    },
  ],
};

const openFeatures = (search = "") =>
  openAllocations(`?mode=features${search}`, {
    allocationsAnswer: () => Response.json(staffed),
  });

const cellOf = (row: string, month: string) => {
  const grid = screen.getByRole("grid", { name: "Features by month" });
  const heading = within(grid).getByRole("columnheader", { name: month });
  const index = [...(heading.parentElement?.children ?? [])].indexOf(heading);
  const named = within(grid)
    .getAllByRole("row")
    .find((one) => one.textContent.includes(row)) as HTMLElement;
  return named.children.item(index) as HTMLElement;
};

describe("Capacity's Features", () => {
  it("names who is on each work each month, then how far short of its team size they are", async () => {
    openFeatures();
    await screen.findByRole("grid", { name: "Features by month" });

    await waitFor(() => {
      expect(cellOf("Checkout", "Mar 2027").textContent).toContain(
        "Casey Fictional50%",
      );
    });
    expect(cellOf("Checkout", "Mar 2027").textContent).toContain("Short−1.5");
    // The gap's line is the cell's last, after the names'.
    expect(
      [...cellOf("Checkout", "Mar 2027").querySelectorAll("[data-tip]")]
        .at(-1)
        ?.getAttribute("data-tip"),
    ).toBe("Team size 2, 0.5 allocated");
    expect(cellOf("General (Crane Control)", "Mar 2027").textContent).toBe("");
  });

  it("counts the features and activities", async () => {
    openFeatures();

    expect((await screen.findByRole("status")).textContent).toBe(
      "Mar 2027: 1 feature, 1 activity",
    );
  });

  it("heads each feature team with its lead and the people on its work this month, and sums each month's people", async () => {
    openFeatures("&grouping=feature-team");
    const grid = await screen.findByRole("grid", { name: "Features by month" });

    await waitFor(() => {
      expect(grid.textContent).toContain("Lead Blair Fictional");
    });
    expect(grid.textContent).toContain("1 person");
    expect(grid.textContent).toContain("No feature team");
    expect(cellOf("Total, people", "Mar 2027").textContent).toBe("0.5");
  });

  it("keeps the work someone is allocated to, or that nobody is, by the People filter", async () => {
    const shownFor = async (filter: object) => {
      openFeatures(
        `&filters=${encodeURIComponent(JSON.stringify({ [anyMonthKey]: filter }))}`,
      );
      const grid = await screen.findByRole("grid", {
        name: "Features by month",
      });
      await waitFor(() => {
        expect(within(grid).getAllByRole("row").length).toBeGreaterThan(1);
      });
      return [
        grid.textContent.includes("Checkout"),
        grid.textContent.includes("General (Crane Control)"),
      ];
    };

    expect(await shownFor({ any: ["p-casey"] })).toEqual([true, false]);
    document.body.replaceChildren();
    expect(await shownFor({ empty: true })).toEqual([false, true]);
  });

  it("names no lead for a team with none, and counts its people and planned hires", async () => {
    openAllocations("?mode=features&grouping=feature-team", {
      allocationsAnswer: () =>
        Response.json({
          ...staffed,
          allocations: [
            ...staffed.allocations,
            {
              id: "a-3",
              personId: null,
              plannedHireId: "h-tester",
              featureId: "f-checkout",
              activityId: null,
              months: { "2027-03": 50 },
            },
          ],
        }),
      more: {
        "GET /api/feature-teams": () =>
          Response.json({
            teams: featureTeams.teams.map((team) => ({
              ...team,
              leadId: null,
            })),
          }),
      },
    });
    const grid = await screen.findByRole("grid", { name: "Features by month" });

    await waitFor(() => {
      expect(grid.textContent).toContain("2 people");
    });
    expect(grid.textContent).not.toContain("Lead ");
  });

  it("groups the work under each project needing it, and under the release it targets", async () => {
    const placed: Allocations = {
      ...staffed,
      features: staffed.features.map((one) => ({
        ...one,
        projectIds: ["p-crane"],
        target: { streamId, startsOn: "2027-01-01" },
      })),
      activities: staffed.activities.map((one) => ({
        ...one,
        projectIds: ["p-crane"],
      })),
      projects: [
        { id: "p-crane", name: "Crane Control", externalId: "P-2001" },
      ],
    };
    const grouped = async (grouping: string, heading: string) => {
      openAllocations(`?mode=features&grouping=${grouping}`, {
        permissions: [...seesAllocations, "features:view"],
        allocationsAnswer: () => Response.json(placed),
        more: {
          "GET /api/release-streams": streamsAnswer([
            fictionalStream({ releases: [fictionalRelease()] }),
          ]),
        },
      });
      const grid = await screen.findByRole("grid", {
        name: "Features by month",
      });
      await waitFor(() => {
        expect(grid.textContent).toContain(heading);
      });
      const text = grid.textContent;
      document.body.replaceChildren();
      return text;
    };

    expect(await grouped("project", "P-2001 Crane Control")).not.toContain(
      "No project",
    );
    // The activity is of a project, so in no release.
    expect(
      await grouped("release", "Fictional Majors: Fictional One"),
    ).toContain("No release");
  });

  it("offers Project and Release only to a reader who reads projects and features", async () => {
    openAllocations("?mode=features", {
      permissions: seesAllocations,
      allocationsAnswer: () => Response.json(staffed),
    });
    await screen.findByRole("grid", { name: "Features by month" });
    await userEvent.click(screen.getByRole("button", { name: "Group by" }));
    await screen.findByRole("menuitem", { name: /Feature team/u });
    expect(screen.queryByRole("menuitem", { name: /Release/u })).toBeNull();
    expect(screen.queryByRole("menuitem", { name: /Project/u })).toBeNull();
  });

  it("groups by release once the schedules arrive, as one list until then", async () => {
    const answers: ((answer: Response) => void)[] = [];
    const streams = new Promise<Response>((resolve) => {
      answers.push(resolve);
    });
    openAllocations("?mode=features&grouping=release", {
      permissions: [...seesAllocations, "features:view"],
      allocationsAnswer: () => Response.json(staffed),
      more: { "GET /api/release-streams": () => streams },
    });
    const grid = await screen.findByRole("grid", { name: "Features by month" });
    await waitFor(() => {
      expect(grid.textContent).toContain("Checkout");
    });
    expect(grid.textContent).not.toContain("No release");

    answers.forEach((answer) => {
      answer(streamsAnswer([])());
    });

    await waitFor(() => {
      expect(grid.textContent).toContain("No release");
    });
  });
});
