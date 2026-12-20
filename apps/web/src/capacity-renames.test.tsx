// SPDX-License-Identifier: Apache-2.0

// Tests for drafted names on Capacity: a person's rename in their row, their manager heading and
// the lines naming them, and a feature team's rename in its heading, each as the Draft view shows it.

import type { DraftState, FeatureTeams, TeamMonths } from "@fathom/shared";
import { screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  allocations,
  featureTeams,
  grid,
  openAllocations,
} from "./test-capacity.tsx";
import {
  fictionalTeamMonths,
  gridNow,
  mobile,
  monthsUrl,
} from "./test-support.tsx";

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(`${gridNow}T12:00:00Z`));
});

afterEach(() => {
  vi.useRealTimers();
});

// Casey and their manager Blair, each renamed by a draft in the state given.
const renamedMonths = (state: DraftState): TeamMonths => {
  const renames = new Map([
    ["p-casey", "Casey Drafted"],
    ["p-blair", "Blair Drafted"],
  ]);
  return {
    ...fictionalTeamMonths,
    people: fictionalTeamMonths.people.map((person) => {
      const name = renames.get(person.id);
      return name === undefined
        ? person
        : {
            ...person,
            rename: {
              name,
              draft: {
                action: "changed",
                changed: ["name"],
                live: { name: person.preferredName },
                state,
              },
            },
          };
    }),
  };
};

// Mobile apps renamed by a draft waiting for approval.
const renamedTeams: FeatureTeams = {
  teams: featureTeams.teams.map((team) => ({
    ...team,
    name: "Mobile drafted",
    draft: {
      action: "changed",
      changed: ["name"],
      live: { name: mobile.name },
      state: "waiting",
      madeBy: "Fictional Editor",
      madeAt: "2027-03-01T15:00:00.000Z",
    },
  })),
};

const answers = (state: DraftState) => ({
  [monthsUrl]: () => Response.json(renamedMonths(state)),
  "GET /api/feature-teams": () => Response.json(renamedTeams),
});

const openRenamed = (search: string, state: DraftState = "waiting") =>
  openAllocations(search, { more: answers(state) });

// The tips of the marks in the cell holding the words given, the first where several do.
const tipsOf = (words: string) => {
  const held = screen.getAllByText(words)[0] as HTMLElement;
  const holder = held.closest("th, td") as HTMLElement;
  return [...holder.querySelectorAll("[data-tip]")].map((one) =>
    one.getAttribute("data-tip"),
  );
};

// A group's heading, found by words in it, with its marks' tips.
async function headingWith(words: string) {
  const shown = await grid();
  const heading = await waitFor(() => {
    const found = within(shown)
      .getAllByRole("rowheader")
      .find(({ textContent }) => textContent.includes(words));
    if (found === undefined) throw new Error("No heading yet");
    return found;
  });
  return {
    text: heading.textContent,
    tips: [...heading.querySelectorAll("[data-tip]")].map((one) =>
      one.getAttribute("data-tip"),
    ),
  };
}

const waiting = "Live. A change is waiting for approval.";

// Casey's allocation drafted to change, and Casey renamed, so their rows have a Live row under them.
const [casey, ...others] = allocations.allocations;
const caseyDrafted = {
  allocationsAnswer: () =>
    Response.json({
      ...allocations,
      allocations: [
        {
          ...(casey as (typeof allocations.allocations)[number]),
          draft: {
            action: "changed",
            months: { "2027-03": 100, "2027-05": null },
            state: "waiting",
            madeBy: "Fictional Editor",
            madeAt: null,
          },
        },
        ...others,
      ],
    }),
  more: answers("waiting"),
};

describe("a person's rename on Capacity's People", () => {
  it("names someone as their draft renames them, marked, beside live", async () => {
    openRenamed("?show=both");
    await grid();
    await screen.findByText("Casey Drafted");
    expect(tipsOf("Casey Drafted")).toEqual([
      "Draft: changed from “Casey Fictional”",
    ]);
    expect(screen.queryByText("Casey Fictional")).toBeNull();
  });

  it("names someone as they are live under Live only, marked while the rename waits", async () => {
    openRenamed("?show=live");
    await grid();
    await screen.findByText("Casey Fictional");
    expect(tipsOf("Casey Fictional")).toEqual([waiting]);
    expect(screen.queryByText("Casey Drafted")).toBeNull();
  });

  it("names someone as they are live once drafts are applied, where the rename was rejected", async () => {
    openRenamed("?show=drafts", "rejected");
    await grid();
    await screen.findByText("Casey Fictional");
    expect(screen.queryByText("Casey Drafted")).toBeNull();
  });

  it("names someone as they are live in their Live row, under the row their drafts make", async () => {
    // Given Casey's allocation drafted to change, and Casey renamed
    openAllocations("?show=both", caseyDrafted);
    await grid();
    await screen.findByText("Casey Drafted");

    // Then the Live row under Casey's draft row names them as they are live
    const liveRow = screen.getByText("Casey Fictional").closest("tr");
    expect(liveRow?.getAttribute("aria-hidden")).toBe("true");
  });

  it("heads a manager's people with the manager's drafted name, marked", async () => {
    openRenamed("?show=both&grouping=manager");
    const heading = await headingWith("Blair");
    expect(heading.text).toContain("Blair Drafted");
    expect(heading.tips).toEqual(["Draft: changed from “Blair Fictional”"]);
  });

  it("heads a feature team's people with the team's drafted name, marked", async () => {
    openRenamed("?show=both&grouping=feature-team");
    const heading = await headingWith("Mobile");
    expect(heading.text).toContain("Mobile drafted");
    expect(heading.tips).toEqual(["Draft: changed from “Mobile apps”"]);
  });
});

describe("a person's rename on Capacity's Features", () => {
  it("marks a renamed lead in their team's heading", async () => {
    // Given Checkout on Mobile apps, whose lead Blair is renamed
    openAllocations("?mode=features&grouping=feature-team&show=both", {
      allocationsAnswer: () =>
        Response.json({
          ...allocations,
          features: allocations.features.map((feature) => ({
            ...feature,
            teamId: mobile.id,
          })),
        }),
      more: answers("waiting"),
    });
    await screen.findByRole("grid", { name: "Features by month" });
    const heading = await waitFor(() => {
      const found = screen
        .getAllByRole("rowheader")
        .find(({ textContent }) => textContent.includes("Mobile"));
      if (found === undefined) throw new Error("No heading yet");
      return found;
    });
    expect(heading.textContent).toContain("Lead Blair Drafted");
    expect(
      [...heading.querySelectorAll("[data-tip]")].map((one) =>
        one.getAttribute("data-tip"),
      ),
    ).toContain("Draft: changed from “Blair Fictional”");
  });

  const openFeatures = async (show: string, state: DraftState = "waiting") => {
    openRenamed(`?mode=features&show=${show}`, state);
    await screen.findByRole("grid", { name: "Features by month" });
  };

  it("names someone in a feature's lines as their draft renames them, marked", async () => {
    await openFeatures("both");
    await screen.findAllByText("Casey Drafted");
    expect(tipsOf("Casey Drafted")).toContain(
      "Draft: changed from “Casey Fictional”",
    );
  });

  it("names someone in a feature's Live row as they are live", async () => {
    // Given Casey's allocation drafted to change, and Casey renamed
    openAllocations("?mode=features&show=both", caseyDrafted);
    await screen.findByRole("grid", { name: "Features by month" });
    await screen.findAllByText("Casey Drafted");

    // Then only the Live rows under the feature's drafted lines name Casey as they are live
    const liveRows = screen
      .getAllByText("Casey Fictional")
      .map((name) => name.closest("tr")?.getAttribute("aria-hidden"));
    expect(new Set(liveRows)).toEqual(new Set(["true"]));
  });

  it("names someone in a feature's lines as they are live under Live only", async () => {
    await openFeatures("live");
    await screen.findAllByText("Casey Fictional");
    expect(screen.queryByText("Casey Drafted")).toBeNull();
  });

  it("names someone in a feature's lines as they are live once a rejected rename is taken back", async () => {
    await openFeatures("drafts", "rejected");
    await screen.findAllByText("Casey Fictional");
    expect(screen.queryByText("Casey Drafted")).toBeNull();
  });
});
