// SPDX-License-Identifier: Apache-2.0

// Tests of Show departed in the Org chart's Views menu, which asks the server for those who have
// left, and is offered on the reporting chart alone while it would add anyone.

import { screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import {
  setUpEachTest,
  chartJson,
  openChart,
  openFeatureTeams,
  people,
  person,
  peopleAnswers,
  showLevels,
  viewer,
} from "./test-org-chart-page.tsx";
import { viewsMenu } from "./test-menus.tsx";
import { renderApp, serverAnswers } from "./test-support.tsx";

setUpEachTest();

const vic = person("p5", "Vic Fictional", "p2", { left: true });

const named = (name: string) => screen.queryByRole("link", { name });

// The server leaves Vic, who has left, out unless asked for them.
async function openWithVic(path: string) {
  serverAnswers({
    "GET /api/session": viewer,
    "GET /api/org-chart": () => chartJson({ people, departed: 1 }),
    "GET /api/org-chart?departed=shown": () =>
      chartJson({ people: [...people, vic], departed: 1 }),
    ...peopleAnswers,
  });
  const history = renderApp(path);
  await screen.findByRole("heading", { name: "Org chart" });
  await showLevels("All levels");
  return history;
}

describe("Show departed on the org chart", () => {
  it("asks the server for those who have left once it's chosen, and keeps it in the address", async () => {
    const history = await openWithVic("/org-chart");
    await screen.findByRole("link", { name: "Uma Fictional" });
    expect(named("Vic Fictional")).toBeNull();

    await userEvent.click(
      within(await viewsMenu()).getByRole("menuitem", {
        name: /^Show departed \(1\)/u,
      }),
    );

    expect(
      await screen.findByRole("link", { name: "Vic Fictional" }),
    ).toBeDefined();
    expect(history.location.search).toContain("departed=shown");
  });

  it("offers it last, under Hidden, though no column is hidden", async () => {
    await openWithVic("/org-chart");
    const menu = await viewsMenu();

    expect(within(menu).getByText("Hidden")).toBeDefined();
    expect(within(menu).getAllByRole("menuitem").at(-1)?.textContent).toMatch(
      /^Show departed \(1\)/u,
    );
  });

  it("shows them from a link that has it on", async () => {
    await openWithVic("/org-chart?departed=shown");
    expect(
      await screen.findByRole("link", { name: "Vic Fictional" }),
    ).toBeDefined();
  });

  it("isn't offered while nobody more has left", async () => {
    await openChart(() => chartJson({ people, departed: 0 }));
    await screen.findByRole("link", { name: "Uma Fictional" });
    expect(
      within(await viewsMenu()).queryByRole("menuitem", {
        name: /^Show departed/u,
      }),
    ).toBeNull();
  });

  it("isn't offered on the feature team chart", async () => {
    await openFeatureTeams({
      answers: {
        "GET /api/org-chart": () => chartJson({ people, departed: 1 }),
      },
    });
    await waitFor(() => {
      expect(screen.getByRole("button", { name: /^Views/u })).toBeDefined();
    });
    expect(
      within(await viewsMenu()).queryByRole("menuitem", {
        name: /^Show departed/u,
      }),
    ).toBeNull();
  });
});
