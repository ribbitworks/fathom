// SPDX-License-Identifier: Apache-2.0

// Unit tests for making the monthly grid of feature teams from what was read: which months each
// person's teams are read on, who is listed, the months outside their employment, their managers,
// the teams' colours, and the drafts renaming people.

import { describe, expect, it } from "vitest";
import type { Draft } from "./draft-records.ts";
import {
  renamesIn,
  teamMonthsFrom,
  type TeamMonthsRead,
} from "./team-months.ts";

const today = "2025-06-15";
const team = "00000000-0000-4000-8000-0000000000a1";
const otherTeam = "00000000-0000-4000-8000-0000000000a2";
const member = "00000000-0000-4000-8000-0000000000b1";
const manager = "00000000-0000-4000-8000-0000000000b2";
const secondManager = "00000000-0000-4000-8000-0000000000b3";

const personRow = (
  id: string,
  dates: { startDate?: string | null; endDate?: string | null } = {},
) => ({
  id,
  preferredName: `Fictional ${id.slice(-2)}`,
  startDate: "2024-01-01",
  endDate: null,
  ...dates,
});

const joins = (fromDate: string, teamId = team, memberId = member) => ({
  teamId,
  memberId,
  member: true,
  fromDate,
});

const leaves = (fromDate: string, teamId = team, memberId = member) => ({
  ...joins(fromDate, teamId, memberId),
  member: false,
});

function grid(
  read: Partial<TeamMonthsRead>,
  months: string[],
  byManager = true,
  seesPeople = true,
  seesPersonal = true,
) {
  return teamMonthsFrom(
    {
      rows: [personRow(member)],
      hires: [],
      lines: new Map(),
      teams: [{ id: team, name: "Fictional Team", colour: null }],
      memberships: [],
      renames: new Map(),
      ...read,
    },
    { months, today, byManager, seesPeople, seesPersonal },
  );
}

const rowOf = (made: ReturnType<typeof grid>, id = member) =>
  made.people.find((one) => one.id === id);

describe("the months a person's teams are read on", () => {
  it("reads a past month as of its first day", () => {
    const made = grid({ memberships: [joins("2025-01-15")] }, [
      "2025-01",
      "2025-02",
    ]);
    expect(rowOf(made)?.teams).toEqual({ "2025-02": [team] });
  });

  it("reads the current month as of today", () => {
    const made = grid(
      {
        memberships: [joins("2025-06-10"), joins("2025-06-20", otherTeam)],
      },
      ["2025-05", "2025-06"],
    );
    expect(rowOf(made)?.teams).toEqual({ "2025-06": [team] });
  });

  it("shows a planned change from the month it reaches", () => {
    const made = grid({ memberships: [joins("2099-02-01")] }, [
      "2099-01",
      "2099-02",
    ]);
    expect(rowOf(made)?.teams).toEqual({ "2099-02": [team] });
  });

  it("stops showing a team from the month after someone leaves it", () => {
    const made = grid(
      { memberships: [joins("2025-01-15"), leaves("2025-02-20")] },
      ["2025-02", "2025-03"],
    );
    expect(rowOf(made)?.teams).toEqual({ "2025-02": [team] });
  });

  it("gives every team someone is on in a month, sorted", () => {
    const made = grid(
      {
        memberships: [joins("2025-01-15", otherTeam), joins("2025-01-15")],
      },
      ["2025-02"],
    );
    expect(rowOf(made)?.teams).toEqual({ "2025-02": [team, otherTeam] });
  });
});

describe("who is listed, and the months outside their employment", () => {
  it("lists the months outside someone's employment, and no teams then", () => {
    const made = grid(
      {
        rows: [
          personRow(member, { startDate: "2025-02-10", endDate: "2025-03-20" }),
        ],
        memberships: [joins("2025-02-15")],
      },
      ["2025-01", "2025-02", "2025-03", "2025-04"],
    );
    expect(rowOf(made)?.outside).toEqual(["2025-01", "2025-04"]);
    expect(rowOf(made)?.teams).toEqual({ "2025-03": [team] });
  });

  it("leaves out a month read before someone starts", () => {
    const made = grid(
      {
        rows: [personRow(member, { startDate: "2025-02-10" })],
        memberships: [joins("2025-01-15")],
      },
      ["2025-02", "2025-03"],
    );
    expect(rowOf(made)?.teams).toEqual({ "2025-03": [team] });
  });

  it("leaves out a month read after someone leaves", () => {
    const made = grid(
      {
        rows: [personRow(member, { endDate: "2025-02-15" })],
        memberships: [joins("2025-01-15")],
      },
      ["2025-02", "2025-03"],
    );
    expect(rowOf(made)?.teams).toEqual({ "2025-02": [team] });
  });

  it("has no months outside employment for someone with no start date", () => {
    const made = grid({ rows: [personRow(member, { startDate: null })] }, [
      "2025-01",
      "2025-02",
    ]);
    expect(rowOf(made)?.outside).toBeUndefined();
  });

  it("lists to a reader who doesn't see start and end dates only those current today, employed every month", () => {
    const leaving = "00000000-0000-4000-8000-0000000000b4";
    const starting = "00000000-0000-4000-8000-0000000000b5";
    const made = grid(
      {
        rows: [
          personRow(member, { startDate: "2025-02-10" }),
          personRow(leaving, { endDate: "2025-03-20" }),
          personRow(starting, { startDate: "2025-08-01" }),
        ],
        memberships: [joins("2025-02-10")],
      },
      ["2025-01", "2025-08"],
      false,
      true,
      false,
    );
    expect(made.people.map(({ id }) => id)).toEqual([member]);
    expect(rowOf(made)?.outside).toBeUndefined();
    expect(rowOf(made)?.teams).toEqual({ "2025-08": [team] });
  });

  it("lists no one employed in none of the months", () => {
    const made = grid(
      { rows: [personRow(member, { endDate: "2021-06-30" })] },
      ["2025-01", "2025-02"],
    );
    expect(rowOf(made)).toBeUndefined();
  });
});

describe("each person's managers", () => {
  const lines = new Map([
    [
      member,
      [
        { managerId: manager, fromDate: "2024-03-01" },
        { managerId: secondManager, fromDate: "2025-02-10" },
      ],
    ],
  ]);
  const rows = [
    personRow(member),
    personRow(manager),
    personRow(secondManager),
  ];

  it("names the manager today, and none for someone without one", () => {
    const made = grid({ rows, lines }, ["2025-01"]);
    expect(rowOf(made)?.manager).toEqual({
      id: secondManager,
      name: "Fictional b3",
    });
    expect(rowOf(made, manager)?.manager).toBeNull();
  });

  it("names the manager of someone who has not started, from their first line", () => {
    const made = grid(
      {
        rows: [
          personRow(member, { startDate: "2099-01-15" }),
          personRow(manager),
        ],
        lines: new Map([
          [member, [{ managerId: manager, fromDate: "2099-01-15" }]],
        ]),
      },
      ["2099-01"],
    );
    expect(rowOf(made)?.manager?.id).toBe(manager);
  });

  it("names no manager in a month before the first line of someone started by then", () => {
    const made = grid(
      {
        rows: [personRow(member), personRow(manager)],
        lines: new Map([
          [member, [{ managerId: manager, fromDate: "2025-03-01" }]],
        ]),
      },
      ["2025-02", "2025-03"],
    );
    expect(rowOf(made)?.managers).toEqual({
      "2025-02": null,
      "2025-03": { id: manager, name: "Fictional b2" },
    });
  });

  it("names whom someone reported to each month, for readers who group by manager", () => {
    const made = grid({ rows, lines }, ["2025-02", "2025-03"]);
    expect(rowOf(made)?.managers).toEqual({
      "2025-02": { id: manager, name: "Fictional b2" },
      "2025-03": { id: secondManager, name: "Fictional b3" },
    });
  });

  it("leaves out each month's managers for readers who don't group by manager", () => {
    const made = grid({ rows, lines }, ["2025-02", "2025-03"], false);
    expect(rowOf(made)?.managers).toBeUndefined();
  });
});

describe("the teams listed", () => {
  it("gives each live team's colour, and none for a colour no longer offered", () => {
    const made = grid(
      {
        teams: [
          { id: team, name: "Fictional Team", colour: "teal" },
          { id: otherTeam, name: "Fictional Other", colour: "retired" },
        ],
      },
      ["2025-02"],
    );
    expect(made.months).toEqual(["2025-02"]);
    expect(made.teams).toEqual([
      { id: team, name: "Fictional Team", colour: "teal" },
      { id: otherTeam, name: "Fictional Other", colour: null },
    ]);
  });
});

describe("planned hires' teams", () => {
  const hire = "00000000-0000-4000-8000-0000000000c1";
  const hireOf = (made: ReturnType<typeof grid>) =>
    made.hires?.find((one) => one.id === hire);

  it("counts a planned hire on its team from the month it's expected, never before", () => {
    // Given a planned hire expected in March, recorded on a team from February
    const made = grid(
      {
        hires: [{ id: hire, firstDay: "2025-03-01" }],
        memberships: [joins("2025-02-01", team, hire)],
      },
      ["2025-02", "2025-03"],
    );

    // Then it is on the team from March only, and isn't listed among people
    expect(hireOf(made)).toEqual({ id: hire, teams: { "2025-03": [team] } });
    expect(rowOf(made, hire)).toBeUndefined();
  });

  it("lists a planned hire on no team with no teams", () => {
    const made = grid({ hires: [{ id: hire, firstDay: "2025-01-01" }] }, [
      "2025-02",
    ]);

    expect(made.hires).toEqual([{ id: hire, teams: {} }]);
  });

  it("lists only planned hires on a team to a reader who doesn't see people", () => {
    // Given one planned hire on a team, and one on none
    const alone = "00000000-0000-4000-8000-0000000000c3";
    const read = {
      hires: [hire, alone].map((id) => ({ id, firstDay: "2025-01-01" })),
      memberships: [joins("2025-01-01", team, hire)],
    };

    // When a reader who doesn't see people reads the grid, and one who does
    const unseen = grid(read, ["2025-02"], false, false);
    const seen = grid(read, ["2025-02"]);

    // Then the first lists only the hire on a team
    expect(unseen.hires?.map(({ id }) => id)).toEqual([hire]);
    expect(seen.hires?.map(({ id }) => id)).toEqual([hire, alone]);
  });
});

describe("the drafts renaming people", () => {
  const rows = [personRow(member)];
  const drafted = (draft: Partial<Draft>): Draft => ({
    action: "changed",
    fields: { preferredName: "Fictional Drafted" },
    state: "waiting",
    reason: null,
    sequence: 1,
    ...draft,
  });
  const renamed = (draft: Partial<Draft>) =>
    renamesIn(new Map([[member, drafted(draft)]]), rows).get(member);

  it("gives a draft's name, with the live name, and how it stands", () => {
    expect(renamed({})).toEqual({
      name: "Fictional Drafted",
      draft: {
        action: "changed",
        changed: ["name"],
        live: { name: "Fictional b1" },
        state: "waiting",
      },
    });
  });

  it("marks a private rename as unpublished", () => {
    expect(renamed({ unpublished: true })?.draft.unpublished).toBe(true);
  });

  it("gives a rejected rename's state, without its reason", () => {
    const { draft } = renamed({
      state: "rejected",
      reason: "Fictional reason",
    }) ?? { draft: undefined };
    expect(draft?.state).toBe("rejected");
    expect(draft).not.toHaveProperty("reason");
  });

  it("gives none for a draft adding or removing someone", () => {
    expect(renamed({ action: "created" })).toBeUndefined();
    expect(renamed({ action: "deleted" })).toBeUndefined();
  });

  it("gives none for a draft keeping the name, or changing only other fields", () => {
    expect(
      renamed({ fields: { preferredName: "Fictional b1" } }),
    ).toBeUndefined();
    expect(renamed({ fields: { siteId: "site" } })).toBeUndefined();
  });

  it("gives none for someone with no draft", () => {
    expect(renamesIn(new Map(), rows).size).toBe(0);
  });

  it("names someone starting later as renamed only to a reader who sees them", () => {
    // Given someone starting next month, renamed by a draft
    const starting = [personRow(member, { startDate: "2025-07-01" })];
    const renames = renamesIn(new Map([[member, drafted({})]]), starting);
    const read = { rows: starting, renames };
    // When read by a reader who sees Personal details, and one who doesn't
    const seen = grid(read, ["2025-07"]);
    const unseen = grid(read, ["2025-07"], false, true, false);
    // Then only the first is told of the rename
    expect(rowOf(seen)?.rename?.name).toBe("Fictional Drafted");
    expect(rowOf(unseen)).toBeUndefined();
  });
});
