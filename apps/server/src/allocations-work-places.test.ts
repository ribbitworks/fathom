// SPDX-License-Identifier: Apache-2.0

// Integration tests for where allocated work sits, against a PostgreSQL server of their own: the
// projects needing a feature or holding an activity, the cycle a feature targets and an activity's
// release, as Capacity groups the work by them.

import {
  activities,
  cyclePatterns,
  features,
  projects,
  releaseStreams,
  releases,
} from "@fathom/db";
import { eq } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { builtInChoice, unique } from "./test-app.ts";
import {
  addActivity,
  addFeature,
  addPerson,
  changed,
  closeAllocationTests,
  director,
  month,
  read,
  startAllocationTests,
  test,
} from "./test-allocations.ts";

beforeAll(startAllocationTests);
afterAll(closeAllocationTests);

const startsOn = "2027-01-01";

async function addStream(): Promise<string> {
  const streamId = randomUUID();
  await test.connection
    .insert(releaseStreams)
    .values({ id: streamId, name: unique("Fictional Stream") });
  await test.connection.insert(cyclePatterns).values({
    streamId,
    startsOn,
    length: 3,
    unit: "months",
    naming: "{YY}.{N}",
  });
  return streamId;
}

async function addProject(
  featureIds: string[],
): Promise<{ id: string; name: string; externalId: string }> {
  const id = randomUUID();
  const name = unique("Fictional Project");
  const externalId = unique("P");
  await test.connection
    .insert(projects)
    .values({ id, name, externalId, featureIds });
  return { id, name, externalId };
}

// A feature with someone allocated to it, so the allocations read lists it.
async function allocatedFeature(): Promise<string> {
  const featureId = await addFeature();
  await changed({
    personId: await addPerson(),
    featureId,
    percentage: 50,
    from: month(0),
  });
  return featureId;
}

async function allocatedActivity(activityId: string): Promise<void> {
  await changed({
    personId: await addPerson(),
    activityId,
    percentage: 50,
    from: month(0),
  });
}

describe("where allocated work sits", () => {
  it("gives a feature the projects needing it and the cycle it targets", async () => {
    const featureId = await allocatedFeature();
    const streamId = await addStream();
    await test.connection
      .update(features)
      .set({ targetStreamId: streamId, targetCycle: startsOn })
      .where(eq(features.id, featureId));
    const first = await addProject([featureId]);
    const second = await addProject([featureId]);
    const unrelated = await addProject([]);
    const answer = await read();
    const feature = answer.features.find(({ id }) => id === featureId);
    expect(feature?.target).toEqual({ streamId, startsOn });
    expect(feature?.projectIds).toEqual(
      expect.arrayContaining([first.id, second.id]),
    );
    expect(feature?.projectIds).toHaveLength(2);
    expect(answer.projects).toEqual(expect.arrayContaining([first, second]));
    expect(answer.projects?.map(({ id }) => id)).not.toContain(unrelated.id);
  });

  it("gives a feature in Later no target, and one no project needs no projects", async () => {
    const featureId = await allocatedFeature();
    const feature = (await read()).features.find(({ id }) => id === featureId);
    expect(feature?.target).toBeNull();
    expect(feature?.projectIds).toEqual([]);
  });

  it("gives an activity its project, or its release", async () => {
    const { activityId, projectId, project } = await addActivity();
    await allocatedActivity(activityId);
    const streamId = await addStream();
    const releaseId = randomUUID();
    await test.connection.insert(releases).values({
      id: releaseId,
      streamId,
      name: unique("Fictional Release"),
      firstCycle: startsOn,
      lastCycle: startsOn,
    });
    const [released] = await test.connection
      .insert(activities)
      .values({
        releaseId,
        name: "Fictional Release Activity",
        statusId: await builtInChoice(
          test.connection,
          "feature-statuses",
          "in-progress",
        ),
      })
      .returning({ id: activities.id });
    const releasedId = String(released?.id);
    await allocatedActivity(releasedId);
    const answer = await read();
    expect(
      answer.activities.find(({ id }) => id === activityId)?.projectIds,
    ).toEqual([projectId]);
    expect(answer.activities.find(({ id }) => id === releasedId)).toEqual(
      expect.objectContaining({ releaseId }),
    );
    expect(answer.projects).toEqual(
      expect.arrayContaining([
        { id: projectId, name: project, externalId: null },
      ]),
    );
  });

  it("names no project to a reader who doesn't read projects", async () => {
    const featureId = await allocatedFeature();
    const { activityId } = await addActivity();
    await allocatedActivity(activityId);
    await addProject([featureId]);
    const reader = await test.signedIn([
      "allocations:view",
      "personal:view",
      "features:view",
    ]);
    const answer = await read(reader);
    expect(answer.projects).toBeUndefined();
    expect(
      answer.features.find(({ id }) => id === featureId),
    ).not.toHaveProperty("projectIds");
    expect(
      answer.activities.find(({ id }) => id === activityId),
    ).not.toHaveProperty("projectIds");
  });

  it("places a feature as drafts make it, as live and with rejected drafts taken back", async () => {
    const featureId = await allocatedFeature();
    const drafted = await addProject([]);
    const removed = await addProject([featureId]);
    const asked = await test.request(
      director.cookie,
      "PUT",
      `/api/features/${featureId}/projects-and-proposals`,
      { projectIds: [drafted.id, removed.id] },
    );
    expect(asked.statusCode, asked.body).toBe(200);
    const removal = await test.request(
      director.cookie,
      "DELETE",
      `/api/projects/${removed.id}`,
    );
    expect(removal.statusCode, removal.body).toBe(200);
    const placed = async () =>
      (await read(director)).features.find(({ id }) => id === featureId);

    expect(await placed()).toMatchObject({
      projectIds: [drafted.id],
      places: {
        live: { projectIds: [removed.id] },
        applied: { projectIds: [drafted.id] },
      },
    });
    const rejected = await test.request(
      director.cookie,
      "POST",
      "/api/drafts/rejection",
      {
        records: [{ type: "project", id: drafted.id }],
        reason: "Fictional reason",
      },
    );
    expect(rejected.statusCode, rejected.body).toBe(200);
    const afterRejection = await read(director);
    expect(
      afterRejection.features.find(({ id }) => id === featureId),
    ).toMatchObject({
      projectIds: [drafted.id],
      places: {
        live: { projectIds: [removed.id] },
        applied: { projectIds: [] },
      },
    });
    expect(afterRejection.projects?.map(({ id }) => id)).toEqual(
      expect.arrayContaining([drafted.id, removed.id]),
    );
  });
});
