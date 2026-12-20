// SPDX-License-Identifier: Apache-2.0

// Integration tests for a filled planned hire made a team's lead by a role not shown its fill: taken
// as an unfilled hire is, and approved as approving a fill carries a lead, the hire leading until its
// person starts and the person from then.

import { plannedHires } from "@fathom/db";
import {
  addDays,
  type ChangeHistory,
  defaultClasses,
  seesEmployment,
  startingRoles,
  withImplied,
} from "@fathom/shared";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { errorOf, ok, unique, type User } from "./test-app.ts";
import {
  test,
  editor,
  approver,
  approverWithoutPersonal,
  proposer,
  planner,
  startFeatureTeamTests,
  closeFeatureTeamTests,
  send,
  approve,
  approved,
  person,
  plannedHire,
  create,
  drafted,
  leads,
  moveTeamDates,
  teamSeen,
  today,
} from "./test-feature-teams.ts";

beforeAll(startFeatureTeamTests);

afterAll(closeFeatureTeamTests);

// A planned hire with no target date, so expected this month, filled by someone who starts in the
// days given, and leaves in those given, if any.
async function filledHire(startsIn = 40, endsIn?: number) {
  const fillerName = unique("Fictional Filler");
  const filler = await person({
    preferredName: fillerName,
    startDate: addDays(today, startsIn),
    ...(endsIn === undefined ? {} : { endDate: addDays(today, endsIn) }),
  });
  const name = unique("Fictional Filled Hire");
  const hire = await plannedHire({ name, targetDate: null });
  await test.connection
    .update(plannedHires)
    .set({ filledBy: filler })
    .where(eq(plannedHires.id, hire));
  return { hire, name, filler, fillerName, start: addDays(today, startsIn) };
}

const seesFill = (role: keyof typeof startingRoles) =>
  seesEmployment({
    // The key is one of the starting roles' own.
    // eslint-disable-next-line security/detect-object-injection
    permissions: withImplied(startingRoles[role].permissions),
    dataClasses: defaultClasses,
  });

describe("making a filled planned hire a team's lead", () => {
  const changingTeams = [
    "feature-lead",
    "engineering-manager",
    "engineering-director",
    "workforce-administrator",
  ] as const;

  it.each(changingTeams.map((role) => [role]))(
    "takes it from the %s as an unfilled hire, unless the role sees the fill",
    async (role) => {
      // Given a planned hire with no target date, and one filled by someone yet to start
      const open = await plannedHire({ targetDate: null });
      const { hire } = await filledHire();
      const who: User = await test.signedIn(role);

      // When the role makes each a team's lead
      const unfilled = await create(
        { name: `Fictional Team Open for ${role}`, leadId: open },
        who,
      );
      const filled = await create(
        { name: `Fictional Team Filled for ${role}`, leadId: hire },
        who,
      );

      // Then only a role that sees the fill is told of it; any other is answered as for the open one
      if (seesFill(role)) {
        expect(filled.statusCode).toBe(400);
        expect(errorOf(filled)).toBe(
          "This planned hire has been filled. Choose the person who filled it.",
        );
      } else {
        expect(filled.statusCode).toBe(unfilled.statusCode);
        expect(Object.keys(filled.json<object>())).toEqual(
          Object.keys(unfilled.json<object>()),
        );
      }
    },
  );
});

describe("approving a filled planned hire as a team's lead", () => {
  it.each([
    ["an Approver who sees the fill", () => approver],
    ["an Approver who doesn't", () => approverWithoutPersonal],
  ])(
    "has the hire lead until its person starts, and the person from then, approved by %s",
    async (_, by) => {
      // Given a filled hire whose person starts in 40 days, drafted to lead by a role not shown it
      const { hire, filler, start } = await filledHire();
      const { id } = await drafted({ leadId: hire }, proposer);

      // When the draft is approved
      await approved(id, by());

      // Then the hire leads from today and the person from their start day
      expect(await leads(id)).toEqual([
        { leadId: null, leadPlannedHireId: hire, fromDate: today },
        { leadId: filler, leadPlannedHireId: null, fromDate: start },
      ]);
      // And a reader not shown the fill sees the hire lead the team today
      expect((await teamSeen(id, planner))?.leadId).toBe(hire);
      const onStart = await ok<{ teams: { id: string; leadId: unknown }[] }>(
        await send(editor, "GET", `/api/feature-teams?on=${start}`),
      );
      expect(onStart.teams.find((team) => team.id === id)?.leadId).toBe(filler);
    },
  );

  it("carries a second team's lead and keeps the first's, once the hire already leads one", async () => {
    // Given a filled hire already made the lead of one team, approved
    const { hire, filler, start } = await filledHire();
    const { id: first } = await drafted({ leadId: hire }, proposer);
    await approved(first, approverWithoutPersonal);

    // When it is made the lead of another, approved
    const { id: second } = await drafted({ leadId: hire }, proposer);
    await approved(second, approverWithoutPersonal);

    // Then each team has the hire lead until the start and the person from then
    for (const id of [first, second]) {
      expect(await leads(id)).toEqual([
        { leadId: null, leadPlannedHireId: hire, fromDate: today },
        { leadId: filler, leadPlannedHireId: null, fromDate: start },
      ]);
    }
  });

  it("is expected in the hire's own month, not its person's", async () => {
    // Given a filled hire with no target date, whose person starts months from now
    const { hire } = await filledHire(120);

    // When a role not shown the fill makes it lead from today
    const response = await create(
      { name: unique("Fictional Team Led This Month"), leadId: hire },
      proposer,
    );

    // Then it is taken, as the hire is expected this month
    expect(response.statusCode).toBe(201);
  });

  it("tells a reader who sees the days but not people of a filled hire made lead as of an unfilled one", async () => {
    // Given a filled hire and an unfilled one, with the days leads take over in General
    const { hire, name: filledName } = await filledHire();
    const openName = unique("Fictional Open Hire");
    const open = await plannedHire({ name: openName, targetDate: null });
    await moveTeamDates("general");
    try {
      // When each is made a new team's lead, approved
      const teams = [
        [hire, filledName, unique("Fictional Team Filled Told")],
        [open, openName, unique("Fictional Team Open Told")],
      ] as const;
      for (const [leadId, , name] of teams) {
        const { id } = await drafted({ name, leadId }, proposer);
        await approved(id, approverWithoutPersonal);
      }

      // Then the reader's history of each reads the same, its names aside
      const { entries } = await ok<ChangeHistory>(
        await send(planner, "GET", "/api/changes"),
      );
      const [filled, unfilled] = teams.map(([, hireName, name]) =>
        JSON.stringify(
          entries.flatMap(({ kind, records }) =>
            records
              .filter((record) => record.name === name)
              .map((record) => ({ entry: kind, ...record })),
          ),
        )
          .replaceAll(name, "the team")
          .replaceAll(hireName, "the hire"),
      );
      expect(filled).toBe(unfilled);
    } finally {
      await moveTeamDates("personal");
    }
  });

  it("refuses an Approver not shown the fill a person leading after leaving as any day that no longer fits", async () => {
    // Given a filled hire whose person starts in 10 days and leaves in 20, led from 30 days on
    const { hire, name, fillerName } = await filledHire(10, 20);
    const team = unique("Fictional Team Led After Leaving");
    await moveTeamDates("general");
    try {
      const { id } = await drafted(
        { name: team, leadId: hire, from: addDays(today, 30) },
        proposer,
      );

      // When an Approver who doesn't see the fill approves it, and one who does
      const unseen = await approve(id, approverWithoutPersonal);
      const seen = await approve(id, approver);

      // Then the first is told the hire's day no longer fits, and the second who leaves
      expect(unseen.statusCode).toBe(409);
      expect(errorOf(unseen)).toBe(
        `${name}'s day in the draft of ${team} no longer fits; reject the draft so it can be changed.`,
      );
      expect(seen.statusCode).toBe(409);
      expect(errorOf(seen)).toBe(
        `${fillerName} leaves before they would lead one of the planned hire's feature teams; change the team's lead day or ${fillerName}'s end date first.`,
      );
    } finally {
      await moveTeamDates("personal");
    }
  });
});
