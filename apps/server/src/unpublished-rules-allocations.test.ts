// SPDX-License-Identifier: Apache-2.0

// Integration tests for private changes to allocations and activities: publishing checks each by its
// kind's own rules against the data as it is now, refused with the reason a fresh change gets, and a
// new allocation goes with whoever or whatever it allocates.

import { activities, allocations, people, projects } from "@fathom/db";
import { permissionSchema } from "@fathom/shared";
import { eq } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { builtInChoice, unique } from "./test-app.ts";
import {
  addActivity,
  addFeature,
  addHire,
  addPerson,
  allocator,
  change,
  changed,
  closeAllocationTests,
  dayIn,
  director,
  manager,
  month,
  projectManager,
  read,
  startAllocationTests,
  test,
} from "./test-allocations.ts";

beforeAll(startAllocationTests);

afterAll(closeAllocationTests);

const publishing = (who: { cookie: string }) =>
  test.request(who.cookie, "POST", "/api/unpublished/publish");

const errorOf = (response: { json: () => unknown }) =>
  (response.json() as { error: string }).error;

// No route ends someone's employment, or allocates someone to an activity, without approvals that
// would end the private change, so the tests change storage.
describe("publishing a private change", () => {
  it("is refused for an allocation outside the months its person now has", async () => {
    // Given a private allocation from this month, and the person's last day since set earlier
    const personId = await addPerson();
    const featureId = await addFeature();
    const drafted = await change(
      { personId, featureId, percentage: 50, from: month(0) },
      allocator,
      false,
    );
    expect(drafted.statusCode, drafted.body).toBe(200);
    await test.connection
      .update(people)
      .set({ endDate: dayIn(-3) })
      .where(eq(people.id, personId));

    const response = await publishing(allocator);

    expect(response.statusCode, response.body).toBe(409);
    expect(errorOf(response)).toMatch(
      /^An allocation to the feature .*: .* leaves in /u,
    );
    await test.request(allocator.cookie, "POST", "/api/unpublished/discard");
  });

  it("is refused for a new allocation someone else has also added since", async () => {
    // Given the same person allocated privately to the same feature by two people, one published
    const allocating = {
      personId: await addPerson(),
      featureId: await addFeature(),
      percentage: 50,
      from: month(0),
    };
    const drafted = await change(allocating, allocator, false);
    expect(drafted.statusCode, drafted.body).toBe(200);
    await changed(allocating, manager);

    const response = await publishing(allocator);

    expect(response.statusCode, response.body).toBe(409);
    expect(errorOf(response)).toMatch(
      /^The change to an allocation .* conflicts with changes made since/u,
    );
    await test.request(allocator.cookie, "POST", "/api/unpublished/discard");
  });

  it("is refused for an activity's removal once it has allocations", async () => {
    // Given a project's activity removed privately, and someone allocated to it since
    const projectId = randomUUID();
    await test.connection
      .insert(projects)
      .values({ id: projectId, name: unique("Fictional Project") });
    const [activity] = await test.connection
      .insert(activities)
      .values({
        projectId,
        name: unique("Fictional Activity"),
        statusId: await builtInChoice(
          test.connection,
          "feature-statuses",
          "in-progress",
        ),
      })
      .returning({ id: activities.id, name: activities.name });
    const removed = await test.request(
      projectManager.cookie,
      "DELETE",
      `/api/activities/${String(activity?.id)}`,
      undefined,
      { publish: false },
    );
    expect(removed.statusCode, removed.body).toBe(200);
    await test.connection.insert(allocations).values({
      id: randomUUID(),
      personId: await addPerson(),
      activityId: activity?.id,
      months: { [month(0)]: 50 },
    });

    const response = await publishing(projectManager);

    expect(response.statusCode, response.body).toBe(409);
    expect(errorOf(response)).toMatch(
      /has allocations, so it can't be removed/,
    );
  });
});

describe("a private new allocation", () => {
  const removals = {
    person: async () => {
      const personId = await addPerson();
      return {
        path: `people/${personId}`,
        drafts: { people: [personId] },
        allocating: { personId, featureId: await addFeature() },
      };
    },
    "planned hire": async () => {
      const plannedHireId = await addHire();
      return {
        path: `planned-hires/${plannedHireId}`,
        drafts: { plannedHires: [plannedHireId] },
        allocating: { plannedHireId, featureId: await addFeature() },
      };
    },
    feature: async () => {
      const featureId = await addFeature();
      return {
        path: `features/${featureId}`,
        drafts: { records: [{ type: "feature", id: featureId }] },
        allocating: { personId: await addPerson(), featureId },
      };
    },
    activity: async () => {
      const { activityId } = await addActivity();
      return {
        path: `activities/${activityId}`,
        drafts: { records: [{ type: "activity", id: activityId }] },
        allocating: { personId: await addPerson(), activityId },
      };
    },
  };

  it.each(Object.entries(removals))(
    "is discarded once its %s is removed",
    async (_kind, removal) => {
      // Given a private new allocation, and the published removal of what it allocates
      const { path, drafts, allocating } = await removal();
      const remover = await test.signedIn([...permissionSchema.options]);
      const drafted = await change(
        { ...allocating, percentage: 50, from: month(0) },
        allocator,
        false,
      );
      expect(drafted.statusCode, drafted.body).toBe(200);
      const removed = await test.request(
        remover.cookie,
        "DELETE",
        `/api/${path}`,
      );
      expect(removed.statusCode, removed.body).toBe(200);

      // When the removal is approved
      const approval = await test.request(
        director.cookie,
        "POST",
        "/api/drafts/approval",
        drafts,
      );

      // Then the allocation is gone from its maker's unpublished changes and their Allocations page
      expect(approval.statusCode, approval.body).toBe(200);
      const unpublished = await test.request(
        allocator.cookie,
        "GET",
        "/api/unpublished",
      );
      expect(unpublished.json()).toMatchObject({ changes: [] });
      expect((await read()).allocations).not.toContainEqual(
        expect.objectContaining(allocating),
      );
    },
  );
});
