// SPDX-License-Identifier: Apache-2.0

// Tests for the choices the plan's records draw on, against a PostgreSQL server of their own.

import { people } from "@fathom/db";
import {
  type PlanChoices,
  type PlanningSettings,
  roleSchema,
  startingRoles,
  withImplied,
} from "@fathom/shared";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  addPerson,
  approver,
  closeProjectTests,
  startProjectTests,
  test,
  viewer,
} from "./test-projects.ts";

beforeAll(startProjectTests);
afterAll(closeProjectTests);

describe("choices", () => {
  it("give those who see the plan owners by name alone, those who have left retired, proposal statuses, and features' priorities, sizes and risks", async () => {
    const current = await addPerson();
    const left = await addPerson();
    await test.connection
      .update(people)
      .set({ startDate: "2001-01-01", endDate: "2001-12-31" })
      .where(eq(people.id, left));
    const response = await test.request(
      approver.cookie,
      "GET",
      "/api/projects/choices",
    );
    expect(response.statusCode).toBe(200);
    const choices = response.json<PlanChoices>();
    expect(Object.keys(choices).sort()).toEqual([
      "featureStatuses",
      "featureTeams",
      "owners",
      "priorities",
      "risks",
      "sizes",
      "statuses",
      "teamSize",
    ]);
    for (const choice of [
      ...choices.owners,
      ...choices.statuses,
      ...choices.priorities,
      ...choices.risks,
    ]) {
      expect(Object.keys(choice).sort()).toEqual(["id", "name", "retired"]);
    }
    for (const size of choices.sizes) {
      expect(Object.keys(size).sort()).toEqual([
        "id",
        "name",
        "retired",
        "weight",
      ]);
    }
    const [person] = await test.connection
      .select({ name: people.preferredName })
      .from(people)
      .where(eq(people.id, current));
    expect(choices.owners).toContainEqual({
      id: current,
      name: String(person?.name),
      retired: false,
    });
    expect(choices.owners.find(({ id }) => id === left)?.retired).toBe(true);
    expect(choices.statuses.map(({ name }) => name).slice(0, 4)).toEqual([
      "Open",
      "Won",
      "Lost",
      "Withdrawn",
    ]);
  });

  it("give what a team size is worked out from only to those who see the planning settings", async () => {
    const choicesOf = async (cookie: string) =>
      (
        await test.request(cookie, "GET", "/api/projects/choices")
      ).json<PlanChoices>();
    const settings = (
      await test.request(approver.cookie, "GET", "/api/planning-settings")
    ).json<PlanningSettings>();
    expect((await choicesOf(approver.cookie)).teamSize).toEqual({
      hoursPerDay: settings.hoursPerDay,
      daysPerMonth: settings.daysPerMonth,
      focusPercent: settings.focusPercent,
      bufferPercent: settings.bufferPercent,
      workingDays: settings.workingDays,
    });
    expect(await choicesOf(viewer.cookie)).not.toHaveProperty("teamSize");
  });

  it.each(roleSchema.options)(
    "gives a %s what a team size is worked out from only if it sees the planning settings",
    async (role) => {
      // The role is always one of the starting roles.
      // eslint-disable-next-line security/detect-object-injection
      const granted = withImplied(startingRoles[role].permissions);
      const { cookie } = await test.signedIn(role);
      const response = await test.request(
        cookie,
        "GET",
        "/api/projects/choices",
      );
      const sent =
        response.statusCode === 200 &&
        "teamSize" in response.json<PlanChoices>();
      expect(sent).toBe(granted.includes("configuration:view"));
    },
  );
});
