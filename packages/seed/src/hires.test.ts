// SPDX-License-Identifier: Apache-2.0

// Tests for seeding planned hires that lead the fictional organization's feature teams, recording
// it, and removing them with the seed data.

import {
  changes,
  changeSets,
  type Database,
  featureTeamLeads,
  featureTeams,
  plannedHires,
} from "@fathom/db";
import { and, eq, inArray, isNotNull } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { seedHires } from "./hires.ts";
import { seed } from "./seed.ts";
import { unseed } from "./unseed.ts";
import {
  organization,
  type SeedTestDatabase,
  startSeedTestDatabase,
} from "./test-seed-command.ts";

let fileDatabase: SeedTestDatabase;
let connection: Database;

beforeAll(async () => {
  fileDatabase = await startSeedTestDatabase();
  ({ connection } = fileDatabase);
});

afterAll(async () => {
  await fileDatabase.remove();
});

describe("planned hires leading feature teams", () => {
  // The organization with two of its open hires on its first two feature teams, the second
  // leading its team, as a larger organization puts them on one of its grown teams. A fixture
  // without them stops the tests rather than leaving them nothing to check.
  const present = <Value>(value: Value | undefined, what: string): Value => {
    if (value === undefined) throw new Error(`The fixture has no ${what}`);
    return value;
  };
  const [joining, leading] = organization.hires.filter(
    ({ filledBy }) => filledBy === null,
  );
  const onTeams = structuredClone(organization);
  const [firstTeam, secondTeam] = onTeams.featureTeams;
  const first = present(firstTeam, "first feature team");
  const second = present(secondTeam, "second feature team");
  const joiningId = present(joining, "open planned hire").id;
  const leadingId = present(leading, "second open planned hire").id;
  first.hires = [
    { plannedHireId: joiningId, fromDate: "2026-12-01", leads: false },
  ];
  second.hires = [
    { plannedHireId: leadingId, fromDate: "2027-03-01", leads: true },
  ];
  const firstId = first.id;
  const secondId = second.id;
  const teamChanges = (recordId: string) =>
    connection
      .select({
        field: changes.field,
        action: changes.action,
        tier: changes.tier,
        oldValue: changes.oldValue,
        newValue: changes.newValue,
        madeBy: changeSets.madeBy,
      })
      .from(changes)
      .innerJoin(changeSets, eq(changeSets.id, changes.changeSetId))
      .where(
        and(eq(changes.recordId, recordId), eq(changes.action, "changed")),
      );

  it("has one lead its team from its day, recorded as made by Fathom itself", async () => {
    // Given the people and feature teams, without the planned hires
    await unseed(connection, organization);
    await seed(connection, onTeams);

    // When the planned hires are added
    expect(await seedHires(connection, onTeams)).toBe(true);

    // Then the second leads its team from its day
    expect(
      await connection
        .select({
          teamId: featureTeamLeads.teamId,
          fromDate: featureTeamLeads.fromDate,
        })
        .from(featureTeamLeads)
        .where(isNotNull(featureTeamLeads.leadPlannedHireId)),
    ).toEqual([{ teamId: secondId, fromDate: "2027-03-01" }]);

    // And the change history records it, General, as made by Fathom itself, and nothing of the
    // team the other hire doesn't lead
    const led = await teamChanges(secondId);
    expect(await teamChanges(firstId)).toEqual([]);
    expect(led.every(({ madeBy }) => madeBy === null)).toBe(true);
    expect(led.every(({ tier }) => tier === "general")).toBe(true);
    expect(led).toEqual([
      expect.objectContaining({
        field: "leadId",
        oldValue: second.leadId,
        newValue: leadingId,
      }),
      expect.objectContaining({
        field: "hireLeadFrom",
        newValue: { [leadingId]: "2027-03-01" },
      }),
    ]);
  });

  it("are removed, with their teams' records, when the seed data is removed, one leading a team", async () => {
    // Given the hires on their teams, the second leading its team
    const hireLeads = () =>
      connection
        .select({ teamId: featureTeamLeads.teamId })
        .from(featureTeamLeads)
        .where(isNotNull(featureTeamLeads.leadPlannedHireId));
    expect(await hireLeads()).toEqual([{ teamId: secondId }]);

    // When the seed data is removed
    await unseed(connection, organization);

    // Then the hires are gone, and no record names one
    expect(
      await connection
        .select({ id: plannedHires.id })
        .from(plannedHires)
        .where(inArray(plannedHires.id, [joiningId, leadingId])),
    ).toEqual([]);
    expect(await hireLeads()).toEqual([]);
    expect(await seed(connection, organization)).toBe(true);
  });

  it("has no planned hire lead a team removed by hand", async () => {
    // Given the people and feature teams, with the second team removed by hand
    await unseed(connection, organization);
    await seed(connection, onTeams);
    await connection.delete(featureTeams).where(eq(featureTeams.id, secondId));
    const before = await teamChanges(secondId);

    // When the planned hires are added
    await seedHires(connection, onTeams);

    // Then no hire leads a team, and no change is recorded
    expect(
      await connection
        .select({ teamId: featureTeamLeads.teamId })
        .from(featureTeamLeads)
        .where(isNotNull(featureTeamLeads.leadPlannedHireId)),
    ).toEqual([]);
    expect(await teamChanges(secondId)).toEqual(before);
    await unseed(connection, organization);
    expect(await seed(connection, organization)).toBe(true);
  });
});
