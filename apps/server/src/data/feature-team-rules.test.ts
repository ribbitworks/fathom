// SPDX-License-Identifier: Apache-2.0

// Unit tests for drafting a change to a feature team: the draft it makes, and the refusals of its
// lead, name and days.

import { describe, expect, it } from "vitest";
import {
  draftingRefusals,
  employmentDayRefusal,
  type Everyone,
  hasLeft,
  type LeadDay,
  leadChanged,
  leadDaysChecked,
  leadDayRefusal,
  leadsAfterEnd,
  type Member,
  nameIsTaken,
  nextTeamDraft,
  notYetStarted,
  teamDraftsBlockingFill,
} from "./feature-team-rules.ts";
import { plannedHire, someone } from "./test-feature-team-people.ts";

const team = "team-1";
const otherTeam = "team-2";
const lead = "person-lead";
const other = "person-other";
const hire = "hire-open";
const left = "person-left";

describe("a team's draft with a change made", () => {
  const live = { name: "Fictional Team", leadId: lead };

  const next = (
    change: Parameters<typeof nextTeamDraft>[1],
    from?: string,
    drafted: Record<string, unknown> = live,
  ) => nextTeamDraft({ before: live, team: drafted }, change, { from });

  it("renames the team", () => {
    expect(next({ name: "Fictional Renamed" }).after).toEqual({
      ...live,
      name: "Fictional Renamed",
    });
  });

  it("keeps the team's name when no other is given", () => {
    expect(next({ leadId: other }).after.name).toBe("Fictional Team");
  });

  it("keeps fields it doesn't change, such as members a reader sent back", () => {
    const made = next({ name: "Fictional Renamed" }, undefined, {
      ...live,
      kept: "value",
    });

    expect(made.after).toMatchObject({ kept: "value" });
  });

  it("holds a change of lead's day under the new lead", () => {
    const made = next({ leadId: other }, "2026-08-01");

    expect(made.after.leadFrom).toEqual({ [other]: "2026-08-01" });
  });

  it("holds the day under the old lead when the team is left with no lead", () => {
    const made = next({ leadId: null }, "2026-08-01");

    expect(made.after).toEqual({
      ...live,
      leadId: null,
      leadFrom: { [lead]: "2026-08-01" },
    });
  });

  it("holds no day for a change of lead from today", () => {
    expect(next({ leadId: other }).after).not.toHaveProperty("leadFrom");
  });

  it("moves a drafted change of lead to the new day given for the same lead", () => {
    // Given a draft changing the lead from a day
    const drafted = next({ leadId: other }, "2026-08-01").after;

    // When the same lead is chosen from another day
    const made = next({ leadId: other }, "2026-10-01", drafted);

    // Then the change of lead takes that day
    expect(made.after.leadFrom).toEqual({ [other]: "2026-10-01" });
  });

  it("takes back a drafted change of lead whatever day is given", () => {
    // Given a draft changing the lead from a day
    const drafted = next({ leadId: other }, "2026-08-01").after;

    // When the live lead is chosen again from another day
    const made = next({ leadId: lead }, "2025-01-01", drafted);

    // Then the team is as it is live
    expect(made.after).toEqual(live);
  });

  it("keeps a change of lead's day when a later edit doesn't change the lead", () => {
    // Given a draft changing the lead from a day
    const drafted = next({ leadId: other }, "2026-08-01").after;

    // When the team is renamed
    const made = next({ name: "Fictional Renamed" }, "2026-10-01", drafted);

    // Then the lead's day is kept
    expect(made.after.leadFrom).toEqual({ [other]: "2026-08-01" });
  });

  it("gives a team with no lead its first lead from the day given", () => {
    const made = nextTeamDraft(
      { before: undefined, team: { name: "Fictional Team", leadId: null } },
      { leadId: other },
      { from: "2026-08-01" },
    );

    expect(made.after).toEqual({
      name: "Fictional Team",
      leadId: other,
      leadFrom: { [other]: "2026-08-01" },
    });
  });
});

describe("a planned hire's lead day in a team's draft", () => {
  const live = { name: "Fictional Team", leadId: lead };
  const otherHire = "hire-other";
  const isHire = (id: string) => id === hire || id === otherHire;
  const next = (
    change: Parameters<typeof nextTeamDraft>[1],
    {
      before = live,
      team: drafted = before,
      from = "2026-08-01",
    }: {
      before?: Record<string, unknown>;
      team?: Record<string, unknown>;
      // Null for no day chosen.
      from?: string | null;
    } = {},
  ) =>
    nextTeamDraft({ before, team: drafted }, change, {
      from: from ?? undefined,
      isHire,
    });

  it("holds the day a planned hire takes over from a person with people's", () => {
    const made = next({ leadId: hire });

    expect(made.after.leadFrom).toEqual({ [hire]: "2026-08-01" });
    expect(made.after.hireLeadFrom).toBeUndefined();
    expect(made.datesOnlyHires).toBe(false);
  });

  it("judges a change of lead by the live lead, a person, though the draft has a planned hire leading", () => {
    // Given a live team a person leads, whose draft makes a planned hire its lead
    const drafted = next({ leadId: hire }, { from: null }).after;

    // When another planned hire is made its lead from a later day
    const made = next({ leadId: otherHire }, { team: drafted });

    // Then the day is the day the person stops leading, held with people's
    expect(made.after.leadFrom).toEqual({ [otherHire]: "2026-08-01" });
    expect(made.datesOnlyHires).toBe(false);
  });

  it("holds the day one planned hire takes over from another as General", () => {
    const made = next(
      { leadId: otherHire },
      { before: { ...live, leadId: hire } },
    );

    expect(made.after.hireLeadFrom).toEqual({ [otherHire]: "2026-08-01" });
    expect(made.datesOnlyHires).toBe(true);
  });

  it("judges a change dating no one, such as a rename, as a person's", () => {
    expect(next({ name: "Fictional Renamed" }).datesOnlyHires).toBe(false);
  });

  it("keeps a lead day where the change of lead held it when a later change leaves the lead", () => {
    const hireLed = { ...live, leadId: hire };
    const drafted = next({ leadId: otherHire }, { before: hireLed }).after;

    const made = next(
      { name: "Fictional Renamed" },
      { before: hireLed, team: drafted, from: null },
    );

    expect(made.after.hireLeadFrom).toEqual({ [otherHire]: "2026-08-01" });
  });
});

describe("the lead a change makes", () => {
  const live = { name: "Fictional Team", leadId: lead };

  it("is none for the lead the team has live", () => {
    expect(
      leadChanged(live, live, { ...live, name: "Renamed" }),
    ).toBeUndefined();
  });

  it("is the new lead, with the day it gives", () => {
    const after = {
      ...live,
      leadId: other,
      leadFrom: { [other]: "2026-08-01" },
    };

    expect(leadChanged(live, live, after)).toEqual({
      id: other,
      day: "2026-08-01",
    });
  });

  it("is none for a lead the draft already had on the same day", () => {
    const drafted = {
      ...live,
      leadId: other,
      leadFrom: { [other]: "2026-08-01" },
    };

    expect(leadChanged(live, drafted, { ...drafted })).toBeUndefined();
  });

  it("is the lead the draft had, from another day", () => {
    const drafted = {
      ...live,
      leadId: other,
      leadFrom: { [other]: "2026-08-01" },
    };
    const after = { ...drafted, leadFrom: { [other]: "2026-09-01" } };

    expect(leadChanged(live, drafted, after)).toEqual({
      id: other,
      day: "2026-09-01",
    });
  });
});

describe("a team's name", () => {
  const names: [string, string][] = [
    [team, "Fictional Team"],
    [otherTeam, " Fictional Other "],
  ];

  it("is taken when another team has it, ignoring letter case and spaces around it", () => {
    expect(nameIsTaken(names, "FICTIONAL OTHER", team)).toBe(true);
    expect(nameIsTaken(names, "  fictional team", otherTeam)).toBe(true);
  });

  it("is kept by its own team in another letter case", () => {
    expect(nameIsTaken(names, "FICTIONAL TEAM", team)).toBe(false);
  });

  it("is free when no team has it", () => {
    expect(nameIsTaken(names, "Fictional New", team)).toBe(false);
  });
});

describe("the day someone becomes a team's lead", () => {
  const everyone: Everyone = new Map<string, Member>([
    [other, someone({ startDate: "2025-03-01", endDate: "2098-06-30" })],
    [hire, plannedHire()],
    [left, someone({ endDate: "2025-12-31", left: true })],
  ]);
  const refusal = (from: string, memberId = other) =>
    employmentDayRefusal(
      { teamId: team, memberId, from } satisfies LeadDay,
      everyone,
      draftingRefusals,
    );

  const checked = (leadId: string | null, day: string | undefined) =>
    leadDaysChecked(team, { leadId, day }, everyone, "2026-06-15");

  it.each([
    ["the day given", other, "2027-03-01", "2027-03-01"],
    ["the day given, for a planned hire", hire, "2027-03-01", "2027-03-01"],
    ["today, for a planned hire given no day", hire, undefined, "2026-06-15"],
  ])("is checked from %s", (_, leadId, day, from) => {
    expect(checked(leadId, day)).toEqual([
      { teamId: team, memberId: leadId, from },
    ]);
  });

  it.each([
    ["a person given no day, whom leadRefusal checks", other],
    ["someone who has left, given no day", left],
    ["no lead", null],
  ])("is not checked for %s", (_, leadId) => {
    expect(checked(leadId, undefined)).toEqual([]);
  });

  it("is refused before their start date", () => {
    expect(refusal("2025-02-28")).toBe(
      "Someone can't lead a team before their start date.",
    );
  });

  it("is refused after their end date", () => {
    expect(refusal("2099-01-01")).toBe(
      "Someone can't lead a team after their end date.",
    );
  });

  it.each([
    ["start date", "2025-03-01"],
    ["end date", "2098-06-30"],
  ])("is accepted on their %s", (_, from) => {
    expect(refusal(from)).toBeUndefined();
  });

  it("is refused for a planned hire before the month it's expected, naming the month", () => {
    expect(refusal("2026-05-31", hire)).toBe(
      "This planned hire is expected in Jun 2026. Choose a day from then on.",
    );
  });

  it.each(["2026-06-01", "2099-01-01"])(
    "is accepted for a planned hire from the month it's expected, as on %s",
    (from) => {
      expect(refusal(from, hire)).toBeUndefined();
    },
  );

  it("leaves someone not read to the lead's own check", () => {
    expect(refusal("2025-01-01", "person-unknown")).toBeUndefined();
  });
});

describe("the day a team's lead changes", () => {
  it.each([
    ["on", "2099-03-01"],
    ["before", "2099-02-01"],
  ])("is refused %s the team's last change of lead, naming it", (_, from) => {
    expect(leadDayRefusal(from, ["2099-03-01", "2026-01-01"])).toBe(
      "This team's lead last changed on 2099-03-01. Choose a later date.",
    );
  });

  it("is accepted after the team's last change of lead", () => {
    expect(leadDayRefusal("2099-03-02", ["2099-03-01"])).toBeUndefined();
  });

  it("is accepted for a team whose lead never changed", () => {
    expect(leadDayRefusal("2026-01-01", [])).toBeUndefined();
  });
});

describe("a fill's person leading a team", () => {
  it("is after their end date when a lead record starts after it", () => {
    expect(
      leadsAfterEnd([{ leadId: other, fromDate: "2026-09-01" }], "2026-08-31"),
    ).toBe(true);
  });

  it.each<[string, string | null, string, string | null]>([
    ["no end date", other, "2099-01-01", null],
    ["a record on the end date", other, "2026-08-31", "2026-08-31"],
    ["a record leaving no lead", null, "2026-09-01", "2026-08-31"],
  ])("is not after their end date with %s", (_, leadId, fromDate, endDate) => {
    expect(leadsAfterEnd([{ leadId, fromDate }], endDate)).toBe(false);
  });
});

describe("the team drafts a fill waits on", () => {
  const drafts = [
    { teamId: team, fields: { name: "Fictional Team" } },
    { teamId: otherTeam, fields: { leadId: hire } },
    { teamId: "team-3", fields: { leadId: other } },
  ];

  it("are those of teams the hire leads and those making it lead", () => {
    expect(
      teamDraftsBlockingFill(drafts, [team], hire).map(({ teamId }) => teamId),
    ).toEqual([team, otherTeam]);
  });

  it("are none when no draft touches the hire's teams", () => {
    expect(teamDraftsBlockingFill(drafts.slice(2), [team], hire)).toEqual([]);
  });
});

describe("whether a member has left or not yet started", () => {
  it.each([
    ["a person who has left", someone({ left: true }), true, false],
    ["a person not yet started", someone({ started: false }), false, true],
    ["a current person", someone(), false, false],
    ["a planned hire, which has no dates", plannedHire(), false, false],
    ["someone not read", undefined, false, false],
  ])("is answered for %s", (_, member, left, notStarted) => {
    expect(hasLeft(member)).toBe(left);
    expect(notYetStarted(member)).toBe(notStarted);
  });
});
