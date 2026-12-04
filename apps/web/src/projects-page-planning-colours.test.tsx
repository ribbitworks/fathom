// SPDX-License-Identifier: Apache-2.0

// Tests for a feature's and an activity's own colour in their details: shown, or else their feature
// team's, and chosen from the colour menu by those who may.

import { screen, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { featureDraft, squareIn } from "./test-support.tsx";
import {
  activity,
  answers,
  choicesWithTeamColour,
  featureEditor,
  featurePlan,
  first,
  openPage,
  plan,
  sent,
  sidePanel,
  teamId,
  withRelease,
} from "./test-projects-page.tsx";

afterEach(() => {
  vi.unstubAllGlobals();
});

const changeColour = () =>
  within(sidePanel()).queryByRole("button", { name: "Change Colour" });

const openFeature = (
  more: Partial<Parameters<typeof featurePlan>[0]> = {},
  colours = false,
) =>
  openPage(
    `/features?open=${first.id}`,
    featurePlan({ canColourFeatures: colours, ...more }),
    {
      ...answers,
      [`PUT /api/features/${first.id}/colour`]: () =>
        new Response(null, { status: 204 }),
    },
    featureEditor,
  );

const onTeam = { ...first, featureTeamId: teamId };

describe("a feature's colour in its details", () => {
  it("is its team's, dimmed, while it has none of its own, with no menu for one who may not choose it", async () => {
    await openFeature({ features: [onTeam] });
    const words = await within(sidePanel()).findByText("Team's colour");
    expect(squareIn(words.closest("dd"))).toBe("teal");
    expect(words.style.color).toBe("var(--mantine-color-dimmed)");
    expect(changeColour()).toBeNull();
  });

  it("is its own, by name, once chosen", async () => {
    await openFeature({ features: [{ ...onTeam, colour: "grape" }] });
    const words = await within(sidePanel()).findByText("Grape");
    expect(squareIn(words.closest("dd"))).toBe("grape");
  });

  it("is chosen at once from the menu, and undone from its notification", async () => {
    const { fetch } = await openFeature({ features: [onTeam] }, true);
    await userEvent.click(
      await within(sidePanel()).findByRole("button", { name: "Change Colour" }),
    );
    const teams = await screen.findByRole("menuitem", {
      name: "Team's colour",
    });
    expect(squareIn(teams)).toBe("teal");
    await userEvent.click(screen.getByRole("menuitem", { name: "Grape" }));
    expect(
      await screen.findByText("Fictional First now has the colour Grape."),
    ).toBeDefined();
    await userEvent.click(screen.getByRole("button", { name: "Undo" }));
    await vi.waitFor(() => {
      expect(sent(fetch, `PUT /api/features/${first.id}/colour`)).toEqual([
        { colour: "grape" },
        { colour: null },
      ]);
    });
  });

  it("goes back to its team's", async () => {
    const { fetch } = await openFeature(
      { features: [{ ...onTeam, colour: "grape" }] },
      true,
    );
    await userEvent.click(
      await within(sidePanel()).findByRole("button", { name: "Change Colour" }),
    );
    await userEvent.click(
      await screen.findByRole("menuitem", { name: "Team's colour" }),
    );
    expect(
      await screen.findByText("Fictional First now has the team's colour."),
    ).toBeDefined();
    expect(sent(fetch, `PUT /api/features/${first.id}/colour`)).toEqual([
      { colour: null },
    ]);
  });

  it("is none on a feature with no team, whose menu offers No colour", async () => {
    await openFeature({ features: [first] }, true);
    await userEvent.click(
      await within(sidePanel()).findByRole("button", { name: "Change Colour" }),
    );
    expect(
      await screen.findByRole("menuitem", { name: "No colour" }),
    ).toBeDefined();
    expect(
      screen.queryByRole("menuitem", { name: "Team's colour" }),
    ).toBeNull();
  });

  it.each(["created", "deleted"] as const)(
    "can't be chosen while a draft is to have the feature %s",
    async (action) => {
      await openFeature(
        { features: [{ ...onTeam, draft: featureDraft({ action }) }] },
        true,
      );
      await within(sidePanel()).findByText("Team's colour");
      expect(changeColour()).toBeNull();
    },
  );
});

describe("an activity's colour in its details", () => {
  const shown = activity({ featureTeamId: teamId });
  const openActivity = (permissions: string[], edits = true) =>
    openPage(
      `/activities?open=${shown.id}`,
      plan({ activities: [shown], canEditFeatures: edits }),
      {
        ...answers,
        ...withRelease,
        "GET /api/projects/choices": choicesWithTeamColour(null),
        [`PUT /api/activities/${shown.id}/colour`]: () =>
          new Response(null, { status: 204 }),
      },
      permissions,
    );

  it("is chosen by one who edits activities, from a team with no colour", async () => {
    const { fetch } = await openActivity(featureEditor);
    await userEvent.click(
      await within(sidePanel()).findByRole("button", { name: "Change Colour" }),
    );
    const teams = await screen.findByRole("menuitem", {
      name: "Team's colour",
    });
    expect(squareIn(teams)).toBeUndefined();
    await userEvent.click(screen.getByRole("menuitem", { name: "Lime" }));
    expect(
      await screen.findByText("Fictional Migration now has the colour Lime."),
    ).toBeDefined();
    expect(sent(fetch, `PUT /api/activities/${shown.id}/colour`)).toEqual([
      { colour: "lime" },
    ]);
  });

  it("can't be chosen by one who only reads activities", async () => {
    await openActivity(["plan:view", "features:view"], false);
    await within(sidePanel()).findByText("Team's colour");
    expect(changeColour()).toBeNull();
  });
});
