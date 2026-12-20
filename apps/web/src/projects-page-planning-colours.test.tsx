// SPDX-License-Identifier: Apache-2.0

// Tests for a feature's and an activity's own colour: shown before its name and in its details, or
// else its feature team's, always named by the colour, and chosen by those who may, from the details'
// colour menu or in New feature and New activity.

import { screen, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { changeMade } from "./notices.tsx";
import { featureDraft, squareIn } from "./test-support.tsx";
import {
  activity,
  addingAnswer,
  answers,
  choicesWithTeamColour,
  featureEditor,
  featurePlan,
  first,
  newButton,
  openPage,
  plan,
  project,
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

// The menu's item for the team's colour, in its group named Feature team, after the palette's own.
const teamsItem = async (name: string) =>
  within(await screen.findByRole("group", { name: "Feature team" })).getByRole(
    "menuitem",
    { name },
  );

// The details' title's line, which holds its square, beside the heading itself.
const titleLine = async (name: string) =>
  (await within(sidePanel()).findByRole("heading", { name })).parentElement;

describe("a feature's colour in its details", () => {
  it("is its team's, named by the colour, while it has none of its own, with no menu for one who may not choose it", async () => {
    await openFeature({ features: [onTeam] });
    const words = await within(sidePanel()).findByText("Teal");
    expect(squareIn(words.closest("dd"))).toBe("teal");
    expect(words.style.color).toBe("");
    expect(changeColour()).toBeNull();
  });

  it("is its own, by name, once chosen", async () => {
    await openFeature({ features: [{ ...onTeam, colour: "grape" }] });
    const words = await within(sidePanel()).findByText("Grape");
    expect(squareIn(words.closest("dd"))).toBe("grape");
  });

  it("shows as a square before its name, in the table and the details' title, its team's while it has none", async () => {
    await openFeature({ features: [onTeam] });
    expect(squareIn(await titleLine(first.name))).toBe("teal");
    const cell = within(screen.getByRole("grid", { name: "Features" }))
      .getByText(first.name)
      .closest("td");
    expect(squareIn(cell)).toBe("teal");
  });

  it("shows no square before the name of a feature with no colour and no team, keeping its place in the table", async () => {
    await openFeature({ features: [first] });
    expect(squareIn(await titleLine(first.name))).toBeUndefined();
    const cell = within(screen.getByRole("grid", { name: "Features" }))
      .getByText(first.name)
      .closest("td");
    expect(squareIn(cell)).toBeUndefined();
    expect(cell?.querySelector("[data-colour-place]")).not.toBeNull();
  });

  it("is chosen at once from the menu, and undone from its notification", async () => {
    const { fetch } = await openFeature({ features: [onTeam] }, true);
    await userEvent.click(
      await within(sidePanel()).findByRole("button", { name: "Change Colour" }),
    );
    expect(squareIn(await teamsItem("Teal"))).toBe("teal");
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

  // A colour chosen in a feature's details, saved.
  const grapeChosen = async () => {
    const opened = await openFeature({ features: [onTeam] }, true);
    await userEvent.click(
      await within(sidePanel()).findByRole("button", { name: "Change Colour" }),
    );
    await userEvent.click(
      await screen.findByRole("menuitem", { name: "Grape" }),
    );
    await screen.findByText("Fictional First now has the colour Grape.");
    return opened;
  };

  const undoneWith = async (
    fetch: Awaited<ReturnType<typeof openFeature>>["fetch"],
  ) => {
    await vi.waitFor(() => {
      expect(sent(fetch, `PUT /api/features/${first.id}/colour`)).toEqual([
        { colour: "grape" },
        { colour: null },
      ]);
    });
  };

  it("is undone by Cmd+Z, as other changes saved at once are", async () => {
    // Given a colour chosen
    const { fetch } = await grapeChosen();

    // When Cmd+Z is pressed
    await userEvent.keyboard("{Meta>}z{/Meta}");

    // Then the colour before is put back
    await undoneWith(fetch);
  });

  it("is undone by Cmd+Z once its details have closed", async () => {
    // Given a colour chosen, then the feature's details closed
    const { fetch } = await grapeChosen();
    await userEvent.click(
      within(sidePanel()).getByRole("button", { name: "Close details" }),
    );

    // When Cmd+Z is pressed
    await userEvent.keyboard("{Meta>}z{/Meta}");

    // Then the colour before is put back
    await undoneWith(fetch);
  });

  it("only says it was chosen, offering no Undo, once a change is made while it saves", async () => {
    // Given a colour's save the server has yet to answer
    let answer: (response: Response) => void = () => undefined;
    await openPage(
      `/features?open=${first.id}`,
      featurePlan({ canColourFeatures: true, features: [onTeam] }),
      {
        ...answers,
        [`PUT /api/features/${first.id}/colour`]: () =>
          new Promise<Response>((resolve) => {
            answer = resolve;
          }),
      },
      featureEditor,
    );
    await userEvent.click(
      await within(sidePanel()).findByRole("button", { name: "Change Colour" }),
    );
    await userEvent.click(
      await screen.findByRole("menuitem", { name: "Grape" }),
    );

    // When another change is made, then the save is answered
    changeMade();
    answer(new Response(null, { status: 204 }));

    // Then the notification only says what was done
    await screen.findByText("Fictional First now has the colour Grape.");
    expect(screen.queryByRole("button", { name: "Undo" })).toBeNull();
  });

  it("goes back to its team's", async () => {
    const { fetch } = await openFeature(
      { features: [{ ...onTeam, colour: "grape" }] },
      true,
    );
    await userEvent.click(
      await within(sidePanel()).findByRole("button", { name: "Change Colour" }),
    );
    await userEvent.click(await teamsItem("Teal"));
    expect(
      await screen.findByText("Fictional First now has the colour Teal."),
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
    expect(screen.queryByRole("group", { name: "Feature team" })).toBeNull();
  });

  it.each(["created", "deleted"] as const)(
    "can't be chosen while a draft is to have the feature %s",
    async (action) => {
      await openFeature(
        { features: [{ ...onTeam, draft: featureDraft({ action }) }] },
        true,
      );
      await within(sidePanel()).findByText("Teal");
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
    const teams = await teamsItem("No colour");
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
    await within(sidePanel()).findByRole("heading", { name: shown.name });
    expect(changeColour()).toBeNull();
  });
});

describe("a colour in New feature and New activity", () => {
  const teamEditor = [...featureEditor, "people:view", "feature-teams:edit"];
  // Seeing people reads the lists too.
  const withLists = {
    ...answers,
    "GET /api/lists": () => Response.json({ lists: [] }),
  };
  const termsIn = (panel: HTMLElement) =>
    within(panel)
      .getAllByRole("term")
      .map(({ textContent }) => textContent);
  // The Colour row's value, after its term.
  const colourValue = () =>
    within(sidePanel())
      .getAllByRole("term")
      .find(({ textContent }) => textContent === "Colour")?.nextElementSibling;
  const openNew = async (colours: boolean) => {
    const start = featurePlan({ canColourFeatures: colours, features: [] });
    const opened = await openPage(
      "/features",
      start,
      { ...withLists, "POST /api/features": addingAnswer(() => start) },
      colours ? teamEditor : featureEditor,
    );
    await userEvent.click(await newButton("feature"));
    await userEvent.type(
      await screen.findByRole("textbox", { name: /^Name/ }),
      "Fictional Coloured",
    );
    return opened;
  };

  it("is offered after Feature team, as None until a team is chosen, to one who chooses features' colours, and sent on adding", async () => {
    const { fetch } = await openNew(true);
    const labels = termsIn(sidePanel());
    expect(labels.indexOf("Colour")).toBe(labels.indexOf("Feature team") + 1);
    expect(colourValue()?.textContent).toBe("None");
    await userEvent.click(
      within(sidePanel()).getByRole("button", { name: "Change Colour" }),
    );
    await userEvent.click(await screen.findByRole("option", { name: "Grape" }));
    await userEvent.click(screen.getByRole("button", { name: "Add" }));
    await vi.waitFor(() => {
      expect(sent(fetch, "POST /api/features")).toMatchObject([
        { records: [{ name: "Fictional Coloured", colour: "grape" }] },
      ]);
    });
  });

  it("shows the chosen feature team's colour, by name and square, while it has none of its own, and offers it", async () => {
    await openNew(true);
    expect(colourValue()?.textContent).toBe("None");
    expect(squareIn(colourValue())).toBeUndefined();
    await userEvent.click(
      within(sidePanel()).getByRole("button", { name: "Change Feature team" }),
    );
    await userEvent.click(
      await screen.findByRole("option", { name: "Fictional Team" }),
    );
    const words = await within(sidePanel()).findByText("Teal");
    expect(squareIn(words.closest("dd"))).toBe("teal");
    expect(words.style.color).toBe("");
    await userEvent.click(
      within(sidePanel()).getByRole("button", { name: "Change Colour" }),
    );
    expect(
      (await screen.findAllByRole("option", { name: "Teal" })).length,
    ).toBe(2);
    expect(screen.queryByRole("option", { name: "Team's colour" })).toBeNull();
  });

  it("is not offered to one who doesn't, whose feature is added with none", async () => {
    const { fetch } = await openNew(false);
    expect(within(sidePanel()).queryByText("Colour")).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Add" }));
    await vi.waitFor(() => {
      expect(sent(fetch, "POST /api/features")).toMatchObject([
        { records: [{ name: "Fictional Coloured", colour: null }] },
      ]);
    });
  });

  it("is offered in New activity, and sent on adding", async () => {
    const start = plan({
      projects: [project({ name: "Crane Control" })],
      activities: [],
      canEditFeatures: true,
    });
    const { fetch } = await openPage(
      "/activities",
      start,
      {
        ...withLists,
        ...withRelease,
        "POST /api/activities": addingAnswer(() => start),
      },
      teamEditor,
    );
    await userEvent.click(await newButton("activity"));
    await screen.findByRole("heading", { name: "New activity" });
    await userEvent.click(
      within(sidePanel()).getByRole("button", { name: "Change Colour" }),
    );
    await userEvent.click(await screen.findByRole("option", { name: "Lime" }));
    await userEvent.type(
      within(sidePanel()).getByRole("textbox", { name: /^Name/ }),
      "Fictional Lime",
    );
    await userEvent.click(
      within(sidePanel()).getByRole("button", { name: "Change Project" }),
    );
    await userEvent.keyboard("Crane{ArrowDown}{Enter}");
    await userEvent.click(screen.getByRole("button", { name: "Add" }));
    await vi.waitFor(() => {
      expect(sent(fetch, "POST /api/activities")).toMatchObject([
        { records: [{ name: "Fictional Lime", colour: "lime" }] },
      ]);
    });
  });
});
