// SPDX-License-Identifier: Apache-2.0

// Tests for Capacity's Features tab: a row per feature and activity naming who is on it each month,
// Short or Over against its team size, its feature team's heading with its lead, and the people
// each month sums to.

import type {
  Allocations,
  FeatureTeam,
  FeatureTeamDraft,
} from "@fathom/shared";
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

  // Mobile apps renamed and given another lead by a draft, or with the lead the draft leaves it.
  const headingIn = async (
    show: string,
    {
      leadId = "p-casey",
      liveLead = "p-blair",
      draft = {},
      afterOpening,
      ...named
    }: Partial<Pick<FeatureTeam, "names" | "hires">> & {
      leadId?: string | null;
      liveLead?: string | null;
      draft?: Partial<FeatureTeamDraft>;
      // What happens once the heading is drawn, before it is read.
      afterOpening?: () => Promise<void>;
    } = {},
  ) => {
    openAllocations(`?mode=features&grouping=feature-team&show=${show}`, {
      allocationsAnswer: () => Response.json(staffed),
      more: {
        "GET /api/feature-teams": () =>
          Response.json({
            teams: featureTeams.teams.map((team) => ({
              ...team,
              name: "Mobile drafted",
              leadId,
              names: {
                "p-casey": "Casey Fictional",
                "p-blair": "Blair Fictional",
              },
              ...named,
              draft: {
                action: "changed",
                changed: ["name", "leadId"],
                live: { name: mobile.name, leadId: liveLead },
                leadDay: "2027-04-01",
                state: "waiting",
                madeBy: "Fictional Editor",
                madeAt: "2027-03-01T15:00:00.000Z",
                ...draft,
              },
            })),
          }),
      },
    });
    const grid = await screen.findByRole("grid", { name: "Features by month" });
    const headingNow = () =>
      waitFor(() => {
        const found = within(grid)
          .getAllByRole("rowheader")
          .find(({ textContent }) => textContent.includes("Mobile"));
        if (found === undefined) throw new Error("No heading yet");
        return found;
      });
    await headingNow();
    await afterOpening?.();
    const heading = await headingNow();
    const tips = [...heading.querySelectorAll("[data-tip]")].map((one) =>
      one.getAttribute("data-tip"),
    );
    const text = heading.textContent;
    const filledIn = heading.querySelector("[style*=italic]")?.textContent;
    document.body.replaceChildren();
    return { text, tips, filledIn };
  };
  const waiting = "Live. A change is waiting for approval.";

  it("names a feature team and its lead as the Draft menu shows them, marking what a draft changes", async () => {
    const drafted = [
      "Draft: changed from “Mobile apps”",
      "Draft: changed from “Blair Fictional”, from Apr 1, 2027",
    ];
    const both = await headingIn("both");
    expect(both.text).toContain("Mobile drafted");
    expect(both.text).toContain("Lead Casey Fictional");
    expect(both.tips).toEqual(drafted);

    const applied = await headingIn("drafts");
    expect(applied.text).toContain("Lead Casey Fictional");
    expect(applied.tips).toEqual(drafted);

    const live = await headingIn("live");
    expect(live.text).toContain("Mobile apps");
    expect(live.text).toContain("Lead Blair Fictional");
    expect(live.text).not.toContain("Casey");
    expect(live.tips).toEqual([waiting, waiting]);
  });

  // Capacity opened five minutes before Apr 1 in Vancouver, then drafts applied after midnight,
  // well before the session would end.
  const openedBeforeMidnight = () => {
    vi.setSystemTime(new Date("2027-04-01T06:55:00Z"));
    return async () => {
      await userEvent.click(
        screen.getByRole("button", { name: "Draft: Drafts & Live" }),
      );
      const applied = await screen.findByRole("menuitem", {
        name: "Drafts applied",
      });
      vi.setSystemTime(new Date("2027-04-01T07:05:00Z"));
      await userEvent.click(applied);
      await screen.findByRole("button", { name: "Draft: Drafts applied" });
    };
  };

  it("keeps a drafted lead's day against the day the page opened on, after the clock passes midnight", async () => {
    const afterOpening = openedBeforeMidnight();
    expect((await headingIn("both", { afterOpening })).tips).toContain(
      "Draft: changed from “Blair Fictional”, from Apr 1, 2027",
    );
  });

  it("dates a change of lead given no day from today, once the clock passes the day the page opened on", async () => {
    const afterOpening = openedBeforeMidnight();
    expect(
      (await headingIn("both", { afterOpening, draft: { leadDay: undefined } }))
        .tips,
    ).toContain("Draft: changed from “Blair Fictional”, from Apr 1, 2027");
  });

  it("takes a rejected draft of a feature team back once drafts are applied", async () => {
    const draft = { state: "rejected" } as const;
    const applied = await headingIn("drafts", { draft });
    expect(applied.text).toContain("Mobile apps");
    expect(applied.text).toContain("Lead Blair Fictional");
    expect(applied.tips).toEqual([]);
    expect((await headingIn("both", { draft })).tips).toEqual([
      "Rejected, changed from “Mobile apps”",
      "Rejected, changed from “Blair Fictional”, from Apr 1, 2027",
    ]);
  });

  it("marks a lead a draft takes away or fills in, with nothing after it where there is none", async () => {
    const taken = await headingIn("both", { leadId: null });
    expect(taken.tips).toContain(
      "Draft, emptied, was “Blair Fictional”, from Apr 1, 2027",
    );
    expect(taken.text).not.toContain("Lead Blair");
    const unfilled = await headingIn("live", { liveLead: null });
    expect(unfilled.tips).toEqual([waiting, waiting]);
    expect(unfilled.text).not.toContain("Casey");
  });

  it("names a lead the grid has no row for, a planned hire's made name in italics", async () => {
    const hire = { expected: "2027-04", keyNumber: 1 };
    const { text, tips, filledIn } = await headingIn("both", {
      leadId: "h-made",
      liveLead: "h-filled",
      names: { "h-made": "Developer H-1", "h-filled": "Emery Fictional" },
      hires: { "h-made": { ...hire, shownId: "H-1" }, "h-filled": hire },
    });
    expect(text).toContain("Lead Developer H-1");
    expect(filledIn).toBe("Developer H-1");
    expect(tips).toContain(
      "Draft: changed from “Emery Fictional”, from Apr 1, 2027",
    );
  });

  it("heads no team only drafted to be added in Live only", async () => {
    openAllocations("?mode=features&grouping=feature-team&show=live", {
      allocationsAnswer: () => Response.json(staffed),
      more: {
        "GET /api/feature-teams": () =>
          Response.json({
            teams: featureTeams.teams.map((team) => ({
              ...team,
              draft: {
                action: "created",
                changed: [],
                live: {},
                state: "waiting",
                madeBy: "Fictional Editor",
                madeAt: "2027-03-01T15:00:00.000Z",
              },
            })),
          }),
      },
    });
    const grid = await screen.findByRole("grid", { name: "Features by month" });

    await waitFor(() => {
      expect(grid.textContent).toContain("No feature team");
    });
    expect(grid.textContent).toContain("Checkout");
    expect(grid.textContent).not.toContain(mobile.name);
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
