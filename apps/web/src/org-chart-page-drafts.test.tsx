// SPDX-License-Identifier: Apache-2.0

// Tests for the Org chart page's Draft menu: the chart with Live only, with drafts applied, and
// with drafts beside live.

import { screen, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { fictionalUser, renderApp, serverAnswers } from "./test-support.tsx";
import {
  setUpEachTest,
  person,
  people,
  chartJson,
  chartAnswer,
  showLevels,
  openChart,
  card,
  liveCopyOf,
} from "./test-org-chart-page.tsx";

setUpEachTest();

const renamed =
  (id: string, state: "waiting" | "rejected", unpublished: boolean) =>
  (one: (typeof people)[number]): (typeof people)[number] =>
    one.id === id
      ? {
          ...one,
          teamName: "Fictional crew",
          draft: { teamName: "Fictional quay", state, unpublished },
        }
      : one;

// A card's tint, read from the classes a table's rows are tinted by.
const tintOf = (name: string) => {
  const tinted = card(name).querySelector('[class*="draftRow"]');
  if (tinted === null) return undefined;
  return tinted.className.includes("rejectedRow") ? "rejected" : "waiting";
};

describe("the org chart", () => {
  // The chart for one who may change people and their teams, at the address given.
  function openEditableAt(path: string, answer: () => Response) {
    serverAnswers({
      "GET /api/session": () =>
        Response.json({
          ...fictionalUser,
          permissions: ["people:view", "feature-teams:view", "people:edit"],
        }),
      "GET /api/unpublished": () => Response.json({ changes: [] }),
      "GET /api/org-chart": answer,
    });
    return renderApp(path);
  }

  it("draws a renamed team's Live line after its square, as its name is", async () => {
    await openChart(() =>
      chartJson({
        people: people.map((one) =>
          one.id === "p2"
            ? {
                ...one,
                teamName: "Fictional crew",
                teamColour: "teal",
                draft: {
                  teamName: "Fictional quay",
                  state: "waiting",
                  unpublished: false,
                },
              }
            : one,
        ),
      }),
    );
    await screen.findByRole("link", { name: "Sasha Fictional" });
    const squareBefore = (name: string) =>
      within(card("Sasha Fictional"))
        .getByText(name)
        .parentElement?.querySelector("[data-colour]")
        ?.getAttribute("data-colour");
    expect([
      squareBefore("Fictional quay"),
      squareBefore("Fictional crew"),
    ]).toEqual(["teal", "teal"]);
  });

  it("tints a card yellow for a waiting draft and red for a rejected one, but not for a private change", async () => {
    await openChart(() =>
      chartJson({
        people: people
          .map(renamed("p1", "waiting", false))
          .map(renamed("p2", "rejected", false))
          .map(renamed("p3", "waiting", true)),
      }),
    );
    await screen.findByRole("link", { name: "Sasha Fictional" });
    expect(
      ["Robin Fictional", "Sasha Fictional", "Tatum Fictional"].map(tintOf),
    ).toEqual(["waiting", "rejected", undefined]);
  });

  it("offers no renaming, colouring or Teams panel with Live only", async () => {
    openEditableAt("/org-chart?show=live", chartAnswer);
    await screen.findByRole("link", { name: "Sasha Fictional" });
    expect(
      screen.getByRole("button", { name: "Draft: Live only" }),
    ).toBeDefined();
    expect(screen.queryByRole("button", { name: "Teams" })).toBeNull();
    expect(
      screen.queryByRole("button", { name: "Rename Fictional team" }),
    ).toBeNull();
    expect(
      screen.queryByRole("button", { name: /^Colour of Fictional team/ }),
    ).toBeNull();
  });

  it("draws no team name where drafts take it off, with Drafts applied", async () => {
    openEditableAt("/org-chart?show=drafts", () =>
      chartJson({
        people,
        drafted: people.map((one) =>
          one.id === "p2" ? { ...one, teamName: null } : one,
        ),
      }),
    );
    await screen.findByRole("link", { name: "Sasha Fictional" });
    const team = card("Sasha Fictional");
    expect(
      within(team).queryByRole("button", { name: "Rename Fictional team" }),
    ).toBeNull();
    expect(
      within(team).queryByRole("button", {
        name: "Add a name to Sasha Fictional's team",
      }),
    ).toBeNull();
    expect(within(team).queryByText("No name")).toBeNull();
  });

  it("marks someone only a draft adds as drafted, with Drafts applied", async () => {
    // Given a chart whose drafts add someone no approved chart has
    openEditableAt("/org-chart?show=drafts", () =>
      chartJson({
        people,
        drafted: [
          ...people,
          person("p9", "Quinn Fictional", "p1", {
            draft: { state: "waiting", unpublished: false },
          }),
        ],
      }),
    );

    // Then their card says a draft adds them, and a card the drafts leave alone says nothing
    await screen.findByRole("link", { name: "Quinn Fictional" });
    expect(card("Quinn Fictional").textContent).toContain("Draft");
    expect(card("Sasha Fictional").textContent).not.toContain("Draft");
  });

  it("starts with the reports hidden of a manager who first appears when the Draft menu changes", async () => {
    openEditableAt("/org-chart?show=drafts", () =>
      chartJson({
        people,
        drafted: [
          person("p1", "Robin Fictional", null),
          person("p2", "Sasha Fictional", "p1"),
        ],
      }),
    );
    await screen.findByRole("link", { name: "Sasha Fictional" });
    await userEvent.click(
      screen.getByRole("button", { name: "Draft: Drafts applied" }),
    );
    await userEvent.click(
      await screen.findByRole("menuitem", { name: "Drafts & Live" }),
    );
    expect(
      await within(card("Sasha Fictional")).findByRole("button", {
        name: /^Show 1 report/,
      }),
    ).toBeDefined();
  });

  it("shows the reports of a manager who first appears when the Draft menu changes, after All levels", async () => {
    openEditableAt("/org-chart?show=drafts", () =>
      chartJson({
        people,
        drafted: [
          person("p1", "Robin Fictional", null),
          person("p2", "Sasha Fictional", "p1"),
        ],
      }),
    );
    await screen.findByRole("link", { name: "Sasha Fictional" });
    await showLevels("All levels");
    await userEvent.click(
      screen.getByRole("button", { name: "Draft: Drafts applied" }),
    );
    await userEvent.click(
      await screen.findByRole("menuitem", { name: "Drafts & Live" }),
    );
    expect(
      await within(card("Sasha Fictional")).findByRole("button", {
        name: /^Hide 1 report/,
      }),
    ).toBeDefined();
  });

  it("draws drafts beside live, as drafts make the chart, or not at all, from the Draft menu, kept in the address", async () => {
    const history = await openChart(() =>
      chartJson({
        people: people.map((one) =>
          one.id === "p4"
            ? {
                ...one,
                draft: {
                  managerId: "p2",
                  state: "waiting",
                  unpublished: false,
                },
              }
            : one.id === "p2"
              ? {
                  ...one,
                  draft: {
                    teamName: "Fictional crew",
                    state: "rejected",
                    unpublished: false,
                  },
                }
              : one.id === "p1"
                ? {
                    ...one,
                    draft: {
                      position: "Fictional Chief",
                      state: "waiting",
                      unpublished: false,
                    },
                  }
                : one,
        ),
        drafted: [
          person("p1", "Robin Fictional", null),
          person("p5", "Vic Fictional", "p1"),
        ],
      }),
    );
    await screen.findByRole("link", { name: "Uma Fictional" });
    expect(
      within(card("Uma Fictional")).getByText(", Draft: moved"),
    ).toBeDefined();
    expect(within(card("Uma Fictional")).getByText("Moved")).toBeDefined();
    const copy = liveCopyOf("Uma Fictional");
    expect(within(copy).getByText(", live")).toBeDefined();
    const team = card("Sasha Fictional");
    expect(within(team).getByText("Fictional crew")).toBeDefined();
    expect(within(team).getByText(", Rejected")).toBeDefined();
    expect(within(team).getByText("Fictional team")).toBeDefined();
    const top = card("Robin Fictional");
    expect(within(top).getByText("Fictional Chief")).toBeDefined();
    expect(within(top).getByText(", Draft")).toBeDefined();
    expect(within(top).getByText("Fictional Director")).toBeDefined();
    expect(within(top).getByText(", live")).toBeDefined();
    await userEvent.type(
      screen.getByRole("combobox", { name: "Search people and teams" }),
      "Robin",
    );
    expect(
      await screen.findByRole("option", {
        name: /Robin Fictional\s*Fictional Director/,
      }),
    ).toBeDefined();
    await userEvent.keyboard("{Escape}");

    await userEvent.click(
      screen.getByRole("button", { name: "Draft: Drafts & Live" }),
    );
    await userEvent.click(
      await screen.findByRole("menuitem", { name: "Drafts applied" }),
    );
    expect(
      await screen.findByRole("link", { name: "Vic Fictional" }),
    ).toBeDefined();
    expect(screen.queryByText("Uma Fictional")).toBeNull();
    expect(history.location.search).toContain("show=drafts");

    await userEvent.click(
      await screen.findByRole("menuitem", { name: "Live only" }),
    );
    await screen.findByRole("link", { name: "Uma Fictional" });
    expect(within(card("Uma Fictional")).queryByText(/, Draft/)).toBeNull();
    expect(
      within(card("Uma Fictional")).getByText(
        ", Live. A move is waiting for approval.",
      ),
    ).toBeDefined();
    expect(screen.queryByText("Fictional crew")).toBeNull();
    expect(screen.queryByText("Fictional Chief")).toBeNull();
    expect(screen.queryByText(", live")).toBeNull();
  });
});
