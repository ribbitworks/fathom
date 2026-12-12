// SPDX-License-Identifier: Apache-2.0

// Tests for feature teams month by month as a table of records: the months shown around today, what
// the table answers for whole records, its filter across every month, which months can be changed,
// what a cell's change asks for and shows at once, and a person's months as drafts change them.

import type { TeamMonths } from "@fathom/shared";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  featureTeamGrouping,
  gridMonthsAround,
  monthChange,
  readOnlyMonthActions,
  peopleManagers,
  type PersonMonths,
  personDraft,
  teamMonthRecords,
  teamMonthsTable,
  useTeamMonthActions,
  withMonthChange,
} from "./team-months.tsx";
import { serverAnswers, waitingTeamDraft } from "./test-support.tsx";

const edits = { today: "2027-03-10", changesDates: false };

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
  const table = teamMonthsTable(
    { months: [], teams: [], people: [], drafts: [] },
    "both",
    edits,
    [],
  );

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
    const withMonths = teamMonthsTable(
      {
        months: ["2027-02", "2027-03", "2027-04"],
        teams: [],
        people: [],
        drafts: [],
      },
      "both",
      edits,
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
    const withMonths = teamMonthsTable(
      {
        months: ["2027-02", "2027-03", "2027-04"],
        teams: [
          { id: "t-search", name: "Search", colour: null },
          { id: "t-mobile", name: "Mobile", colour: null },
        ],
        people: [],
        drafts: [],
      },
      "both",
      edits,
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

describe("a month in an exported file", () => {
  it("names the month's teams, and says when someone wasn't employed", () => {
    // Given someone on Search and Mobile in February, on no team in March, and gone by April
    const table = teamMonthsTable(
      {
        months: ["2027-02", "2027-03", "2027-04"],
        teams: [
          { id: "t-search", name: "Search", colour: null },
          { id: "t-mobile", name: "Mobile", colour: null },
        ],
        people: [],
        drafts: [],
      },
      "both",
      edits,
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

describe("a person's months as drafts change them", () => {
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
        teams: { "2027-03": [search.id], "2027-04": [search.id] },
        drafted: {
          teams: { "2027-04": [mobile.id] },
          by: [search.id, mobile.id],
        },
      },
    ],
    drafts: [
      {
        teamId: search.id,
        action: "changed",
        state: "rejected",
        madeBy: "Earlier Editor",
        madeAs: "Engineering Manager",
        madeAt: "2027-03-01T09:00:00Z",
      },
      {
        teamId: mobile.id,
        action: "changed",
        state: "waiting",
        madeBy: "Later Editor",
        madeAs: "Engineering Director",
        madeAt: "2027-03-02T09:00:00Z",
      },
    ],
  };

  it("marks the teams a draft adds and takes away, leaving other months as approved", () => {
    const [record] = teamMonthRecords(data, undefined, "both");

    expect(record?.teamsIn.get("2027-04")).toEqual([
      { ...mobile, drafted: "added", draftedBy: { state: "rejected" } },
      { ...search, drafted: "removed", draftedBy: { state: "rejected" } },
    ]);
    expect(record?.teamsIn.get("2027-03")).toEqual([search]);
    expect(record?.values).toEqual({
      "2027-03": [search.id],
      "2027-04": [mobile.id],
    });
    expect(record?.draft).toMatchObject({
      action: "changed",
      changed: ["2027-04"],
      live: { values: data.people[0]?.teams },
      state: "rejected",
    });
  });

  it("leaves out a rejected team draft with drafts applied, keeping the waiting one", () => {
    // Given Search's rejected draft taking Casey off, and Mobile apps' waiting one adding Casey
    // When the months are worked out with drafts applied
    const [record] = teamMonthRecords(data, undefined, "drafts");

    // Then April keeps Search, as approved, beside Mobile apps as the waiting draft adds it
    expect([
      record?.teamsIn.get("2027-04"),
      [...(record?.values["2027-04"] ?? [])].sort(),
      record?.draft?.state,
    ]).toEqual([
      [
        { ...mobile, drafted: "added", draftedBy: { state: "waiting" } },
        search,
      ],
      [mobile.id, search.id].sort(),
      "waiting",
    ]);
  });

  it("shows someone as approved with drafts applied where only a rejected team draft changes them", () => {
    const [record] = teamMonthRecords(
      {
        ...data,
        drafts: data.drafts.map((draft) => ({ ...draft, state: "rejected" })),
      },
      undefined,
      "drafts",
    );

    expect([record?.draft, record?.values]).toEqual([
      undefined,
      data.people[0]?.teams,
    ]);
  });

  it("takes back a rejected draft putting someone on a team in a month they had none", () => {
    const [record] = teamMonthRecords(
      {
        ...data,
        drafts: [{ ...waitingTeamDraft(mobile.id), state: "rejected" }],
        people: [
          {
            id: "p-dana",
            preferredName: "Dana Fictional",
            manager: null,
            managers: {},
            teams: { "2027-04": [search.id] },
            drafted: { teams: { "2027-03": [mobile.id] }, by: [mobile.id] },
          },
        ],
      },
      undefined,
      "drafts",
    );

    expect([record?.draft, record?.values]).toEqual([
      undefined,
      { "2027-04": [search.id] },
    ]);
  });

  it("credits the row's draft to whoever last changed a team draft changing it", () => {
    const [record] = teamMonthRecords(data, undefined, "both");

    expect(record?.draft).toMatchObject({
      madeBy: "Later Editor",
      madeAs: "Engineering Director",
    });
  });

  it("leaves a team a draft keeps unmarked, and marks one added to a month with none", () => {
    const [record] = teamMonthRecords(
      {
        ...data,
        people: [
          {
            id: "p-dana",
            preferredName: "Dana Fictional",
            manager: null,
            managers: {},
            teams: { "2027-04": [search.id] },
            drafted: {
              teams: {
                "2027-03": [mobile.id],
                "2027-04": [mobile.id, search.id],
              },
              by: [mobile.id],
            },
          },
        ],
      },
      undefined,
      "both",
    );

    const added = {
      ...mobile,
      drafted: "added",
      draftedBy: { state: "waiting" },
    };
    expect(record?.teamsIn.get("2027-03")).toEqual([added]);
    expect(record?.teamsIn.get("2027-04")).toEqual([added, search]);
  });

  it("keeps the person as approved for the Live row", () => {
    const [record] = teamMonthRecords(data, undefined, "both");
    const table = teamMonthsTable(data, "both", edits, peopleManagers(data));

    const [live] = table.liveRecords(record === undefined ? [] : [record]);

    expect(live?.draft).toBeUndefined();
    // Search, which the rejected draft takes away, is marked live with that draft.
    expect(live?.teamsIn.get("2027-04")).toEqual([
      {
        ...search,
        drafted: "removed",
        draftedBy: { state: "rejected" },
        live: true,
      },
    ]);
  });

  // Moved from Search to Mobile apps in the only month shown, by waiting drafts.
  const moved: TeamMonths = {
    ...data,
    drafts: data.drafts.map((draft) => ({ ...draft, state: "waiting" })),
    months: ["2027-04"],
    people: [
      {
        id: "p-casey",
        preferredName: "Casey Fictional",
        manager: null,
        managers: {},
        teams: { "2027-04": [search.id] },
        drafted: {
          teams: { "2027-04": [mobile.id] },
          by: [mobile.id, search.id],
        },
      },
    ],
  };

  describe("grouped by feature team, as the Draft menu shows the teams", () => {
    const groupsOf = (
      show: "both" | "drafts" | "live",
      months: TeamMonths = moved,
    ) =>
      teamMonthRecords(months, featureTeamGrouping, show).map(
        ({ id, group, live }) => [id, group?.id, live?.id],
      );

    it("lists someone under the teams a draft adds and takes away beside live, with the live copy under each", () => {
      expect(groupsOf("both")).toEqual([
        [`${mobile.id} p-casey`, mobile.id, `${mobile.id} p-casey`],
        [`${search.id} p-casey`, search.id, `${search.id} p-casey`],
      ]);
    });

    it("lists someone only under the teams the drafts leave them on once applied", () => {
      expect(groupsOf("drafts")).toEqual([
        [`${mobile.id} p-casey`, mobile.id, `${mobile.id} p-casey`],
      ]);
    });

    it("keeps someone under a team a rejected draft takes them off once drafts are applied", () => {
      // Given Search's draft taking Casey off rejected, and Mobile apps' adding Casey waiting
      const rejectedOff = { ...moved, drafts: data.drafts };

      // Then Casey is under Mobile apps as drafted, and still under Search as approved
      expect(groupsOf("drafts", rejectedOff)).toEqual([
        [`${mobile.id} p-casey`, mobile.id, `${mobile.id} p-casey`],
        [`${search.id} p-casey`, search.id, `${search.id} p-casey`],
      ]);
    });

    it("lists someone only under their approved teams with live only", () => {
      expect(groupsOf("live")).toEqual([
        [`${search.id} p-casey`, search.id, `${search.id} p-casey`],
      ]);
    });
  });

  it("leaves out a team a draft removes once drafts are applied, striking it through beside live", () => {
    const cell = (show: "both" | "drafts") => {
      const [record] = teamMonthRecords(moved, undefined, show);
      return teamMonthsTable(moved, show, edits, peopleManagers(moved))
        .columnsFor([], [], [], [])
        .find(({ key }) => key === "2027-04")
        ?.content?.(record as never);
    };

    expect(cell("drafts")).toMatchObject({
      props: { teams: [{ ...mobile, drafted: "added" }] },
    });
    expect(cell("both")).toMatchObject({
      props: {
        teams: [
          { ...mobile, drafted: "added" },
          { ...search, drafted: "removed" },
        ],
      },
    });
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
    hires: [
      { id: "h-joining", teams: { "2027-04": [field.id] } },
      {
        id: "h-drafted",
        teams: {},
        drafted: { teams: { "2027-04": [field.id] }, by: [field.id] },
      },
    ],
    drafts: [waitingTeamDraft(field.id)],
  };
  const hires = [
    hireRow("h-joining", "Fictional joiner"),
    hireRow("h-drafted", "Fictional drafted"),
    hireRow("h-none", "Fictional on no team"),
  ];

  it("gives each hire, after the people, the teams the data gives it, or none", () => {
    const records = teamMonthRecords(data, undefined, "both", hires);

    expect(records.map(({ id }) => id)).toEqual([
      "p-casey",
      "h-joining",
      "h-drafted",
      "h-none",
    ]);
    expect(records[1]?.teamsIn.get("2027-04")).toEqual([field]);
    expect(records[1]).toMatchObject({
      plannedHire: true,
      outside: new Set(["2027-03"]),
    });
    expect(records[3]?.teamsIn.size).toBe(0);
  });

  it("marks the teams a draft adds to a hire's months", () => {
    const [, , drafted] = teamMonthRecords(data, undefined, "both", hires);

    expect(drafted?.teamsIn.get("2027-04")).toEqual([
      { ...field, drafted: "added", draftedBy: { state: "waiting" } },
    ]);
    expect(drafted?.draft?.changed).toEqual(["2027-04"]);
  });

  it("lists a hire under its team when grouped by feature team, and one on none under none", () => {
    const groups = teamMonthRecords(
      data,
      featureTeamGrouping,
      "live",
      hires,
    ).map(({ id, group }) => [id, group?.id]);

    expect(groups).toEqual([
      ["p-casey", undefined],
      [`${field.id} h-joining`, field.id],
      ["h-drafted", undefined],
      ["h-none", undefined],
    ]);
  });

  it("gives hires no teams when the data names none", () => {
    const { months, teams, people, drafts } = data;
    const [, joining] = teamMonthRecords(
      { months, teams, people, drafts },
      undefined,
      "both",
      hires,
    );

    expect(joining?.teamsIn.size).toBe(0);
  });
});

describe("the months that can be changed", () => {
  const data: TeamMonths = {
    months: ["2027-02", "2027-03", "2027-04"],
    teams: [],
    drafts: [],
    people: [],
  };
  const readOnly = (changesDates: boolean) =>
    teamMonthsTable(
      data,
      "both",
      { ...edits, changesDates },
      peopleManagers(data),
    )
      .columnsFor([], [], [], [])
      .map(({ key, readOnly: fixed }) => [key, fixed]);

  it("are the current month and later, never the person", () => {
    expect(readOnly(false)).toEqual([
      ["name", true],
      ["2027-02", true],
      ["2027-03", false],
      ["2027-04", false],
    ]);
  });

  it("include earlier months for those who may change Personal details", () => {
    expect(readOnly(true)).toEqual([
      ["name", true],
      ["2027-02", false],
      ["2027-03", false],
      ["2027-04", false],
    ]);
  });
});

describe("a cell's change", () => {
  const record = {
    id: "t-search p-casey",
    personId: "p-casey",
    values: { "2027-04": ["t-search", "t-web"] },
  } as unknown as PersonMonths;

  it("adds and removes teams from the first of a later month", () => {
    expect(
      monthChange(
        record,
        { values: { "2027-04": ["t-mobile", "t-web"] } },
        "2027-03-10",
      ),
    ).toEqual({
      month: "2027-04",
      request: {
        add: ["t-mobile"],
        remove: ["t-search"],
        from: "2027-04-01",
      },
    });
  });

  it("changes the current month from today, giving no day", () => {
    expect(
      monthChange(
        record,
        { values: { "2027-03": ["t-mobile"] } },
        "2027-03-10",
      ),
    ).toEqual({
      month: "2027-03",
      request: { add: ["t-mobile"], remove: [] },
    });
  });

  it("asks for nothing when the teams are as they were, or no month is given", () => {
    expect(
      monthChange(
        record,
        { values: { "2027-04": ["t-web", "t-search"] } },
        "2027-03-10",
      ),
    ).toBeUndefined();
    expect(monthChange(record, {}, "2027-03-10")).toBeUndefined();
  });
});

describe("changing a month's teams", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("saves nothing when the teams are as they were", () => {
    const fetch = serverAnswers({});
    const client = new QueryClient();
    const { result } = renderHook(
      () =>
        useTeamMonthActions(
          { from: "2027-03", to: "2027-04" },
          "2027-03-10",
          false,
        ),
      {
        wrapper: ({ children }: { children: ReactNode }) => (
          <QueryClientProvider client={client}>{children}</QueryClientProvider>
        ),
      },
    );
    const record = {
      personId: "p-casey",
      values: { "2027-04": ["t-search"] },
    } as unknown as PersonMonths;

    result.current.update(record, { values: { "2027-04": ["t-search"] } });

    expect(fetch).not.toHaveBeenCalled();
  });
});

describe("the months shown at once while a change saves", () => {
  const data: TeamMonths = {
    months: ["2027-03", "2027-04", "2027-05"],
    teams: [],
    people: [
      {
        id: "p-casey",
        preferredName: "Casey Fictional",
        manager: null,
        managers: {},
        teams: { "2027-03": ["t-search"], "2027-04": ["t-search"] },
        drafted: { teams: { "2027-05": [] }, by: ["t-search"] },
      },
      {
        id: "p-avery",
        preferredName: "Avery Fictional",
        manager: null,
        managers: {},
        teams: { "2027-04": ["t-web"] },
      },
    ],
    drafts: [waitingTeamDraft("t-search")],
  };

  it("changes that month and every later one as the person's own draft, leaving others as they were", () => {
    const shown = withMonthChange(data, "p-casey", "2027-04", {
      add: ["t-mobile"],
      remove: ["t-search"],
    });

    expect(shown.people[0]?.drafted).toEqual({
      teams: { "2027-04": ["t-mobile"], "2027-05": ["t-mobile"] },
      by: ["t-search", "t-mobile"],
    });
    expect(shown.people[1]).toBe(data.people[1]);
    expect(shown.drafts).toEqual([
      { ...waitingTeamDraft("t-search"), unpublished: true },
      { ...waitingTeamDraft("t-mobile"), unpublished: true },
    ]);
  });

  it("makes a rejected team draft the change edits the editor's own waiting change", () => {
    const shown = withMonthChange(
      {
        ...data,
        drafts: [{ ...waitingTeamDraft("t-search"), state: "rejected" }],
      },
      "p-casey",
      "2027-04",
      { add: [], remove: ["t-search"] },
    );

    expect(shown.drafts).toEqual([
      { ...waitingTeamDraft("t-search"), unpublished: true },
    ]);
  });

  it("keeps a team draft a rejection gave back to the editor rejected, until it is submitted", () => {
    const givenBack = {
      ...waitingTeamDraft("t-search"),
      state: "rejected" as const,
      unpublished: true,
    };

    const shown = withMonthChange(
      { ...data, drafts: [givenBack] },
      "p-casey",
      "2027-04",
      { add: [], remove: ["t-search"] },
    );

    expect(shown.drafts).toEqual([givenBack]);
  });

  it("starts a draft for someone with none", () => {
    const shown = withMonthChange(
      {
        months: data.months,
        teams: data.teams,
        people: data.people,
        drafts: [],
      },
      "p-avery",
      "2027-05",
      { add: [], remove: ["t-web"] },
    );

    expect(shown.people[1]?.drafted).toEqual({
      teams: { "2027-05": [] },
      by: ["t-web"],
    });
  });

  it("changes a planned hire's months as its own draft, leaving people as they were", () => {
    const shown = withMonthChange(
      { ...data, hires: [{ id: "h-tester", teams: { "2027-05": ["t-web"] } }] },
      "h-tester",
      "2027-05",
      { add: ["t-mobile"], remove: [] },
    );

    expect(shown.hires?.[0]?.drafted).toEqual({
      teams: { "2027-05": ["t-mobile", "t-web"] },
      by: ["t-mobile"],
    });
    expect(shown.people).toEqual(data.people);
  });

  it("gives a planned hire on no team yet the months its change makes", () => {
    const shown = withMonthChange(data, "h-tester", "2027-05", {
      add: ["t-mobile"],
      remove: [],
    });

    expect(shown.hires).toEqual([
      {
        id: "h-tester",
        teams: {},
        drafted: { teams: { "2027-05": ["t-mobile"] }, by: ["t-mobile"] },
      },
    ]);
  });
});
