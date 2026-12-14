// SPDX-License-Identifier: Apache-2.0

// Unit tests for what a reader sees of a feature team, by role and data class: whom of its people,
// which of its fields and days, and which drafts.

import {
  type ClassAccess,
  defaultClasses,
  type FeatureTeam,
  monthOf,
} from "@fathom/shared";
import { describe, expect, it } from "vitest";
import {
  draftedOn,
  draftHoldsNotStarted,
  draftShownTo,
  featureTeamTier,
  hireDayOn,
  hireLeadDaySeen,
  hireOnTeamSeen,
  type LeadRecord,
  leadRunOf,
  membersSeen,
  namesFillerAbovePersonal,
  namesSeen,
  peopleAsTodayOn,
  peopleDraftChanges,
  peopleNamed,
  seenBy,
  seesTeamField,
  showsFillsAbovePersonal,
  teamSight,
  teamViewsOf,
  withoutLeavers,
} from "./feature-team-sight.ts";
import { plannedHire, someone } from "./test-feature-team-people.ts";
import {
  chartOnly,
  draftOf,
  everyone,
  hire,
  lead,
  leaver,
  member,
  personalOnly,
  personalOnlyWithConfidentialDays,
  starter,
  teamMember,
  teamMemberSeeingDays,
  today,
  unknown,
  workforceAdministrator,
} from "./test-feature-team-sight.ts";

describe("a team field's class", () => {
  it.each([
    ["the days leads change", "leadFrom", "personal"],
    ["the name", "name", "general"],
    ["the lead", "leadId", "general"],
  ])("puts %s in its class", (_, field, tier) => {
    expect(featureTeamTier(defaultClasses)(field)).toBe(tier);
  });

  it.each([["the days a planned hire becomes lead", "hireLeadFrom"]])(
    "puts %s in General, whatever class people's days are in",
    (_, field) => {
      const classes = {
        ...defaultClasses,
        featureTeamDates: "confidential" as const,
      };

      expect(featureTeamTier(classes)(field)).toBe("general");
    },
  );

  it("puts the days in the class Feature team dates is moved to", () => {
    const classes = { ...defaultClasses, featureTeamDates: "general" as const };

    expect(featureTeamTier(classes)("leadFrom")).toBe("general");
  });

  it.each([
    ["the name to a role without Personal data", teamMember, "name", true],
    ["no days to a role without Personal data", teamMember, "leadFrom", false],
    ["the days to a role with Personal data", chartOnly, "leadFrom", true],
    [
      "the days to a role without Personal data once they are General",
      teamMemberSeeingDays,
      "leadFrom",
      true,
    ],
    [
      "no days to a role without Confidential data once they are Confidential",
      personalOnlyWithConfidentialDays,
      "leadFrom",
      false,
    ],
  ])("is seen with %s", (_, access, field, seen) => {
    expect(seesTeamField(access)(field)).toBe(seen);
  });
});

describe("a draft dated from another day", () => {
  const undated = draftOf({ name: "Fictional Renamed" });

  it.each([
    ["a role without Personal data", teamMember, false],
    ["a role with Personal data", workforceAdministrator, true],
    [
      "a role without Personal data, once the days are General",
      teamMemberSeeingDays,
      true,
    ],
    [
      "no role without Confidential data, once the days are Confidential",
      personalOnlyWithConfidentialDays,
      false,
    ],
  ])("is shown to %s as the class of its days allows", (_, access, shown) => {
    expect(
      draftShownTo(access, draftOf({ leadFrom: { [member]: "2026-08-01" } })),
    ).toBe(shown);
  });

  it("is shown to every reader when it dates only planned hires", () => {
    expect(
      draftShownTo(
        teamMember,
        draftOf({ hireLeadFrom: { [hire]: "2026-08-01" } }),
      ),
    ).toBe(true);
  });

  it("is judged, for a change taking back a dated draft, by the draft it takes back", () => {
    const dated = draftOf({ leadFrom: { [member]: "2026-08-01" } });
    const takingBack = draftOf({}, { unpublished: true, shared: dated });

    expect(draftShownTo(teamMember, takingBack)).toBe(false);
    expect(draftShownTo(teamMemberSeeingDays, takingBack)).toBe(true);
  });

  it("is told apart from an undated draft, which every reader is shown", () => {
    expect(draftShownTo(teamMember, undated)).toBe(true);
  });
});

describe("people on a later day", () => {
  it("are shown as they are today to a role that doesn't see future reorganizations", () => {
    expect(peopleAsTodayOn(personalOnly, "2099-01-01", today)).toBe(true);
  });

  it("are shown as they are then to a role that sees future reorganizations", () => {
    expect(peopleAsTodayOn(workforceAdministrator, "2099-01-01", today)).toBe(
      false,
    );
  });

  it.each([
    ["today", today],
    ["an earlier day", "2025-01-01"],
  ])("are shown as they are on %s to any role", (_, day) => {
    expect(peopleAsTodayOn(personalOnly, day, today)).toBe(false);
  });
});

describe("a team without those who have left", () => {
  it("keeps a planned hire as the lead, since a planned hire never leaves", () => {
    const team = { name: "Fictional Team", leadId: hire };

    expect(withoutLeavers(team, everyone)).toEqual(team);
  });

  it("leaves out a lead who has left, and their day", () => {
    const team = {
      name: "Fictional Team",
      leadId: leaver,
      leadFrom: { [leaver]: "2026-09-01" },
    };

    expect(withoutLeavers(team, everyone)).toEqual({
      name: "Fictional Team",
      leadId: null,
    });
  });

  it("keeps a lead who has not left, and one not read, as they are", () => {
    for (const leadId of [lead, starter, unknown]) {
      const team = {
        name: "Fictional Team",
        leadId,
        leadFrom: { [leadId]: "2026-09-01" },
      };

      expect(withoutLeavers(team, everyone)).toEqual(team);
    }
  });

  it("keeps a planned hire's lead day", () => {
    const team = {
      name: "Fictional Team",
      leadId: hire,
      hireLeadFrom: { [hire]: "2026-08-01" },
    };

    expect(withoutLeavers(team, everyone)).toEqual(team);
  });
});

describe("the people a draft changes", () => {
  const live = { leadId: lead };

  it("are the old and the new lead when it changes the lead", () => {
    expect(peopleDraftChanges(live, { leadId: member })).toEqual([
      lead,
      member,
    ]);
  });

  it("are none when it keeps the lead", () => {
    expect(peopleDraftChanges(live, { ...live, name: "Renamed" })).toEqual([]);
  });

  it("name only the lead there is, when it takes the lead away or gives the team its first", () => {
    expect(peopleDraftChanges(live, { leadId: null })).toEqual([lead]);
    expect(peopleDraftChanges(undefined, { leadId: member })).toEqual([member]);
  });

  it("hold someone who has not started when it makes them lead", () => {
    expect(draftHoldsNotStarted(live, { leadId: starter }, everyone)).toBe(
      true,
    );
  });

  it.each([
    ["a planned hire", hire],
    ["someone who has started", member],
  ])("hold no one who has not started when it makes %s lead", (_, leadId) => {
    expect(draftHoldsNotStarted(live, { leadId }, everyone)).toBe(false);
  });
});

describe("the people a team names", () => {
  it("are those given lead days, and its lead", () => {
    const team = {
      leadId: lead,
      leadFrom: { [leaver]: "2026-08-01" },
      hireLeadFrom: { [hire]: "2026-08-01" },
    };

    expect(peopleNamed(team)).toEqual([leaver, hire, lead]);
  });

  it("are none for no team, or a team with no lead", () => {
    expect(peopleNamed(undefined)).toEqual([]);
    expect(peopleNamed({ leadId: null })).toEqual([]);
  });
});

describe("whether a reader sees someone on a team", () => {
  it.each([
    ["someone who has started", member, false, true],
    ["someone who has not started, with Personal data", starter, true, true],
    [
      "someone who has not started, without Personal data",
      starter,
      false,
      false,
    ],
    ["someone who has left, with Personal data", leaver, true, false],
    ["a planned hire, without Personal data", hire, false, true],
    ["someone not read", unknown, true, false],
    ["no one", null, true, false],
  ])("decides for %s", (_, personId, seesPersonal, seen) => {
    expect(seenBy(everyone, seesPersonal)(personId)).toBe(seen);
  });
});

describe("those on a team whom a reader sees", () => {
  const sight = (seesPersonal: boolean) => ({
    everyone,
    seesPeople: seesPersonal,
    shown: seenBy(everyone, seesPersonal),
  });
  const standing = (filledBy: string) => [{ hireId: hire, filledBy }];

  it.each([
    [
      "the hire in place of someone not started, to a reader not shown them",
      [member, starter],
      standing(starter),
      false,
      [hire, member],
    ],
    [
      "someone not started, to a reader shown them",
      [starter],
      standing(starter),
      true,
      [starter],
    ],
    [
      "no hire in place of someone who has started",
      [member],
      standing(member),
      false,
      [member],
    ],
    [
      "no hire in place of someone who has left",
      [],
      standing(leaver),
      false,
      [],
    ],
    [
      "the hire once, on the team itself and standing in",
      [hire, starter],
      standing(starter),
      false,
      [hire],
    ],
    [
      "only those shown, with no hire standing in",
      [member, starter],
      [],
      false,
      [member],
    ],
  ])("is %s", (_, onTeam, standingIn, seesPersonal, seen) => {
    expect(membersSeen(onTeam, standingIn, sight(seesPersonal))).toEqual(seen);
  });

  it("is no hire standing in to a reader who sees people, though not shown its person", () => {
    expect(
      membersSeen([starter], [{ hireId: hire, filledBy: starter }], {
        everyone,
        seesPeople: true,
        shown: seenBy(everyone, false),
      }),
    ).toEqual([]);
  });
});

describe("the day a planned hire joined a team", () => {
  const standingIn = [{ hireId: hire, from: "2026-07-01" }];

  it.each([
    [
      "its own, when on the team itself",
      new Map([[hire, "2026-05-01"]]),
      standingIn,
      "2026-05-01",
    ],
    [
      "the day it stood in from, standing in for its person",
      new Map<string, string>(),
      standingIn,
      "2026-07-01",
    ],
    [
      "none, when on the team neither way",
      new Map<string, string>(),
      [],
      undefined,
    ],
    [
      "the day it stood in from, for a team with no days",
      undefined,
      standingIn,
      "2026-07-01",
    ],
  ])("is %s", (_, days, standing, day) => {
    expect(hireDayOn(hire, days, standing)).toBe(day);
  });
});

describe("a team on a day with its draft laid over it", () => {
  const onDay = { name: "Fictional Team", leadId: lead };
  const teamToday = { name: "Fictional Team", leadId: lead };

  it("is the team today when there is no draft", () => {
    expect(draftedOn(onDay, teamToday, undefined)).toEqual(teamToday);
  });

  it("is the team as drafted when the draft adds it", () => {
    const fields = { name: "Fictional New Team", leadId: member };

    expect(
      draftedOn(undefined, undefined, draftOf(fields, { action: "created" })),
    ).toEqual(fields);
  });

  it("is no team when the draft removes it", () => {
    expect(
      draftedOn(onDay, teamToday, draftOf({}, { action: "deleted" })),
    ).toBeUndefined();
  });

  it("is no team when the draft changes a team that is not live", () => {
    expect(
      draftedOn(undefined, undefined, draftOf({ name: "Fictional Lost Team" })),
    ).toBeUndefined();
  });

  it("gives that day's team the lead the draft chooses", () => {
    expect(
      draftedOn(onDay, teamToday, draftOf({ leadId: member })),
    ).toMatchObject({ leadId: member });
  });

  it("keeps that day's lead when the draft doesn't change the lead", () => {
    const later = { ...onDay, leadId: member };

    expect(
      draftedOn(later, teamToday, draftOf({ name: "Fictional Renamed" })),
    ).toMatchObject({ name: "Fictional Renamed", leadId: member });
  });
});

describe("what a reader sees of the people on a team", () => {
  const team = { leadId: starter, members: [member, starter, leaver] };

  it("is everyone who has not left, to a role with Personal data", () => {
    const { shown, seesPeople } = teamSight(workforceAdministrator, everyone, {
      day: today,
      today,
    });

    expect(seesPeople).toBe(true);
    expect(team.members.filter(shown)).toEqual([member, starter]);
  });

  it("is those who have started, to a role without Personal data", () => {
    const { shown, seesPeople } = teamSight(teamMember, everyone, {
      day: today,
      today,
    });

    expect(seesPeople).toBe(false);
    expect(team.members.filter(shown)).toEqual([member]);
  });

  it("is those who have started by today, on a later day, to a role that sees people as they are today", () => {
    const { shown } = teamSight(personalOnly, everyone, {
      day: "2099-06-01",
      today,
    });

    expect(team.members.filter(shown)).toEqual([member]);
  });

  it("names those it sees, on the team or before it was drafted", () => {
    // Given those a team names, of each kind, and someone read whom it doesn't name
    const sight = teamSight(
      teamMember,
      new Map([
        ...everyone,
        ["person-other", someone({ preferredName: "Fictional Other" })],
      ]),
      { day: today, today },
    );

    // When the names are read
    const names = namesSeen(sight, [...team.members, lead]);

    // Then only those seen are named
    expect(names).toEqual({
      [lead]: "Fictional Lead",
      [member]: "Fictional Member",
    });
  });
});

describe("what a reader sees of the days a draft gives", () => {
  it.each([
    ["a role with Personal data", workforceAdministrator, true],
    ["a role without Personal data", teamMember, false],
    [
      "a role without Personal data, once the days are General",
      teamMemberSeeingDays,
      true,
    ],
    [
      "no role without Confidential data, once the days are Confidential",
      personalOnlyWithConfidentialDays,
      false,
    ],
  ])("is shown to %s", (_, access, seesDays) => {
    expect(teamSight(access, everyone, { day: today, today }).seesDays).toBe(
      seesDays,
    );
  });
});

describe("the day a planned hire leading a team started to", () => {
  const led = (leadId: string | null, fromDate: string, person = false) => ({
    leadId,
    personId: person ? leadId : null,
    fromDate,
  });
  // The run of the last record, the one in force.
  const runOf = (records: LeadRecord[]) =>
    leadRunOf(records, records.at(-1) as LeadRecord);

  it.each<[string, LeadRecord[], boolean]>([
    ["no record before it", [], false],
    [
      "no lead",
      [led(lead, "2026-03-01", true), led(null, "2026-03-15")],
      false,
    ],
    ["another planned hire", [led("hire-other", "2026-03-01")], false],
    ["a person", [led(lead, "2026-03-01", true)], true],
  ])(
    "takes over from %s on the first day of its run",
    (_, before, afterPerson) => {
      expect(
        runOf([...before, led(hire, "2026-04-01"), led(hire, "2026-04-20")]),
      ).toEqual({ from: "2026-04-01", afterPerson });
    },
  );

  it.each([
    ["a reader of Feature team dates, from a person", true, true, "2026-04-01"],
    ["any reader, from no person", false, false, "2026-04-01"],
    ["no other reader, from a person", false, true, undefined],
  ])("is shown to %s", (_, seesDays, afterPerson, shown) => {
    expect(hireLeadDaySeen({ from: "2026-04-01", afterPerson }, seesDays)).toBe(
      shown,
    );
  });

  it("is none for a team with no run", () => {
    expect(hireLeadDaySeen(undefined, true)).toBeUndefined();
  });
});

describe("a planned hire as a team's details name it", () => {
  const open = plannedHire({
    name: "Fictional Data Engineer",
    shownId: "REQ-FICTIONAL-9",
    position: "Fictional Engineer",
    firstDay: "2027-03-01",
    targetDate: "2027-03-15",
  });
  const naming = { keyNumber: 9, positionTier: "general" as const, day: today };
  const undatedStarter = "person-no-start";
  const fillers = new Map([
    ...everyone,
    [
      undatedStarter,
      someone({ preferredName: "Fictional Undated", startDate: null }),
    ],
  ]);
  const seenBy = (access: ClassAccess, day = today) =>
    teamSight(access, fillers, { day, today });

  it("names one with a name of its own by it, with its key and the month it's expected", () => {
    expect(hireOnTeamSeen(open, naming, seenBy(teamMember))).toEqual({
      name: "Fictional Data Engineer",
      hire: { keyNumber: 9, expected: "2027-03" },
    });
  });

  it("names one with no name of its own by its position and ID, giving the ID", () => {
    expect(
      hireOnTeamSeen({ ...open, name: null }, naming, seenBy(teamMember)),
    ).toEqual({
      name: "Fictional Engineer, REQ-FICTIONAL-9",
      hire: { keyNumber: 9, shownId: "REQ-FICTIONAL-9", expected: "2027-03" },
    });
  });

  it("names one by its ID alone to a reader who doesn't see its position's class", () => {
    expect(
      hireOnTeamSeen(
        { ...open, name: null },
        { ...naming, positionTier: "confidential" },
        seenBy(teamMember),
      ).name,
    ).toBe("REQ-FICTIONAL-9");
  });

  it("says when its month comes from no target date", () => {
    expect(
      hireOnTeamSeen({ ...open, targetDate: null }, naming, seenBy(teamMember))
        .hire,
    ).toEqual({ keyNumber: 9, expected: monthOf(today), undated: true });
  });

  it("names who fills it, by name and identifier, and the day they start, to a reader who sees Personal details", () => {
    expect(
      hireOnTeamSeen(
        { ...open, filledBy: starter },
        naming,
        seenBy(workforceAdministrator),
      ).hire.filledBy,
    ).toEqual({ id: starter, name: "Fictional Starter", starts: "2099-01-01" });
  });

  it("names who fills it alone when they have no start date", () => {
    expect(
      hireOnTeamSeen(
        { ...open, filledBy: undatedStarter },
        naming,
        seenBy(workforceAdministrator),
      ).hire.filledBy,
    ).toEqual({ id: undatedStarter, name: "Fictional Undated" });
  });

  it.each([
    [
      "a reader without Personal details, though they started",
      member,
      teamMember,
      today,
    ],
    ["any reader once they have left", leaver, workforceAdministrator, today],
    [
      "a reader shown people as they are today on a later day, before they start",
      starter,
      personalOnly,
      "2100-01-01",
    ],
  ])("shows it not yet filled to %s", (_, filler, access, day) => {
    const filled = {
      ...open,
      filledBy: filler,
      firstDay: "2099-01-01",
      fillerStart: "2099-01-01",
    };
    expect(hireOnTeamSeen(filled, naming, seenBy(access, day)).hire).toEqual({
      keyNumber: 9,
      expected: "2027-03",
    });
  });

  it("gives the month its person starts to a reader told who fills it", () => {
    const filled = {
      ...open,
      filledBy: starter,
      firstDay: "2099-01-01",
      fillerStart: "2099-01-01",
      targetDate: null,
    };
    expect(
      hireOnTeamSeen(filled, naming, seenBy(workforceAdministrator)).hire,
    ).toMatchObject({ expected: "2099-01" });
    expect(
      hireOnTeamSeen(filled, naming, seenBy(workforceAdministrator)).hire,
    ).not.toHaveProperty("undated");
  });
});

describe("whether naming who fills a hire is recorded as a view of Personal details", () => {
  const withFiller = [
    {
      hires: {
        hire: {
          keyNumber: 1,
          expected: "2027-03",
          filledBy: { id: "starter", name: "Fictional Starter" },
        },
      },
    },
  ] as unknown as FeatureTeam[];
  const withoutFiller = [
    { hires: { hire: { keyNumber: 1, expected: "2027-03" } } },
    {},
  ] as unknown as FeatureTeam[];

  it.each([
    [
      "is recorded while start dates are above General",
      workforceAdministrator,
      withFiller,
      true,
    ],
    [
      "isn't while start dates are General",
      {
        ...workforceAdministrator,
        dataClasses: { ...defaultClasses, startDate: "general" as const },
      },
      withFiller,
      false,
    ],
    [
      "isn't when no one is named",
      workforceAdministrator,
      withoutFiller,
      false,
    ],
  ])("%s", (_, access, teams, recorded) => {
    expect(namesFillerAbovePersonal(access, teams)).toBe(recorded);
  });
});

describe("whether showing hires filled by people yet to start is recorded as a view of Personal details", () => {
  const fill = { keyNumber: 1, expected: "2027-03" };
  const generalStarts = {
    ...workforceAdministrator,
    dataClasses: { ...defaultClasses, startDate: "general" as const },
  };

  it.each([
    [
      "is recorded while start dates are above General",
      workforceAdministrator,
      [fill],
      true,
    ],
    ["isn't while start dates are General", generalStarts, [fill], false],
    ["isn't when none is shown", workforceAdministrator, [], false],
  ])("%s", (_, access, fills, recorded) => {
    expect(showsFillsAbovePersonal(access, fills)).toBe(recorded);
  });
});

describe("whether reading feature teams is recorded as a view of Personal details", () => {
  const teamsWith = (team: object) => [team, {}] as unknown as FeatureTeam[];
  const generalEnds = {
    ...workforceAdministrator,
    dataClasses: { ...defaultClasses, endDate: "general" as const },
  };
  const filled = {
    hires: {
      hire: {
        keyNumber: 1,
        expected: "2027-03",
        filledBy: { id: "starter", name: "Fictional Starter" },
      },
    },
  };

  it.each([
    [
      "is recorded for a draft's lead day",
      workforceAdministrator,
      teamsWith({ draft: { leadDay: "2027-02-01" } }),
      undefined,
      true,
    ],
    [
      "is recorded for the month a team disbands, as an end date",
      workforceAdministrator,
      teamsWith({ disbandedFrom: "2027-03" }),
      undefined,
      true,
    ],
    [
      "isn't for teams showing no days today",
      workforceAdministrator,
      teamsWith({}),
      undefined,
      false,
    ],
    [
      "is recorded on a chosen day for a reader who sees the days",
      workforceAdministrator,
      teamsWith({}),
      "2027-01-01",
      true,
    ],
    [
      "isn't on a chosen day for a reader who doesn't see them",
      teamMember,
      teamsWith({}),
      "2027-01-01",
      false,
    ],
    [
      "isn't while the days are General",
      teamMemberSeeingDays,
      teamsWith({ draft: { leadDay: "2027-02-01" } }),
      undefined,
      false,
    ],
    [
      "isn't for the month a team disbands while end dates are General",
      generalEnds,
      teamsWith({ disbandedFrom: "2027-03" }),
      undefined,
      false,
    ],
    [
      "is recorded for a team naming who fills a hire",
      workforceAdministrator,
      teamsWith(filled),
      undefined,
      true,
    ],
  ])("%s", (_, access, teams, on, recorded) => {
    expect(teamViewsOf(access, teams, on)).toEqual({
      personal: recorded,
      hiringPlan: false,
      reorganizations: false,
    });
  });
});
