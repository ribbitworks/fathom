// SPDX-License-Identifier: Apache-2.0

// Tests for feature teams month by month as a table of records: the months shown around today, what
// the table answers for whole records, its filter across every month, and the rows for people and
// planned hires.

import type { TeamMonths } from "@fathom/shared";
import { MantineProvider } from "@mantine/core";
import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import {
  groupedByFeatureTeam,
  gridMonthsAround,
  readOnlyMonthActions,
  type PersonMonths,
  personDraft,
  teamMonthRecords,
} from "./team-months.tsx";
import { teamsTable } from "./test-month-grid.tsx";

const today = "2027-03-10";

describe("gridMonthsAround", () => {
  it("is the whole quarters from twelve months back to eleven ahead", () => {
    expect(gridMonthsAround("2027-03-10")).toEqual({
      from: "2026-01",
      to: "2028-03",
    });
  });

  it("starts and ends where those months already start and end quarters", () => {
    expect(gridMonthsAround("2027-01-10")).toEqual({
      from: "2026-01",
      to: "2027-12",
    });
  });
});

describe("the table", () => {
  const table = teamsTable({ months: [], teams: [], people: [] }, today, []);

  it("is never asked to add or remove records, and has no drafts of its own", () => {
    expect(table.drafts([]).people).toEqual([]);
    expect(table.liveRecords([])).toEqual([]);
    expect(() => {
      (readOnlyMonthActions.add as () => void)();
    }).not.toThrow();
  });

  it("names a row by its person", () => {
    expect(table.nameOf({ name: "Avery Fictional" } as never)).toBe(
      "Avery Fictional",
    );
  });

  it("names a row with no name by nothing, having no stand-in", () => {
    expect(table.nameOf({ name: "" } as never)).toBe("");
  });

  it("marks the current month's column as current, and no other", () => {
    const withMonths = teamsTable(
      {
        months: ["2027-02", "2027-03", "2027-04"],
        teams: [],
        people: [],
      },
      today,
      [],
    );

    expect(
      withMonths
        .columnsFor([], [], [], [])
        .filter(({ current }) => current === true)
        .map(({ key }) => key),
    ).toEqual(["2027-03"]);
  });

  it("filters across the whole grid by the teams in any month, from a Feature teams button", () => {
    // Given a person on Search in February and Mobile in April
    const withMonths = teamsTable(
      {
        months: ["2027-02", "2027-03", "2027-04"],
        teams: [
          { id: "t-search", name: "Search", colour: null },
          { id: "t-mobile", name: "Mobile", colour: null },
        ],
        people: [],
      },
      today,
      [],
    );
    const [filter] = withMonths.barFilters ?? [];
    const person = {
      values: { "2027-02": ["t-search"], "2027-04": ["t-mobile", "t-search"] },
    } as unknown as PersonMonths;

    // Then the filter offers every team, and the person has each team once
    expect([
      filter?.button,
      filter?.column.label,
      filter?.column.emptyLabel,
      filter?.column.choices.map(({ label }) => label),
      filter?.column.value(person),
    ]).toEqual([
      "Feature teams",
      "Feature team",
      "No feature team",
      ["Mobile", "Search"],
      ["t-search", "t-mobile"],
    ]);
  });
});

describe("the grid's choices and groupings", () => {
  const data = {
    months: ["2027-03"],
    teams: [{ id: "t-search", name: "Search", colour: "teal" as const }],
    people: [],
  };

  it("colours each choice as its team, and a choice no longer offered with none", () => {
    const [filter] = teamsTable(data, today, []).barFilters ?? [];
    const colourOf = filter?.column.choiceColour;
    const [search] = filter?.column.choices ?? [];

    expect([colourOf?.(String(search?.id)), colourOf?.("t-gone")]).toEqual([
      "teal",
      null,
    ]);
  });

  it("makes each feature team's heading facts once, for all its rows", () => {
    const made: string[] = [];
    const byTeam = groupedByFeatureTeam(data, (team) => {
      made.push(team.id);
      return team.name;
    });
    const [search] = data.teams;
    const facts = [1, 2].map(() => byTeam.of({ group: search })[0].facts);

    expect([facts, made]).toEqual([["Search", "Search"], ["t-search"]]);
  });

  it("puts a row with no manager under No manager, after the managers", () => {
    const byManager = teamsTable(data, today, [
      { id: "p-blair", name: "Blair Fictional" },
    ]).groupings?.find(({ key }) => key === "manager");
    const under = (manager: PersonMonths["manager"]) =>
      byManager?.of({ manager } as PersonMonths).map(({ label }) => label);

    expect([
      under({ id: "p-blair", name: "Blair Fictional" }),
      under(null),
    ]).toEqual([["Blair Fictional"], ["No manager"]]);
  });
});

describe("a month in an exported file", () => {
  it("names the month's teams, and says when someone wasn't employed", () => {
    // Given someone on Search and Mobile in February, on no team in March, and gone by April
    const table = teamsTable(
      {
        months: ["2027-02", "2027-03", "2027-04"],
        teams: [
          { id: "t-search", name: "Search", colour: null },
          { id: "t-mobile", name: "Mobile", colour: null },
        ],
        people: [],
      },
      today,
      [],
    );
    const person: PersonMonths = {
      id: "p-casey",
      personId: "p-casey",
      name: "Casey Fictional",
      manager: null,
      values: { "2027-02": ["t-search", "t-mobile"] },
      links: {},
      outside: new Set(["2027-04"]),
      teamsIn: new Map(),
    };

    // Then each month's words are its teams, nothing, or that they weren't employed
    expect(
      table
        .columnsFor([], [], [], [])
        .slice(1)
        .map((column) => column.inFile?.(person)),
    ).toEqual(["Search; Mobile", "", "Not employed"]);
  });
});

describe("a month outside someone's employment", () => {
  it("says so in its tip and to a screen reader, and no other month says anything", () => {
    // Given someone employed in March and gone by April
    const table = teamsTable(
      { months: ["2027-03", "2027-04"], teams: [], people: [] },
      today,
      [],
    );
    const person: PersonMonths = {
      id: "p-casey",
      personId: "p-casey",
      name: "Casey Fictional",
      manager: null,
      values: {},
      links: {},
      outside: new Set(["2027-04"]),
      teamsIn: new Map(),
    };

    // Then only April says anything
    expect(
      table
        .columnsFor([], [], [], [])
        .slice(1)
        .map((column) => [
          column.tip?.(person),
          render(
            <MantineProvider>{column.mark?.(person)}</MantineProvider>,
          ).container.querySelector("span")?.textContent,
        ]),
    ).toEqual([
      [undefined, undefined],
      ["Not employed this month", "Not employed"],
    ]);
  });
});

describe("the draft of a person's row", () => {
  const waiting = { state: "waiting" as const };

  it("waits while every team draft does", () => {
    expect(personDraft([waiting, waiting])).toEqual({ state: "waiting" });
  });

  it("is rejected while any team draft is", () => {
    expect(personDraft([waiting, { state: "rejected" }])).toEqual({
      state: "rejected",
    });
  });

  it("is the reader's own while any team draft holds their unpublished changes", () => {
    expect(personDraft([waiting, { ...waiting, unpublished: true }])).toEqual({
      state: "waiting",
      unpublished: true,
    });
  });
});

describe("a person's months", () => {
  const search = { id: "t-search", name: "Search", colour: null };
  const mobile = { id: "t-mobile", name: "Mobile apps", colour: null };
  const data: TeamMonths = {
    months: ["2027-03", "2027-04"],
    teams: [search, mobile],
    people: [
      {
        id: "p-casey",
        preferredName: "Casey Fictional",
        manager: null,
        managers: {},
        teams: { "2027-03": [search.id], "2027-04": [search.id, mobile.id] },
      },
      {
        id: "p-avery",
        preferredName: "Avery Fictional",
        manager: null,
        managers: {},
        teams: {},
      },
    ],
  };

  it("gives each person by name the teams they are on each month, by name", () => {
    const records = teamMonthRecords(data);

    expect(
      records.map(({ id, teamsIn }) => [id, teamsIn.get("2027-04")]),
    ).toEqual([
      ["p-avery", undefined],
      ["p-casey", [mobile, search]],
    ]);
  });
});

describe("a planned hire's months", () => {
  const field = {
    id: "t-field",
    name: "Field tools",
    colour: "grape" as const,
  };
  const hireRow = (id: string, name: string) => ({
    id,
    personId: id,
    name,
    manager: null,
    values: {},
    links: {},
    outside: new Set(["2027-03"]),
    plannedHire: true as const,
  });
  const data: TeamMonths = {
    months: ["2027-03", "2027-04"],
    teams: [field],
    people: [
      {
        id: "p-casey",
        preferredName: "Casey Fictional",
        manager: null,
        teams: {},
      },
    ],
    hires: [{ id: "h-joining", teams: { "2027-04": [field.id] } }],
  };
  const hires = [
    hireRow("h-joining", "Fictional joiner"),
    hireRow("h-none", "Fictional on no team"),
  ];

  it("gives each hire, after the people, the teams the data gives it, or none", () => {
    const records = teamMonthRecords(data, hires);

    expect(records.map(({ id }) => id)).toEqual([
      "p-casey",
      "h-joining",
      "h-none",
    ]);
    expect(records[1]?.teamsIn.get("2027-04")).toEqual([field]);
    expect(records[1]).toMatchObject({
      plannedHire: true,
      outside: new Set(["2027-03"]),
    });
    expect(records[2]?.teamsIn.size).toBe(0);
  });

  it("gives hires no teams when the data names none", () => {
    const { months, teams, people } = data;
    const [, joining] = teamMonthRecords({ months, teams, people }, hires);

    expect(joining?.teamsIn.size).toBe(0);
  });
});
