// SPDX-License-Identifier: Apache-2.0

// Tests for feature teams as the chart draws them: a team as it is live, and each team's cards,
// under its lead or its own card while it has none, as each choice of the Draft menu shows them.

import type { FeatureTeam, OrgChartPerson, TeamHire } from "@fathom/shared";
import { describe, expect, it } from "vitest";
import {
  featureTeamPeople,
  liveTeam,
  memberCardId,
  plannedHireOrder,
  someoneUnseen,
  takesEffect,
  teamCardId,
  teamCardPeople,
  teamHireWords,
  teamPersonNamer,
  teamPersonOf,
  teamsLedBy,
} from "./feature-teams.ts";

const person = (id: string, preferredName: string): OrgChartPerson => ({
  id,
  keyNumber: 1,
  preferredName,
  employeeId: `E-${id}`,
  position: "Fictional Engineer",
  teamName: "Fictional reporting team",
  teamColour: "teal",
  managerId: "someone",
});

// A planned hire's placeholder, named by its position and ID, as it has no name of its own.
const hire = (id: string, shownId: string): OrgChartPerson => ({
  ...person(id, `Fictional Tester, ${shownId}`),
  employeeId: null,
  position: "Fictional Tester",
  teamName: null,
  teamColour: null,
  planned: { expected: "2027-02", shownId },
});

const everyone = [
  person("lead", "Quinn Fictional"),
  person("m1", "Avery Fictional"),
  person("m2", "Blake Fictional"),
  person("m3", "Casey Fictional"),
  hire("h1", "TBD-1"),
];

const team = (fields: Partial<FeatureTeam> = {}): FeatureTeam => ({
  id: "t1",
  keyNumber: 1,
  name: "Fictional Harbour",
  leadId: "lead",
  colour: "grape",
  members: ["lead", "m1"],
  names: {},
  ...fields,
});

const draft = (fields: Partial<NonNullable<FeatureTeam["draft"]>> = {}) => ({
  action: "changed" as const,
  changed: [],
  live: {},
  state: "waiting" as const,
  madeBy: "Fictional Editor",
  madeAt: "2026-10-30T15:00:00.000Z",
  ...fields,
});

const cards = (teams: FeatureTeam[], show: "both" | "drafts" | "live") =>
  featureTeamPeople(teams, everyone, show).map(
    ({ id, preferredName, managerId }) => ({ id, preferredName, managerId }),
  );

describe("a feature team as it is live", () => {
  it("is the team itself when it has no draft", () => {
    const one = team();
    expect(liveTeam(one)).toBe(one);
  });

  it("is none when its draft adds it", () => {
    expect(liveTeam(team({ draft: draft({ action: "created" }) }))).toBe(
      undefined,
    );
  });

  it("takes back the name and lead its draft changes, keeping the members", () => {
    const live = liveTeam(
      team({
        name: "Fictional Drafted",
        leadId: null,
        draft: draft({ live: { name: "Fictional Harbour", leadId: "lead" } }),
      }),
    );
    expect([live?.name, live?.leadId, live?.members]).toEqual([
      "Fictional Harbour",
      "lead",
      ["lead", "m1"],
    ]);
  });

  it("keeps what its draft leaves alone", () => {
    const live = liveTeam(team({ draft: draft({ action: "deleted" }) }));
    expect([live?.name, live?.leadId, live?.members]).toEqual([
      "Fictional Harbour",
      "lead",
      ["lead", "m1"],
    ]);
  });
});

describe("the teams someone leads", () => {
  const ledBy = (one: FeatureTeam, show: "both" | "drafts" | "live") =>
    teamsLedBy([one], "lead", show, "2026-11-01").map(
      ({ team: { name }, part, from }) => ({ name, part, from }),
    );
  const unmarked = {
    name: "Fictional Harbour",
    part: undefined,
    from: undefined,
  };
  const added = { ...unmarked, part: "added" };
  const removed = { ...unmarked, part: "removed" };
  const renamed = { ...unmarked, part: "changed" };
  const draftedIn = (fields: Parameters<typeof draft>[0] = {}) =>
    team({
      draft: draft({
        changed: ["leadId"],
        live: { leadId: "m1" },
        leadDay: "2026-11-01",
        ...fields,
      }),
    });
  const draftedOut = (fields: Parameters<typeof draft>[0] = {}) =>
    team({
      leadId: "m1",
      draft: draft({
        changed: ["leadId"],
        live: { leadId: "lead" },
        leadDay: "2026-11-01",
        ...fields,
      }),
    });
  const rejected = { state: "rejected" as const };

  it.each([
    [
      "one they aren't a member of",
      team({ members: ["m1"] }),
      [unmarked],
      [unmarked],
      [unmarked],
    ],
    ["no team another leads", team({ leadId: "m1" }), [], [], []],
    ["one a draft makes them lead", draftedIn(), [added], [added], []],
    [
      "one a rejected draft makes them lead",
      draftedIn(rejected),
      [added],
      [],
      [],
    ],
    ["one a draft gives another lead", draftedOut(), [removed], [], [removed]],
    [
      "one a rejected draft gives another lead",
      draftedOut(rejected),
      [removed],
      [unmarked],
      [removed],
    ],
    [
      "one a draft adds",
      team({ draft: draft({ action: "created" }) }),
      [added],
      [added],
      [],
    ],
    [
      "one a draft removes",
      team({ draft: draft({ action: "deleted" }) }),
      [removed],
      [removed],
      [removed],
    ],
    [
      "one a draft renames, named as each view shows it",
      team({
        name: "Fictional Pier",
        draft: draft({
          changed: ["name"],
          live: { name: "Fictional Harbour" },
        }),
      }),
      [{ ...renamed, name: "Fictional Pier" }],
      [{ ...renamed, name: "Fictional Pier" }],
      [renamed],
    ],
    [
      "one a draft gives only another colour, unmarked",
      team({ draft: draft({ changed: ["colour"], live: {} }) }),
      [unmarked],
      [unmarked],
      [unmarked],
    ],
  ])("lists %s", (_, one, both, drafts, live) => {
    expect([
      ledBy(one, "both"),
      ledBy(one, "drafts"),
      ledBy(one, "live"),
    ]).toEqual([both, drafts, live]);
  });

  it("says when a drafted change of lead takes effect, on another day than the one shown", () => {
    expect(ledBy(draftedIn({ leadDay: "2026-12-01" }), "both")).toEqual([
      { ...added, from: "Dec 1, 2026" },
    ]);
  });
});

describe("feature teams on the chart", () => {
  it("draws each team under its lead's card, naming the team in its colour, with its members below", () => {
    const [lead, member] = featureTeamPeople([team()], everyone, "both");
    expect(lead).toMatchObject({
      id: memberCardId("t1", "lead"),
      preferredName: "Quinn Fictional",
      teamName: "Fictional Harbour",
      teamColour: "grape",
      managerId: null,
      approvedTeamName: "Fictional Harbour",
      featureTeam: "Fictional Harbour",
      featureTeamId: "t1",
      teamKeyNumber: 1,
    });
    expect(lead?.teamCard).toBeUndefined();
    expect(member).toMatchObject({
      id: memberCardId("t1", "m1"),
      teamName: null,
      teamColour: null,
      managerId: memberCardId("t1", "lead"),
      featureTeam: "Fictional Harbour",
      featureTeamId: "t1",
    });
  });

  it("draws a team with no lead under a card naming it", () => {
    const [own, member] = featureTeamPeople(
      [team({ leadId: null })],
      everyone,
      "both",
    );
    expect(own).toEqual({
      id: teamCardId("t1"),
      keyNumber: 1,
      preferredName: "Fictional Harbour",
      employeeId: null,
      position: "No feature lead",
      teamName: "Fictional Harbour",
      teamColour: "grape",
      managerId: null,
      approvedTeamName: "Fictional Harbour",
      featureTeam: "Fictional Harbour",
      featureTeamId: "t1",
      teamKeyNumber: 1,
      teamCard: true,
    });
    expect(member?.managerId).toBe(teamCardId("t1"));
  });

  it("draws a team whose lead is not on the chart under its own card, leaving out members not on it", () => {
    expect(
      cards(
        [team({ leadId: "gone", members: ["gone", "m1", "hidden"] })],
        "both",
      ),
    ).toEqual([
      {
        id: teamCardId("t1"),
        preferredName: "Fictional Harbour",
        managerId: null,
      },
      {
        id: memberCardId("t1", "m1"),
        preferredName: "Avery Fictional",
        managerId: teamCardId("t1"),
      },
    ]);
  });

  it("draws someone on two teams under each", () => {
    const ids = cards(
      [team(), team({ id: "t2", leadId: null, members: ["m1"] })],
      "both",
    ).map(({ id }) => id);
    expect(ids).toEqual([
      memberCardId("t1", "lead"),
      memberCardId("t1", "m1"),
      teamCardId("t2"),
      memberCardId("t2", "m1"),
    ]);
  });

  it("draws a planned hire on a team under it, as a placeholder", () => {
    const [, , drawn] = featureTeamPeople(
      [team({ members: ["lead", "m1", "h1"] })],
      everyone,
      "both",
    );
    expect(drawn).toMatchObject({
      id: memberCardId("t1", "h1"),
      preferredName: "Fictional Tester, TBD-1",
      managerId: memberCardId("t1", "lead"),
      planned: { expected: "2027-02", shownId: "TBD-1" },
    });
  });

  it("draws a team a planned hire leads under the hire's card, naming the team", () => {
    const [lead, member] = featureTeamPeople(
      [team({ leadId: "h1", members: ["h1", "m1"] })],
      everyone,
      "both",
    );
    expect(lead).toMatchObject({
      id: memberCardId("t1", "h1"),
      teamName: "Fictional Harbour",
      planned: { shownId: "TBD-1" },
    });
    expect(member?.managerId).toBe(memberCardId("t1", "h1"));
  });

  it("says nothing of filling on a planned hire's card while its team names no one filling it", () => {
    const [, , drawn] = featureTeamPeople(
      [team({ members: ["lead", "m1", "h1"] })],
      everyone,
      "both",
    );
    expect(drawn?.filled).toBeUndefined();
  });

  describe("with a filled hire", () => {
    const filledBy = {
      id: "joiner",
      name: "Fictional Joiner",
      starts: "2026-08-03",
    };
    const hires = { h1: { keyNumber: 4, expected: "2026-08", filledBy } };

    it("says on its card who fills it and the day they start, as its team's details do, and who that is, for opening their details", () => {
      const [, , drawn] = featureTeamPeople(
        [team({ members: ["lead", "m1", "h1"], hires })],
        everyone,
        "both",
      );
      expect(drawn).toMatchObject({
        id: memberCardId("t1", "h1"),
        ownId: "h1",
        managerId: memberCardId("t1", "lead"),
        filled: {
          name: "Fictional Joiner",
          starts: "starts Aug 3, 2026",
          personId: "joiner",
        },
      });
    });

    it("says so on its card when it leads the team", () => {
      const [lead] = featureTeamPeople(
        [team({ leadId: "h1", members: ["h1", "m1"], hires })],
        everyone,
        "both",
      );
      expect(lead).toMatchObject({
        id: memberCardId("t1", "h1"),
        ownId: "h1",
        filled: { name: "Fictional Joiner", starts: "starts Aug 3, 2026" },
      });
    });
  });

  it("leaves out a planned hire the chart doesn't draw, as on an earlier day, drawing a team it led under a card naming it", () => {
    expect(
      cards(
        [
          team({
            leadId: "past-hire",
            members: ["past-hire", "m1"],
            hiresFrom: { "past-hire": "2026-10-01" },
          }),
        ],
        "both",
      ).map(({ id }) => id),
    ).toEqual([teamCardId("t1"), memberCardId("t1", "m1")]);
  });

  describe("with drafts beside live", () => {
    const drafted = team({
      name: "Fictional Drafted",
      leadId: "m1",
      members: ["lead", "m1"],
      draft: draft({
        state: "rejected",
        unpublished: true,
        live: { name: "Fictional Harbour", leadId: "lead" },
      }),
    });

    it("draws the team under the lead its draft makes, with its members unmarked", () => {
      expect(cards([drafted], "both")).toEqual([
        {
          id: memberCardId("t1", "m1"),
          preferredName: "Avery Fictional",
          managerId: null,
        },
        {
          id: memberCardId("t1", "lead"),
          preferredName: "Quinn Fictional",
          managerId: memberCardId("t1", "m1"),
        },
      ]);
    });

    it("names the team as drafted, with its approved name kept", () => {
      const [lead] = featureTeamPeople([drafted], everyone, "both");
      expect([lead?.teamName, lead?.approvedTeamName]).toEqual([
        "Fictional Drafted",
        "Fictional Harbour",
      ]);
    });

    it("gives a team the draft adds no approved name, under its lead too", () => {
      const [lead] = featureTeamPeople(
        [team({ draft: draft({ action: "created" }) })],
        everyone,
        "both",
      );
      expect(lead?.approvedTeamName).toBeNull();
    });
  });

  describe("with a draft renaming a team", () => {
    const renamed = team({
      name: "Fictional Drafted",
      draft: draft({
        changed: ["name"],
        unpublished: true,
        live: { name: "Fictional Harbour" },
      }),
    });

    it("marks the team's card with the drafted name, and the live name beside live", () => {
      const [lead] = featureTeamPeople([renamed], everyone, "both");
      expect(lead?.renamed).toEqual({
        live: "Fictional Harbour",
        draft: {
          teamName: "Fictional Drafted",
          state: "waiting",
          unpublished: true,
        },
      });
    });

    it("marks the drafted name without the live name when the drafts are applied", () => {
      const [lead] = featureTeamPeople([renamed], everyone, "drafts");
      expect(lead?.renamed).toEqual({
        live: null,
        draft: {
          teamName: "Fictional Drafted",
          state: "waiting",
          unpublished: true,
        },
      });
    });

    it("marks a published renaming as published", () => {
      const [lead] = featureTeamPeople(
        [
          team({
            draft: draft({
              changed: ["name"],
              live: { name: "Fictional Old" },
            }),
          }),
        ],
        everyone,
        "both",
      );
      expect(lead?.renamed?.draft).toMatchObject({ unpublished: false });
    });
  });

  it("marks no renaming for a draft that changes only the lead", () => {
    const [lead] = featureTeamPeople(
      [
        team({
          draft: draft({ changed: ["leadId"], live: { leadId: "m1" } }),
        }),
      ],
      everyone,
      "both",
    );
    expect(lead?.renamed).toBeUndefined();
  });

  it("draws each team as it is live with Live only, leaving out one only drafted to be added", () => {
    expect(
      cards(
        [
          team({
            leadId: "m1",
            draft: draft({ live: { leadId: "lead" } }),
          }),
          team({ id: "t2", draft: draft({ action: "created" }) }),
        ],
        "live",
      ),
    ).toEqual([
      {
        id: memberCardId("t1", "lead"),
        preferredName: "Quinn Fictional",
        managerId: null,
      },
      {
        id: memberCardId("t1", "m1"),
        preferredName: "Avery Fictional",
        managerId: memberCardId("t1", "lead"),
      },
    ]);
  });
});

describe("the cards feature teams are drawn from", () => {
  const filledHire = hire("h2", "TBD-2");

  it("are the chart's people, with the filled hires it draws only on feature teams", () => {
    expect(
      teamCardPeople({ people: everyone, filled: [filledHire] }).map(
        ({ id }) => id,
      ),
    ).toEqual(["lead", "m1", "m2", "m3", "h1", "h2"]);
  });

  it("are the chart's people alone when it sends no filled hires", () => {
    expect(teamCardPeople({ people: everyone })).toEqual(everyone);
  });
});

describe("when a drafted change of lead takes effect", () => {
  it("gives the day a person becomes the lead", () => {
    const drafted = draft({ leadDay: "2027-05-01" });

    expect(takesEffect(drafted, "2027-01-01")).toBe("May 1, 2027");
  });

  it("gives the day a planned hire becomes the lead", () => {
    const drafted = draft({ hireLeadDay: "2027-06-01" });

    expect(takesEffect(drafted, "2027-01-01")).toBe("Jun 1, 2027");
  });

  it("gives nothing when that is the day shown", () => {
    const drafted = draft({ leadDay: "2027-05-01" });

    expect(takesEffect(drafted, "2027-05-01")).toBeUndefined();
  });
});

describe("naming someone on a team", () => {
  const named = teamPersonNamer(
    team({
      members: ["lead", "h1", "starter"],
      names: {
        lead: "Quinn Fictional",
        h1: "Fictional Tester, TBD-1",
        starter: "Drew Fictional",
      },
    }),
    everyone,
  );

  it("names someone by the team's names, as People names them, then by the chart", () => {
    expect([named("h1"), named("starter"), named("m2")]).toEqual([
      "Fictional Tester, TBD-1",
      "Drew Fictional",
      "Blake Fictional",
    ]);
  });

  it("names someone neither gives as someone the role can't see", () => {
    expect(named("gone")).toBe(someoneUnseen);
  });
});

describe("finding someone on a team", () => {
  const personOf = teamPersonOf(
    team({
      members: ["m1", "h1"],
      names: { h1: "Fictional Tester, TBD-1" },
      hires: { h1: { keyNumber: 4, shownId: "TBD-1", expected: "2027-02" } },
    }),
    everyone,
  );

  it("gives a person their name alone", () => {
    expect(personOf("m1")).toEqual({ name: "Avery Fictional" });
  });

  it("gives a planned hire what the team says of it, whether or not the chart draws it", () => {
    expect(personOf("h1")).toEqual({
      name: "Fictional Tester, TBD-1",
      hire: { keyNumber: 4, shownId: "TBD-1", expected: "2027-02" },
    });
  });
});

describe("when a planned hire on a team starts", () => {
  it.each([
    ["the month it's expected", { expected: "2027-03" }, "Expected Mar 2027"],
    [
      "that it has no target date",
      { expected: "2027-03", undated: true as const },
      "No target date",
    ],
    [
      "who fills it and the day they start",
      {
        expected: "2027-02",
        filledBy: {
          id: "joiner",
          name: "Fictional Joiner",
          starts: "2027-02-01",
        },
      },
      "Filled by Fictional Joiner, starts Feb 1, 2027",
    ],
    [
      "who fills it alone, without the day they start",
      {
        expected: "2027-02",
        filledBy: { id: "joiner", name: "Fictional Joiner" },
      },
      "Filled by Fictional Joiner",
    ],
  ])("says %s", (_, hire, words) => {
    expect(teamHireWords({ keyNumber: 1, ...hire })).toBe(words);
  });

  it("orders planned hires filled first, then by the month expected, with no target date last, then by name", () => {
    const listed = (name: string, hire: Omit<TeamHire, "keyNumber">) => ({
      name,
      hire: { keyNumber: 1, ...hire },
    });
    const hires = [
      listed("Fictional Undated", { expected: "2027-01", undated: true }),
      listed("Fictional Later", { expected: "2027-09" }),
      listed("Fictional Beta", { expected: "2027-03" }),
      listed("Fictional Alpha", { expected: "2027-03" }),
      listed("Fictional Filled", {
        expected: "2027-12",
        filledBy: { id: "joiner", name: "Fictional Joiner" },
      }),
    ];
    expect(hires.sort(plannedHireOrder).map(({ name }) => name)).toEqual([
      "Fictional Filled",
      "Fictional Alpha",
      "Fictional Beta",
      "Fictional Later",
      "Fictional Undated",
    ]);
  });
});
