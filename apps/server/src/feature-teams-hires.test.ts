// SPDX-License-Identifier: Apache-2.0

// Integration tests for planned hires on feature teams: reading them on teams, in People and by
// month, for every role, naming them in the change history, and removing a hire that is on a team.
// Most tests allocate a hire, or record it leading a team, straight into their tables, to reach each
// state at once.

import { allocations, featureTeamLeads, plannedHires } from "@fathom/db";
import {
  addDays,
  type ChangeHistory,
  type FeatureTeam,
  type Hire,
  monthOf,
  type OrgChartPerson,
  type Person,
  type Role,
  roleSchema,
  startingRoles,
  type TeamMonths,
  withImplied,
} from "@fathom/shared";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { builtInChoice, errorOf, ok, type User } from "./test-app.ts";
import {
  test,
  editor,
  approver,
  chartOnly,
  planner,
  startFeatureTeamTests,
  closeFeatureTeamTests,
  send,
  person,
  plannedHire,
  liveTeam,
  changed,
  teamSeen,
  hireLeading,
  onTeam,
  personLeading,
  leads,
  sorted,
  today,
} from "./test-feature-teams.ts";

beforeAll(startFeatureTeamTests);

afterAll(closeFeatureTeamTests);

const approveHire = (id: string) =>
  send(approver, "POST", "/api/drafts/approval", { plannedHires: [id] });

const removeHire = (id: string) =>
  send(editor, "DELETE", `/api/planned-hires/${id}`);

// The team record of a change set, as a reader sees it.
async function teamRecordOf(changeSetId: string | null, who = editor) {
  const { entries } = await ok<ChangeHistory>(
    await send(who, "GET", "/api/changes"),
  );
  return entries
    .find((entry) => entry.id === changeSetId)
    ?.records.find((record) => record.kind === "feature-team");
}

describe("a planned hire on a team", () => {
  it("is shown as a member and the lead, by its name or its position and ID, to every reader of feature teams", async () => {
    // Given a team with a person, a named planned hire leading it, and an unnamed one
    const named = await plannedHire({ name: "Fictional Named Hire" });
    const unnamed = await plannedHire({
      name: null,
      requisition: "REQ-FICTIONAL-71",
    });
    const member = await person();
    const id = await liveTeam();
    await onTeam(id, { personId: member });
    await onTeam(id, { plannedHireId: named });
    await onTeam(id, { plannedHireId: unnamed });
    await hireLeading(id, named);

    // Then each reader sees them on it
    for (const reader of [editor, planner, chartOnly]) {
      const team = await teamSeen(id, reader);
      expect(team?.members).toEqual(sorted(member, named, unnamed));
      expect(team?.leadId).toBe(named);
      expect(team?.names).toMatchObject({
        [named]: "Fictional Named Hire",
        [unnamed]: "Fictional Engineer, REQ-FICTIONAL-71",
      });
    }
  });

  it("gives the month each planned hire on it joined, since its last leave and over a second allocation, and the day one leading it started, over a repeated lead", async () => {
    // Given a hire that left the team and came back, a hire leading it, and a person
    const returning = await plannedHire({ name: "Fictional Returning Hire" });
    const leading = await plannedHire({ name: "Fictional Leading Hire" });
    const id = await liveTeam();
    await onTeam(id, { personId: await person() });
    await onTeam(
      id,
      { plannedHireId: returning },
      {
        from: "2026-01-05",
        until: "2026-02-05",
      },
    );
    await onTeam(id, { plannedHireId: returning }, { from: "2026-03-05" });
    await onTeam(id, { plannedHireId: leading }, { from: "2026-04-05" });
    await onTeam(id, { plannedHireId: leading }, { from: "2026-05-10" });
    await hireLeading(id, leading, "2026-04-06");
    await hireLeading(id, leading, "2026-04-20");

    // When the team is read
    const team = await teamSeen(id, planner);

    // Then the hires are named as hires, and their days are given, and no person's
    expect(Object.keys(team?.hires ?? {}).sort()).toEqual(
      sorted(returning, leading),
    );
    expect(team?.hiresFrom).toEqual({
      [returning]: "2026-03-01",
      [leading]: "2026-04-01",
    });
    expect(team?.hireLeadFrom).toBe("2026-04-06");
  });

  it("gives the day a planned hire took over the lead from a person only to readers of Feature team dates, since the person stopped leading that day", async () => {
    // Given a person leading a team until a planned hire took over
    const hire = await plannedHire();
    const lead = await person();
    const id = await liveTeam();
    await onTeam(id, { plannedHireId: hire }, { from: "2026-03-01" });
    await personLeading(id, lead, "2026-03-01");
    await hireLeading(id, hire, "2026-04-01");

    // Then a reader of the class gets the day, and one without it the lead alone
    expect((await teamSeen(id, editor))?.hireLeadFrom).toBe("2026-04-01");
    const unseen = await teamSeen(id, planner);
    expect(unseen?.leadId).toBe(hire);
    expect(unseen?.hireLeadFrom).toBeUndefined();
  });

  it("gives no day for a person leading a team", async () => {
    const lead = await person();
    const id = await liveTeam({ leadId: lead });

    const team = await teamSeen(id, planner);

    expect(team?.hiresFrom).toBeUndefined();
    expect(team?.hireLeadFrom).toBeUndefined();
  });

  it("names a planned hire in a team's change history", async () => {
    const hire = await plannedHire({ name: "Fictional Historic Hire" });
    const id = await liveTeam();
    const changeSetId = await changed(id, { leadId: hire });

    const { entries } = await ok<ChangeHistory>(
      await send(planner, "GET", "/api/changes"),
    );
    const record = entries
      .find((entry) => entry.id === changeSetId)
      ?.records.find((one) => one.kind === "feature-team");

    expect(record?.fields).toContainEqual(
      expect.objectContaining({
        field: "leadId",
        newValue: "Fictional Historic Hire",
      }),
    );
  });

  it("is in its People row's feature teams", async () => {
    const hire = await plannedHire();
    const id = await liveTeam();
    await onTeam(id, { plannedHireId: hire });

    const { people } = await ok<{ people: Person[] }>(
      await send(editor, "GET", "/api/people"),
    );

    expect(
      people
        .find((row) => row.id === hire)
        ?.featureTeams?.map(({ id: one }) => one),
    ).toEqual([id]);
  });

  it("keeps a team whose only members are planned hires from disbanding", async () => {
    const hire = await plannedHire();
    const id = await liveTeam();
    await onTeam(id, { plannedHireId: hire }, { from: "2026-04-01" });

    expect(await teamSeen(id)).not.toHaveProperty("disbandedFrom");
  });

  it("is on its team by month from this month when it has no target date", async () => {
    const hire = await plannedHire({ targetDate: null });
    const id = await liveTeam();
    await onTeam(id, { plannedHireId: hire }, { from: "2026-04-01" });

    const months = await ok<TeamMonths>(
      await send(
        editor,
        "GET",
        "/api/feature-teams/months?from=2026-05&to=2026-07",
      ),
    );

    expect(months.hires?.find((one) => one.id === hire)?.teams).toEqual({
      "2026-06": [id],
      "2026-07": [id],
    });
  });

  it("is on its team by month from the month it's expected, though recorded on it earlier", async () => {
    const hire = await plannedHire({ targetDate: "2026-05-15" });
    const id = await liveTeam();
    await onTeam(id, { plannedHireId: hire }, { from: "2026-04-01" });

    const months = await ok<TeamMonths>(
      await send(
        editor,
        "GET",
        "/api/feature-teams/months?from=2026-04&to=2026-06",
      ),
    );

    expect(months.hires?.find((one) => one.id === hire)?.teams).toEqual({
      "2026-05": [id],
      "2026-06": [id],
    });
    expect(months.people.some((one) => one.id === hire)).toBe(false);
  });
});

describe("who sees a planned hire on a team", () => {
  const roles = roleSchema.options;
  const seesTeams = new Set<Role>(
    roles.filter((role) => role !== "administrator"),
  );
  // Capacity's Feature teams needs Personal details.
  const seesMonths = new Set<Role>([
    "project-manager",
    "engineering-manager",
    "engineering-director",
    "workforce-administrator",
    "executive",
  ]);
  // Feature team dates are Personal by default.
  const seesTeamDates = new Set<Role>(
    roles.filter((role) =>
      // The role is always one of the starting roles.
      // eslint-disable-next-line security/detect-object-injection
      withImplied(startingRoles[role].permissions).includes("personal:view"),
    ),
  );
  let hire: string;
  let team: string;
  // A team a person led until another hire took over.
  let takenOver: string;
  let takingOver: string;
  // A team with a hire filled by someone who starts later.
  let filledTeam: string;
  let filled: string;
  let joiner: string;

  beforeAll(async () => {
    hire = await plannedHire({ name: "Fictional Seen Hire" });
    team = await liveTeam();
    await onTeam(team, { plannedHireId: hire });
    takingOver = await plannedHire();
    const lead = await person();
    takenOver = await liveTeam();
    await onTeam(
      takenOver,
      { plannedHireId: takingOver },
      {
        from: "2026-03-01",
      },
    );
    await personLeading(takenOver, lead, "2026-03-01");
    await hireLeading(takenOver, takingOver, "2026-04-01");
    filled = await plannedHire();
    filledTeam = await liveTeam();
    await onTeam(filledTeam, { plannedHireId: filled });
    joiner = await person({
      preferredName: "Fictional Joiner",
      startDate: "2026-09-01",
    });
    await test.connection
      .update(plannedHires)
      .set({ filledBy: joiner })
      .where(eq(plannedHires.id, filled));
  });

  it.each(roles.map((role) => [role]))(
    "shows the %s it on its team, with the month it joined, or refuses the read",
    async (role) => {
      const who = await test.signedIn(role);
      const response = await send(who, "GET", "/api/feature-teams");

      if (!seesTeams.has(role)) {
        expect(response.statusCode).toBe(403);
        return;
      }
      const seen = (await ok<{ teams: FeatureTeam[] }>(response)).teams.find(
        ({ id }) => id === team,
      );
      expect(seen?.members).toEqual([hire]);
      expect(seen?.names).toEqual({ [hire]: "Fictional Seen Hire" });
      expect(seen?.hiresFrom).toEqual({ [hire]: `${monthOf(today)}-01` });
      expect(Object.keys(seen?.hires ?? {})).toEqual([hire]);
    },
  );

  it.each(roles.map((role) => [role]))(
    "gives the %s the day it took over the lead from a person only with Feature team dates",
    async (role) => {
      const who = await test.signedIn(role);
      const response = await send(who, "GET", "/api/feature-teams");

      if (!seesTeams.has(role)) {
        expect(response.statusCode).toBe(403);
        return;
      }
      const seen = (await ok<{ teams: FeatureTeam[] }>(response)).teams.find(
        ({ id }) => id === takenOver,
      );
      expect(seen?.leadId).toBe(takingOver);
      expect(seen?.hireLeadFrom).toBe(
        seesTeamDates.has(role) ? "2026-04-01" : undefined,
      );
    },
  );

  it.each(roles.map((role) => [role]))(
    "names to the %s who fills a hire on a team, and the day they start, only with Personal details",
    async (role) => {
      const who = await test.signedIn(role);
      const response = await send(who, "GET", "/api/feature-teams");

      if (!seesTeams.has(role)) {
        expect(response.statusCode).toBe(403);
        return;
      }
      const seen = (await ok<{ teams: FeatureTeam[] }>(response)).teams.find(
        ({ id }) => id === filledTeam,
      );
      const hire = new Map(Object.entries(seen?.hires ?? {})).get(filled);
      expect(hire?.expected).toBe(
        seesTeamDates.has(role) ? "2026-09" : "2026-03",
      );
      expect(hire?.filledBy).toEqual(
        seesTeamDates.has(role)
          ? { id: joiner, name: "Fictional Joiner", starts: "2026-09-01" }
          : undefined,
      );
    },
  );

  it.each(roles.map((role) => [role]))(
    "gives the %s its row in People with its team, or refuses the read",
    async (role) => {
      const who = await test.signedIn(role);
      const response = await send(who, "GET", "/api/people");

      if (!seesTeams.has(role)) {
        expect(response.statusCode).toBe(403);
        return;
      }
      const row = (await ok<{ people: Person[] }>(response)).people.find(
        ({ id }) => id === hire,
      );
      expect(row?.featureTeams?.map(({ id }) => id)).toEqual([team]);
    },
  );

  it.each(roles.map((role) => [role]))(
    "gives the %s its teams by month, or refuses the read",
    async (role) => {
      const who = await test.signedIn(role);
      const response = await send(
        who,
        "GET",
        "/api/feature-teams/months?from=2026-06&to=2026-06",
      );

      if (!seesMonths.has(role)) {
        expect(response.statusCode).toBe(403);
        return;
      }
      expect(
        (await ok<TeamMonths>(response)).hires?.find(({ id }) => id === hire)
          ?.teams,
      ).toEqual({ "2026-06": [team] });
    },
  );
});

describe("planned hires by month, to a reader who doesn't see people", () => {
  it("are only those on a team, since placeholders are for those who see people", async () => {
    // Given a planned hire on a team, and one on none
    const allocated = await plannedHire();
    const alone = await plannedHire();
    await onTeam(await liveTeam(), { plannedHireId: allocated });

    // When a reader who sees feature teams and Personal details, but not people, reads the months
    const { hires } = await ok<TeamMonths>(
      await send(
        chartOnly,
        "GET",
        "/api/feature-teams/months?from=2026-06&to=2026-06",
      ),
    );

    // Then only the hire on a team is sent
    const ids = (hires ?? []).map(({ id }) => id);
    expect(ids).toContain(allocated);
    expect(ids).not.toContain(alone);
  });
});

describe("removing a planned hire on a team", () => {
  it("is refused while it leads a team", async () => {
    const hire = await plannedHire();
    const id = await liveTeam();
    await hireLeading(id, hire);

    const response = await removeHire(hire);

    expect(response.statusCode).toBe(409);
    expect(errorOf(response)).toBe(
      "This planned hire leads a feature team; choose another lead first",
    );
  });

  it("is refused while a team's draft makes it the lead", async () => {
    const hire = await plannedHire();
    const id = await liveTeam();
    await changed(id, { leadId: hire });

    const response = await removeHire(hire);

    expect(response.statusCode).toBe(409);
    expect(errorOf(response)).toBe(
      "This planned hire leads a feature team; choose another lead first",
    );
  });

  it("is refused while it leads a team only later", async () => {
    const hire = await plannedHire();
    const id = await liveTeam();
    await hireLeading(id, hire, "2026-09-01");

    const response = await removeHire(hire);

    expect(response.statusCode).toBe(409);
    expect(errorOf(response)).toBe(
      "This planned hire leads a feature team; choose another lead first",
    );
  });

  it("takes it off its teams once approved, with its allocations, recording no change to the team", async () => {
    // Given a planned hire on a team with a person
    const member = await person();
    const hire = await plannedHire({ name: "Fictional Leaving Hire" });
    const id = await liveTeam();
    await onTeam(id, { personId: member });
    await onTeam(id, { plannedHireId: hire });

    // When its removal is drafted and approved
    await ok(await removeHire(hire));
    const { changeSetId } = await ok<{ changeSetId: string }>(
      await approveHire(hire),
    );

    // Then only the person is on the team, and the team's own record is unchanged
    expect((await teamSeen(id))?.members).toEqual([member]);
    expect(await teamRecordOf(changeSetId, planner)).toBeUndefined();
  });

  it("clears it as a team's past lead", async () => {
    // Given a planned hire that led a team from April until a person took over in May
    const hire = await plannedHire();
    const lead = await person();
    const id = await liveTeam();
    await hireLeading(id, hire, "2026-04-01");
    await test.connection
      .insert(featureTeamLeads)
      .values({ teamId: id, leadId: lead, fromDate: "2026-05-01" });

    // When its removal is approved
    await ok(await removeHire(hire));
    await ok(await approveHire(hire));

    // Then the team had no lead in April
    expect(
      (await leads(id)).filter(({ fromDate }) => fromDate < "2026-06-01"),
    ).toEqual([
      { leadId: null, leadPlannedHireId: null, fromDate: "2026-04-01" },
      { leadId: lead, leadPlannedHireId: null, fromDate: "2026-05-01" },
    ]);
  });
});

describe("a filled planned hire whose person hasn't started", () => {
  // A hire on one team, filled by someone starting later who is on another team of their own, with
  // the fill approved, so its allocations move to them.
  async function filledOnTeam() {
    const hire = await plannedHire({
      name: "Fictional Filled Hire",
      targetDate: null,
      stateId: await builtInChoice(test.connection, "hiring-states", "open"),
    });
    const starter = await person({ startDate: addDays(today, 40) });
    const hiresTeam = await liveTeam();
    const ownTeam = await liveTeam();
    await onTeam(hiresTeam, { plannedHireId: hire });
    await onTeam(ownTeam, { personId: starter });
    const fill = async () => {
      await ok(
        await send(editor, "POST", `/api/planned-hires/${hire}/fill`, {
          by: "existing person",
          personId: starter,
        }),
      );
      await ok(await approveHire(hire));
    };
    return { hire, starter, hiresTeam, ownTeam, fill };
  }

  // What a reader is sent of the two teams and of the hire's People row.
  async function seenBy(
    who: User,
    { hire, hiresTeam, ownTeam }: Awaited<ReturnType<typeof filledOnTeam>>,
  ) {
    const teamOf = async (id: string) => {
      const team = await teamSeen(id, who);
      return {
        members: team?.members,
        names: team?.names,
        hires: team?.hires,
        hiresFrom: team?.hiresFrom,
      };
    };
    const { people } = await ok<{ people: Person[] }>(
      await send(who, "GET", "/api/people"),
    );
    const { hires } = await ok<{ hires: Hire[] }>(
      await send(who, "GET", "/api/planned-hires"),
    );
    const chart = await ok<{ people: OrgChartPerson[] }>(
      await send(who, "GET", "/api/org-chart"),
    );
    const row = hires.find((one) => one.id === hire);
    const card = chart.people.find((one) => one.id === hire);
    return {
      hiresTeam: await teamOf(hiresTeam),
      ownTeam: await teamOf(ownTeam),
      teams: people
        .find((one) => one.id === hire)
        ?.featureTeams?.map(({ id }) => id),
      row: { expected: row?.expected, undated: row?.undated },
      card: card?.planned,
    };
  }

  it("leaves a reader not seeing people sent the same teams and Expected month as before the fill", async () => {
    // Given a hire on a team, and the starter who will fill it on another
    const filling = await filledOnTeam();
    const before = await seenBy(planner, filling);

    // When the fill is approved
    await filling.fill();

    // Then that reader is sent the hire on its own team alone, unfilled, with no target date, as before
    expect(await seenBy(planner, filling)).toEqual(before);
    expect(before.hiresTeam.members).toEqual([filling.hire]);
    expect(before.ownTeam.members).toEqual([]);
    expect(before.teams).toEqual([filling.hiresTeam]);
    expect(before.row).toEqual({ expected: monthOf(today), undated: true });
    expect(before.card).toMatchObject({
      expected: monthOf(today),
      undated: true,
    });
  });

  it("puts the hire on no team for the months its person was already allocated to its work", async () => {
    // Given a hire on a team's feature from a later month, and its starter already on that feature
    const hire = await plannedHire({
      stateId: await builtInChoice(test.connection, "hiring-states", "open"),
    });
    const starter = await person({ startDate: addDays(today, 70) });
    const id = await liveTeam();
    await onTeam(id, { plannedHireId: hire }, { from: addDays(today, 40) });
    const [held] = await test.connection
      .select({ featureId: allocations.featureId })
      .from(allocations)
      .where(eq(allocations.plannedHireId, hire));
    await test.connection.insert(allocations).values({
      personId: starter,
      featureId: held?.featureId,
      months: { [monthOf(today)]: 50 },
    });
    const before = await teamSeen(id, planner);

    // When the fill is approved, adding the hire's months to the starter's own
    await ok(
      await send(editor, "POST", `/api/planned-hires/${hire}/fill`, {
        by: "existing person",
        personId: starter,
      }),
    );
    await ok(await approveHire(hire));

    // Then the hire is still not on the team this month for a reader not shown the starter
    expect((await teamSeen(id, planner))?.members).toEqual(before?.members);
    expect(before?.members).toEqual([]);
  });

  it.each([
    ["the Workforce Administrator", () => editor],
    ["a reader of the chart with Personal details", () => chartOnly],
  ])("shows %s its person on both teams in its place", async (_, who) => {
    const filling = await filledOnTeam();

    await filling.fill();

    expect((await teamSeen(filling.hiresTeam, who()))?.members).toEqual([
      filling.starter,
    ]);
    expect((await teamSeen(filling.ownTeam, who()))?.members).toEqual([
      filling.starter,
    ]);
  });
});
