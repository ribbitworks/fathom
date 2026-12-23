// SPDX-License-Identifier: Apache-2.0

// Tests for the Capacity page's Allocations tab, Feature assignments' old addresses and Capacity's
// saved views.

import {
  type Allocation,
  type Allocations,
  monthsBetween,
} from "@fathom/shared";
import { screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  address,
  allocations,
  chart,
  featureTeams,
  grid,
  openAllocations,
  seesAllocations,
  session,
} from "./test-capacity.tsx";
import {
  fictionalTeamMonths,
  gridNow,
  recordCell,
  monthsUrl,
  renderApp,
  serverAnswers,
} from "./test-support.tsx";
import { viewsMenuLayout } from "./test-people-page.tsx";

const rowOf = (name: string) =>
  screen.getByText(name).closest("tr") as HTMLElement;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(`${gridNow}T12:00:00Z`));
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("Capacity's Allocations", () => {
  it("shows each person's and planned hire's features with their percentages", async () => {
    // Given Casey on Checkout at 50% in March and April 2027, and Payments tester at 100% from
    // April 2027, the month it is expected
    openAllocations();
    await grid();

    // Then Casey's two months show the feature, under a whole month by half, and every later month
    // is not allocated
    const casey = within(rowOf("Casey Fictional"));
    expect(casey.getAllByText("Checkout")).toHaveLength(2);
    expect(casey.getAllByText("\u221250%")).toHaveLength(2);
    expect(casey.getAllByText("Not allocated")).toHaveLength(
      monthsBetween("2027-05", "2028-02").length,
    );
    // And the planned hire shows a whole month from April 2027 to February 2028, the last shown
    expect(within(rowOf("Payments tester")).getAllByText("100%")).toHaveLength(
      monthsBetween("2027-04", "2028-02").length,
    );
  });

  it("heads the total rows with their unit", async () => {
    openAllocations();
    await grid();

    expect(
      screen.getByRole("rowheader", { name: "Organization, person-months" }),
    ).toBeDefined();
  });

  it("groups only by feature team, saying nothing, for those who do not see Confidential data", async () => {
    openAllocations("", { permissions: seesAllocations });
    await grid();

    expect(screen.queryByText(/needs Confidential access/u)).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Group by" }));
    expect(
      await screen.findByRole("menuitem", { name: /Feature team/u }),
    ).toBeDefined();
    expect(screen.queryByRole("menuitem", { name: /Manager/u })).toBeNull();
  });

  it("says when the allocations could not load, and tries again", async () => {
    let answers = 0;
    openAllocations("", {
      allocationsAnswer: () => {
        answers += 1;
        return answers === 1
          ? Response.json({}, { status: 500 })
          : Response.json(allocations);
      },
    });

    await screen.findByText("Fathom could not load the allocations.");
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));

    expect(await grid()).toBeDefined();
  });

  describe("with a draft taking Casey off Checkout", () => {
    const drafted: Allocations = {
      ...allocations,
      allocations: allocations.allocations.map((allocation) =>
        allocation.id === "a-1"
          ? {
              ...allocation,
              draft: {
                action: "deleted" as const,
                state: "waiting" as const,
                months: {},
                madeBy: "Engineering Manager",
                madeAt: null,
              },
            }
          : allocation,
      ),
    };

    it("marks the feature with Live's dot in the Live row", async () => {
      openAllocations("", {
        allocationsAnswer: () => Response.json(drafted),
      });
      await grid();

      const [draftRow] = screen
        .getAllByText("Casey Fictional")
        .map((name) => name.closest("tr") as HTMLElement)
        .filter((row) => row.getAttribute("aria-hidden") === null);
      const live = draftRow?.nextElementSibling as HTMLElement;
      expect(live.getAttribute("aria-hidden")).toBe("true");
      expect(within(live).getAllByText(", live")).toHaveLength(2);
    });

    it("marks the feature live only, naming the change", async () => {
      openAllocations("?show=live", {
        allocationsAnswer: () => Response.json(drafted),
      });
      await grid();

      expect(
        rowOf("Casey Fictional").querySelectorAll(
          '[data-tip="Live. Its removal is waiting for approval."]',
        ),
      ).toHaveLength(2);
    });
  });

  describe("with drafts taking Casey over a whole month", () => {
    // Casey is on Checkout at half in March and April, which drafts make 150% in March and 200% in
    // April: Checkout whole, and Billing added at half, then whole.
    const waiting = (months: Allocation["months"]) => ({
      state: "waiting" as const,
      months,
      madeBy: "Engineering Manager",
      madeAt: null,
    });
    const drafted: Allocations = {
      ...allocations,
      allocations: [
        ...allocations.allocations.map((allocation) =>
          allocation.id === "a-1"
            ? {
                ...allocation,
                draft: {
                  action: "changed" as const,
                  ...waiting({ "2027-03": 100, "2027-05": null }),
                },
              }
            : allocation,
        ),
        {
          id: "a-3",
          personId: "p-casey",
          plannedHireId: null,
          featureId: "f-billing",
          activityId: null,
          months: {},
          draft: {
            action: "created" as const,
            ...waiting({ "2027-03": 50, "2027-04": 100, "2027-05": null }),
          },
        },
      ],
      features: [
        ...allocations.features,
        {
          id: "f-billing",
          name: "Billing",
          meaning: "in-progress",
          colour: null,
        },
      ],
    };

    // Casey's drafted row, not the Live row under it, which screen readers skip.
    const caseyDrafted = () =>
      screen
        .getAllByText("Casey Fictional")
        .map((name) => name.closest("tr") as HTMLElement)
        .find((row) => row.getAttribute("aria-hidden") === null) as HTMLElement;

    it("marks the drafted row over by its drafted months, and the Live row under by its live ones, under Drafts & Live", async () => {
      openAllocations("", {
        allocationsAnswer: () => Response.json(drafted),
      });
      await grid();

      const draftRow = caseyDrafted();
      const draftedRow = within(draftRow);
      const liveRow = within(draftRow.nextElementSibling as HTMLElement);
      expect(draftedRow.getAllByText("Over")).toHaveLength(2);
      expect(draftedRow.getByText("+50%")).toBeDefined();
      expect(draftedRow.getByText("+100%")).toBeDefined();
      expect(draftedRow.queryByText("Under")).toBeNull();
      expect(liveRow.getAllByText("−50%")).toHaveLength(2);
    });

    it("keeps the drafted row alone once Over is chosen, under Drafts & Live", async () => {
      // Given Allocations under Drafts & Live, with Casey drafted over
      openAllocations("", {
        allocationsAnswer: () => Response.json(drafted),
      });
      await grid();

      // When Over is chosen in the Views menu
      await userEvent.click(screen.getByRole("button", { name: "Views" }));
      await userEvent.click(
        await screen.findByRole("menuitem", { name: "Over (1)" }),
      );

      // Then Casey's drafted row stays, without the planned hire, whose month is whole
      await waitFor(() => {
        expect(screen.queryByText("Payments tester")).toBeNull();
      });
      expect(within(caseyDrafted()).getAllByText("Over")).toHaveLength(2);
    });

    it("sets the choices keeping only some rows apart in the Views menu, not under Hidden", async () => {
      openAllocations("", {
        allocationsAnswer: () => Response.json(drafted),
      });
      await grid();

      expect(await viewsMenuLayout()).toEqual([
        "Manage views",
        "Clear view",
        "Save view…",
        "—",
        "Over (1)",
        "Under (3)",
      ]);
    });
  });

  it("counts people and planned hires apart in Metrics", async () => {
    openAllocations();
    await grid();

    await userEvent.click(screen.getByRole("button", { name: "Metrics" }));

    expect(
      (await screen.findByRole("region", { name: "Metrics" })).textContent,
    ).toMatch(/people and 1 planned hire/u);
  });

  it("opens no cell for editing", async () => {
    openAllocations();
    await grid();

    expect(
      recordCell("p-casey", "2027-03")?.getAttribute("aria-readonly"),
    ).toBe("true");
  });
});

describe("a feature's rename on Capacity's Allocations", () => {
  const renamed =
    (state: "waiting" | "rejected", drafted = allocations.allocations) =>
    () =>
      Response.json({
        allocations: drafted,
        activities: [],
        features: [
          {
            id: "f-checkout",
            name: "Checkout Phase 2",
            meaning: "in-progress",
            colour: null,
            rename: {
              action: "changed",
              changed: ["name"],
              live: { name: "Checkout" },
              state,
            },
          },
        ],
      });

  it("shows a rejected rename beside live marked rejected, as the tables do", async () => {
    // Given Checkout's rename rejected, with Drafts & Live, the Draft view to start
    openAllocations("", { allocationsAnswer: renamed("rejected") });
    await grid();

    // Then Casey's months name the draft's name, marked rejected
    const casey = within(rowOf("Casey Fictional"));
    expect(casey.getAllByText("Checkout Phase 2")).toHaveLength(2);
    expect(casey.getAllByText(/Rejected/u)).toHaveLength(2);
    for (const name of casey.getAllByText("Checkout Phase 2")) {
      expect(name.closest("[class*=changedValue]")).not.toBeNull();
    }
  });

  it.each([["drafts"], ["live"]])(
    "shows the live name for a rejected rename with Draft view %s",
    async (show) => {
      openAllocations(`?show=${show}`, {
        allocationsAnswer: renamed("rejected"),
      });
      await grid();

      const casey = within(rowOf("Casey Fictional"));
      expect(casey.getAllByText("Checkout")).toHaveLength(2);
      expect(casey.queryByText("Checkout Phase 2")).toBeNull();
      for (const name of casey.getAllByText("Checkout")) {
        expect(name.closest("[class*=changedValue]")).toBeNull();
      }
    },
  );

  it("offers the feature in the filter by its live name where the view shows it live", async () => {
    // Given Checkout's rename rejected, with Live only
    openAllocations("?show=live", { allocationsAnswer: renamed("rejected") });
    await grid();

    // When the Allocations filter opens
    await userEvent.click(screen.getByRole("button", { name: "Allocations" }));
    const filter = await screen.findByRole("dialog", {
      name: "Filter Allocated to",
    });

    // Then it offers Checkout by its live name
    expect(
      within(filter).getByRole("checkbox", { name: "Checkout" }),
    ).toBeDefined();
    expect(
      within(filter).queryByRole("checkbox", { name: "Checkout Phase 2" }),
    ).toBeNull();
  });

  it("names the feature as it is live in a person's Live row, beside the draft row", async () => {
    // Given Casey's allocation drafted to change, and Checkout's rename waiting
    const [casey, ...others] = allocations.allocations;
    const drafted = [
      {
        ...(casey as (typeof allocations.allocations)[number]),
        draft: {
          action: "changed" as const,
          months: { "2027-03": 100, "2027-05": null },
          state: "waiting" as const,
          madeBy: "Fictional Editor",
          madeAt: null,
        },
      },
      ...others,
    ];
    openAllocations("", { allocationsAnswer: renamed("waiting", drafted) });
    await grid();

    // Then the Live row under Casey's draft row names Checkout as it is live
    const liveRow = screen
      .getAllByText("Casey Fictional")
      .map((name) => name.closest("tr") as HTMLElement)
      .find((row) => row.getAttribute("aria-hidden") === "true");
    expect(liveRow?.textContent).toContain("Checkout");
    expect(liveRow?.textContent).not.toContain("Checkout Phase 2");
  });

  it("takes back an activity's rejected rename with drafts applied, as a feature's", async () => {
    // Given Casey on an activity whose rename was rejected
    openAllocations("?show=drafts", {
      allocationsAnswer: () =>
        Response.json({
          allocations: [
            {
              id: "a-activity",
              personId: "p-casey",
              plannedHireId: null,
              featureId: null,
              activityId: "act-rehearsal",
              months: { "2027-03": 50, "2027-05": null },
            },
          ],
          features: [],
          activities: [
            {
              id: "act-rehearsal",
              name: "Fictional Rehearsal Phase 2",
              meaning: "in-progress",
              colour: null,
              owner: "FP-1 Fictional Project",
              rename: {
                action: "changed",
                changed: ["name"],
                live: { name: "Fictional Rehearsal" },
                state: "rejected",
              },
            },
          ],
        }),
    });
    await grid();

    // Then Casey's months name the activity as it is live
    const casey = within(rowOf("Casey Fictional"));
    expect(casey.getAllByText("Fictional Rehearsal")).toHaveLength(2);
    expect(casey.queryByText("Fictional Rehearsal Phase 2")).toBeNull();
  });

  it("shows a waiting rename with drafts applied", async () => {
    openAllocations("?show=drafts", { allocationsAnswer: renamed("waiting") });
    await grid();

    expect(
      within(rowOf("Casey Fictional")).getAllByText("Checkout Phase 2"),
    ).toHaveLength(2);
  });
});

describe("Feature assignments' old addresses", () => {
  const answered = () => {
    serverAnswers({
      "GET /api/session": session(seesAllocations),
      [monthsUrl]: () => Response.json(fictionalTeamMonths),
      "GET /api/allocations": () => Response.json(allocations),
      "GET /api/org-chart": () => Response.json(chart),
      "GET /api/feature-teams": () => Response.json(featureTeams),
    });
  };

  it("opens People for its Allocations mode, with the same view", async () => {
    answered();
    const history = renderApp(
      "/feature-assignments?mode=allocations&grouping=feature-team",
    );

    await waitFor(() => {
      expect(history.location.pathname).toBe("/capacity");
    });
    expect(address(history)).toBe("?grouping=feature-team&mode=people");
    expect(await grid()).toBeDefined();
  });

  it("opens Features for the page itself", async () => {
    answered();
    const history = renderApp("/feature-assignments");

    await waitFor(() => {
      expect(history.location.pathname).toBe("/capacity");
    });
    expect(address(history)).toBe("?mode=features");
  });
});

describe("Capacity's saved views", () => {
  it("applies a saved view, keeping the mode in the address", async () => {
    // Given a saved view of Casey alone
    const saved = {
      id: "00000000-0000-4000-8000-0000000000a3",
      name: "Casey",
      scope: "shared",
      definition: { search: "Casey" },
      canChange: true,
      canShare: true,
    };
    serverAnswers({
      "GET /api/session": session([...seesAllocations, "configuration:view"]),
      [monthsUrl]: () => Response.json(fictionalTeamMonths),
      "GET /api/allocations": () => Response.json(allocations),
      "GET /api/org-chart": () => Response.json(chart),
      "GET /api/feature-teams": () => Response.json(featureTeams),
      "GET /api/views/capacity": () => Response.json([saved]),
    });
    const history = renderApp("/capacity?mode=people");
    await grid();

    // When it is chosen in the Views menu
    await userEvent.click(screen.getByRole("button", { name: "Views" }));
    await userEvent.click(
      await screen.findByRole("menuitem", { name: /^Casey/u }),
    );

    // Then the view and the mode are both in the address, and Casey is shown alone
    await waitFor(() => {
      expect(address(history)).toBe(
        `?search=Casey&view=${saved.id}&mode=people`,
      );
    });
    expect(screen.queryByText("Payments tester")).toBeNull();
  });

  it.each([
    ["edits allocations", ["allocations:edit"], true],
    ["only changes configuration", ["configuration:edit"], false],
  ] as const)(
    "offers the choice of sharing a view to a role that %s: %s",
    async (_role, more, offered) => {
      serverAnswers({
        "GET /api/session": session([
          ...seesAllocations,
          "configuration:view",
          ...more,
        ]),
        [monthsUrl]: () => Response.json(fictionalTeamMonths),
        "GET /api/allocations": () => Response.json(allocations),
        "GET /api/org-chart": () => Response.json(chart),
        "GET /api/feature-teams": () => Response.json(featureTeams),
        "GET /api/views/capacity": () => Response.json([]),
      });
      renderApp("/capacity?mode=people&search=Casey");
      await grid();

      await userEvent.click(
        await screen.findByRole("button", { name: /^Views/u }),
      );
      await userEvent.click(
        await screen.findByRole("menuitem", { name: "Save view…" }),
      );

      const dialog = await screen.findByRole("dialog", { name: "Save view" });
      expect(
        within(dialog).queryByRole("checkbox", {
          name: "Share",
        }) !== null,
      ).toBe(offered);
    },
  );
});
