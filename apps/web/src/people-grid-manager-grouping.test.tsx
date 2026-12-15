// SPDX-License-Identifier: Apache-2.0

// Tests for grouping and breaking down the People table by manager, feature team and added columns.

import type { Field, List } from "@fathom/shared";
import { act, render, screen, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { countRows } from "./metrics.ts";
import { type Column, columnsFor } from "./people-grid.tsx";
import { emptyView } from "./table-view.ts";
import {
  grid,
  lead,
  people,
  person,
  site,
  sites,
} from "./test-people-grid.tsx";
import { positions } from "./test-support.tsx";

describe("managers and teams", () => {
  it("breaks people down by manager, counting each manager's direct reports", () => {
    const manager = columnsFor([], [], [], true, people).find(
      ({ key }) => key === "managerId",
    ) as Column;
    expect(manager.breaksDown).not.toBe(false);
    const counts = countRows(people, [manager]);
    expect(counts.of(["p1"])).toBe(2);
    expect(counts.of(["p3"])).toBe(1);
  });

  it("groups people under each manager, named with their team's name where it has one, then No manager, leaving out those who have left", () => {
    render(grid({ view: { ...emptyView, grouping: "managerId" } }));
    expect(
      screen.getAllByRole("rowheader").map(({ textContent }) => textContent),
    ).toEqual([
      "Fictional p1, Harbour Crew1 person",
      "Fictional p31 person",
      "Fictional p91 person",
      "No manager1 person",
    ]);
  });

  const madeName = "Fictional Engineer, TBD-3";
  const withMadeManager = [
    person("h1", {
      kind: "planned-hire",
      preferredName: "",
      employeeId: "TBD-3",
      expected: "2027-03",
    }),
    person("p2", {
      manager: { id: "h1", preferredName: madeName },
      team: madeName,
    }),
    person("p3", { manager: null }),
    person("p4", { manager: lead("p3") }),
  ];
  const madeLook = (element: HTMLElement) => {
    expect(element.getAttribute("style")).toEqual(
      expect.stringMatching(/dimmed.*italic/),
    );
  };

  it("heads a planned hire's people with its made name in grey italics, as made names are everywhere", () => {
    render(
      grid({
        people: withMadeManager,
        view: { ...emptyView, grouping: "managerId" },
      }),
    );
    const [made, named] = screen
      .getAllByRole("rowheader")
      .filter(({ textContent }) => !textContent.startsWith("No manager"));
    madeLook(within(made as HTMLElement).getByText(madeName));
    expect(
      within(named as HTMLElement)
        .getByText("Fictional p3")
        .getAttribute("style") ?? "",
    ).not.toContain("italic");
  });

  it("names a planned hire's made name in grey italics in Reports to and its picker", async () => {
    render(grid({ people: withMadeManager }));
    const cell = document.getElementById("cell-p2-managerId") as HTMLElement;
    madeLook(within(cell).getByText(madeName));
    madeLook(
      within(document.getElementById("cell-p2-team") as HTMLElement).getByText(
        madeName,
      ),
    );
    act(() => {
      cell.focus();
    });
    await userEvent.keyboard("{Enter}");
    madeLook(
      within(
        await screen.findByRole("option", { name: new RegExp(`^${madeName}`) }),
      ).getByText(madeName),
    );
  });

  it("names a planned hire's made name in grey italics in a Live row under a drafted move", () => {
    render(
      grid({
        people: withMadeManager.map((each) =>
          each.id === "p2"
            ? {
                ...each,
                manager: lead("p3"),
                draft: {
                  state: "waiting",
                  madeBy: null,
                  madeAt: null,
                  action: "changed",
                  changed: ["managerId"],
                  live: { managerId: "h1", values: {}, links: {} },
                },
              }
            : each,
        ),
      }),
    );
    const liveRow = document.getElementById("cell-p2-managerId")?.closest("tr")
      ?.nextElementSibling as HTMLElement;
    madeLook(within(liveRow).getAllByText(madeName)[0] as HTMLElement);
  });

  it("names a planned hire's team by its own name, not as made, once it has one", () => {
    render(
      grid({
        people: withMadeManager.map((each) =>
          each.id === "h1"
            ? { ...each, teamName: "Fictional Crew" }
            : each.id === "p2"
              ? { ...each, team: "Fictional Crew" }
              : each,
        ),
      }),
    );
    expect(
      within(document.getElementById("cell-p2-team") as HTMLElement)
        .getByText("Fictional Crew")
        .getAttribute("style") ?? "",
    ).not.toContain("italic");
  });

  it("groups each manager's people by site under their heading, leaving out sites none of them is at", () => {
    render(
      grid({
        people: people.map((each) =>
          each.id === "p2" ? { ...each, values: { f1: ["c1"] } } : each,
        ),
        fields: [site],
        lists: [positions, sites],
        view: { ...emptyView, grouping: "managerId", thenBy: "f1" },
      }),
    );
    expect(
      screen.getAllByRole("rowheader").map(({ textContent }) => textContent),
    ).toEqual([
      "Fictional p1, Harbour Crew1 person",
      "Harbour1 person",
      "Fictional p31 person",
      "No site1 person",
      "Fictional p91 person",
      "No site1 person",
      "No manager1 person",
      "No site1 person",
    ]);
  });

  it("offers Group by Reports to, Position, State and added choice columns, but not Reporting team", async () => {
    const levels: Field = { ...site, id: "f2", name: "Levels", multiple: true };
    const states: List = {
      ...sites,
      id: "states",
      name: "Hiring states",
      builtIn: "hiring-states",
    };
    render(grid({ fields: [site, levels], lists: [positions, sites, states] }));
    await userEvent.click(screen.getByRole("button", { name: "Group by" }));
    expect(
      (await screen.findAllByRole("menuitem")).map(
        ({ textContent }) => textContent,
      ),
    ).toEqual([
      "None, chosen",
      "Reports to",
      "Position",
      "State",
      "Site",
      "Levels",
    ]);
  });

  it("offers Group by Feature teams after Reports to, once people's feature teams are sent", async () => {
    render(
      grid({
        people: [person("p1", { featureTeams: [] })],
        lists: [positions],
      }),
    );
    await userEvent.click(screen.getByRole("button", { name: "Group by" }));
    expect(
      (await screen.findAllByRole("menuitem")).map(
        ({ textContent }) => textContent,
      ),
    ).toEqual(["None, chosen", "Reports to", "Feature teams", "Position"]);
  });

  it("groups people under each feature team they are on, by name, then those on none, counting each once", () => {
    const mobile = { id: "t2", name: "Mobile apps", colour: null };
    const payments = { id: "t1", name: "Payments core", colour: null };
    render(
      grid({
        people: [
          person("p1", { featureTeams: [mobile, payments] }),
          person("p2", { featureTeams: [] }),
        ],
        lists: [positions],
        view: { ...emptyView, grouping: "featureTeams" },
      }),
    );
    expect(
      screen.getAllByRole("rowheader").map(({ textContent }) => textContent),
    ).toEqual([
      "Mobile apps1 person",
      "Payments core1 person",
      "No feature team1 person",
    ]);
    expect(screen.getAllByText("+1")).toHaveLength(2);
    expect(screen.getByRole("status").textContent).toBe("2 people");
  });

  it("groups a planned hire under the feature team it is on, not under none, counting it as one", () => {
    const mobile = { id: "t2", name: "Mobile apps", colour: null };
    render(
      grid({
        people: [
          person("p1", { featureTeams: [] }),
          person("h1", {
            kind: "planned-hire",
            preferredName: "Fictional tester",
            employeeId: "REQ-1",
            expected: "2027-03",
            featureTeams: [mobile],
          }),
        ],
        lists: [positions],
        view: { ...emptyView, grouping: "featureTeams" },
      }),
    );
    expect(
      screen.getAllByRole("rowheader").map(({ textContent }) => textContent),
    ).toEqual(["Mobile apps1 planned hire", "No feature team1 person"]);
    const [hire] = screen.getAllByRole("row", { name: /Fictional tester/ });
    expect(hire?.previousElementSibling?.textContent).toBe(
      "Mobile apps1 planned hire",
    );
  });

  it("counts each kind under a heading holding people and planned hires", () => {
    const mobile = { id: "t2", name: "Mobile apps", colour: null };
    const hire = (id: string) =>
      person(id, {
        kind: "planned-hire",
        employeeId: `REQ-${id}`,
        expected: "2027-03",
        featureTeams: [mobile],
      });
    render(
      grid({
        people: [
          person("p1", { featureTeams: [mobile] }),
          person("p2", { featureTeams: [mobile] }),
          hire("h1"),
        ],
        lists: [positions],
        view: { ...emptyView, grouping: "featureTeams" },
      }),
    );
    expect(
      screen.getAllByRole("rowheader").map(({ textContent }) => textContent),
    ).toEqual(["Mobile apps2 people, 1 planned hire"]);
    expect(
      screen
        .getByText("2 people, 1 planned hire")
        .closest(".mantine-VisuallyHidden-root"),
    ).toBeNull();
  });

  it("groups people by an added column's choice, in its list's order, then those with none", () => {
    render(
      grid({
        people: [
          person("p1", { values: { f1: ["c1"] } }),
          person("p2", { values: {} }),
        ],
        fields: [site],
        lists: [positions, sites],
        view: { ...emptyView, grouping: "f1" },
      }),
    );
    expect(
      screen.getAllByRole("rowheader").map(({ textContent }) => textContent),
    ).toEqual(["Harbour1 person", "No site1 person"]);
  });

  it("offers no grouping by a column only drafted to be added while live alone shows", async () => {
    const office: Field = {
      ...site,
      id: "f2",
      name: "Office",
      draft: {
        action: "created",
        changed: [],
        live: {},
        state: "waiting",
        madeBy: null,
        madeAt: null,
      },
    };
    render(
      grid({
        fields: [site, office],
        lists: [positions, sites],
        view: { ...emptyView, show: "live" },
      }),
    );
    await userEvent.click(screen.getByRole("button", { name: "Group by" }));
    expect(
      (await screen.findAllByRole("menuitem")).map(
        ({ textContent }) => textContent,
      ),
    ).toEqual(["None, chosen", "Reports to", "Position", "Site"]);
  });
});
