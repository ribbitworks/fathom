// SPDX-License-Identifier: Apache-2.0

// Integration tests for Capacity's reads to roles holding View Allocations without Personal data:
// only those current today, as People shows them, a filled hire in its person's place until they
// start, and a change history that tells nothing of the fill.

import {
  accessHistory as accessTable,
  features,
  featureTeams,
  people as peopleTable,
} from "@fathom/db";
import type { Allocations, ChangeHistory, TeamMonths } from "@fathom/shared";
import { and, eq } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { unique } from "./test-app.ts";
import {
  test,
  type Account,
  allocator,
  director,
  month,
  dayIn,
  addPerson,
  addHire,
  addFeature,
  changed,
  allocationOf,
  approved,
  startAllocationTests,
  closeAllocationTests,
} from "./test-allocations.ts";

beforeAll(startAllocationTests);

afterAll(closeAllocationTests);

const roles = ["team-member", "product-manager", "feature-lead"] as const;

async function readAs<Body>(who: Account, url: string): Promise<Body> {
  const response = await test.request(who.cookie, "GET", url);
  expect(response.statusCode, response.body).toBe(200);
  return response.json<Body>();
}

// An allocation of the assignee to the feature from this month, approved.
async function allocated(
  assignee: { personId: string } | { plannedHireId: string },
  featureId: string,
  from = month(0),
): Promise<string> {
  await changed({ ...assignee, featureId, percentage: 50, from });
  const id = String((await allocationOf(assignee, featureId))?.id);
  await approved(id);
  return id;
}

describe("Capacity to a role without Personal data", () => {
  it.each(roles.map((role) => [role]))(
    "opens to the %s, showing only those current today",
    async (role) => {
      // Given a person working now, one starting in two months and one who has left, each allocated
      const featureId = await addFeature();
      const current = await addPerson();
      const starting = await addPerson({ startDate: dayIn(2) });
      const left = await addPerson();
      await allocated({ personId: current }, featureId);
      await allocated({ personId: starting }, featureId, month(2));
      await allocated({ personId: left }, featureId);
      await test.connection
        .update(peopleTable)
        .set({ endDate: dayIn(-1) })
        .where(eq(peopleTable.id, left));
      const reader = await test.signedIn(role);

      // When the role reads the allocations and the teams' months
      const { allocations } = await readAs<Allocations>(
        reader,
        "/api/allocations",
      );
      const months = await readAs<TeamMonths>(
        reader,
        `/api/feature-teams/months?from=${month(0)}&to=${month(3)}`,
      );

      // Then it is told only of the one working now, employed every month, and views no Personal data
      const people = allocations
        .filter((one) => one.featureId === featureId)
        .map(({ personId }) => personId);
      expect(people).toEqual([current]);
      expect(months.people.map(({ id }) => id)).not.toContain(starting);
      expect(months.people.map(({ id }) => id)).not.toContain(left);
      expect(months.people.filter((one) => one.outside !== undefined)).toEqual(
        [],
      );
      expect(
        await test.connection
          .select({ id: accessTable.id })
          .from(accessTable)
          .where(
            and(
              eq(accessTable.actorId, reader.id),
              eq(accessTable.action, "personal-viewed"),
            ),
          ),
      ).toEqual([]);
    },
  );

  it("sends no allocation's draft, which names who and when it is for", async () => {
    // Given an approved allocation with a draft changing it, and a draft adding another
    const featureId = await addFeature();
    const addedTo = await addFeature();
    const current = await addPerson();
    await allocated({ personId: current }, featureId);
    await changed({
      personId: current,
      featureId,
      percentage: 25,
      from: month(0),
    });
    await changed({
      personId: current,
      featureId: addedTo,
      percentage: 25,
      from: month(0),
    });
    const reader = await test.signedIn("team-member");

    // When the role reads the allocations
    const shown = await allocationOf({ personId: current }, featureId, reader);

    // Then it is shown the approved allocation alone, and an Approver its drafts
    expect(shown?.draft).toBeUndefined();
    expect(shown?.months).toEqual(
      (await allocationOf({ personId: current }, featureId, director))?.months,
    );
    expect(await allocationOf({ personId: current }, addedTo, reader)).toBe(
      undefined,
    );
    expect(
      (await allocationOf({ personId: current }, featureId, director))?.draft,
    ).toBeDefined();
  });
});

describe("a filled hire's allocations to a role without Personal data", () => {
  // A planned hire allocated to a feature of a team, and the fill of it by someone starting in two
  // months.
  async function hireFilled() {
    const featureId = await addFeature();
    const teamId = randomUUID();
    await test.connection
      .insert(featureTeams)
      .values({ id: teamId, name: unique("Fictional Team") });
    await test.connection
      .update(features)
      .set({ featureTeamId: teamId })
      .where(eq(features.id, featureId));
    const hire = await addHire();
    const starter = await addPerson({ startDate: dayIn(2) });
    await allocated({ plannedHireId: hire }, featureId);
    const fill = async () => {
      const filling = await test.request(
        (await test.signedIn("workforce-administrator")).cookie,
        "POST",
        `/api/planned-hires/${hire}/fill`,
        { by: "existing person", personId: starter },
      );
      expect(filling.statusCode, filling.body).toBe(200);
      const approving = await test.request(
        director.cookie,
        "POST",
        "/api/drafts/approval",
        { plannedHires: [hire] },
      );
      expect(approving.statusCode, approving.body).toBe(200);
    };
    return { featureId, hire, starter, fill };
  }

  // The allocation records a reader's change history holds.
  const allocationHistory = async (who: Account) =>
    (await readAs<ChangeHistory>(who, "/api/changes")).entries.flatMap(
      ({ records }) => records.filter(({ kind }) => kind === "allocation"),
    );

  it("shows the hire's allocation in its person's place until they start", async () => {
    // Given a hire allocated to a feature, and a reader without Personal data
    const { featureId, hire, starter, fill } = await hireFilled();
    const reader = await test.signedIn("team-member");
    const before = await allocationOf(
      { plannedHireId: hire },
      featureId,
      reader,
    );

    // When the hire is filled by someone yet to start
    await fill();

    // Then the reader is shown the hire's allocation as before, and a reader who sees people the person's
    expect(
      await allocationOf({ plannedHireId: hire }, featureId, reader),
    ).toEqual(before);
    expect(
      await allocationOf({ personId: starter }, featureId, reader),
    ).toBeUndefined();
    expect(
      await allocationOf({ personId: starter }, featureId, allocator),
    ).toBeDefined();
  });

  it("shows the hire's allocation unchanged though the fill adds its person's own to it", async () => {
    // Given a hire allocated to a feature, and the person filling it allocated to it too
    const { featureId, hire, starter, fill } = await hireFilled();
    await allocated({ personId: starter }, featureId, month(2));
    const reader = await test.signedIn("team-member");
    const before = await allocationOf(
      { plannedHireId: hire },
      featureId,
      reader,
    );

    // When the hire is filled
    await fill();

    // Then the reader is shown the hire's allocation as it was, identifier and all
    expect(
      await allocationOf({ plannedHireId: hire }, featureId, reader),
    ).toEqual(before);
  });

  it("keeps the hire on its team's months in its person's place until they start", async () => {
    // Given a hire allocated to a feature of a team, and a reader without Personal data
    const { hire, fill } = await hireFilled();
    const reader = await test.signedIn("team-member");
    const teamsOf = async () =>
      (
        await readAs<TeamMonths>(
          reader,
          `/api/feature-teams/months?from=${month(0)}&to=${month(3)}`,
        )
      ).hires?.find(({ id }) => id === hire)?.teams;
    const before = await teamsOf();

    // When the hire is filled by someone yet to start
    await fill();

    // Then the reader is shown the hire on the same teams in the same months
    expect(Object.keys(before ?? {})).not.toEqual([]);
    expect(await teamsOf()).toEqual(before);
  });

  it("tells nothing of the fill in the change history", async () => {
    // Given a hire allocated to a feature, and a reader without Personal data
    const { fill } = await hireFilled();
    const reader = await test.signedIn("team-member");
    const before = await allocationHistory(reader);

    // When the hire is filled by someone yet to start
    await fill();

    // Then the reader's history of allocations is as it was
    expect(await allocationHistory(reader)).toEqual(before);
  });
});

describe("exporting Capacity without Personal data", () => {
  it("is taken, and records no Personal data", async () => {
    const reader = await test.signedIn("team-member");
    const response = await test.request(reader.cookie, "POST", "/api/exports", {
      table: "allocations",
      columns: ["name", month(0)],
      details: [],
    });
    expect(response.statusCode, response.body).toBe(200);
    expect(response.json<{ recorded: boolean }>().recorded).toBe(false);
  });
});
