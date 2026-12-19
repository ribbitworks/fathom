// SPDX-License-Identifier: Apache-2.0

// Integration tests for reading allocations, against a PostgreSQL server of their own: each
// allocation as each reader may see it, and a feature's staffing on the plan.

import {
  accessHistory,
  activities,
  featureTeams,
  features,
  planningSettings,
} from "@fathom/db";
import { allocationHours, type ProjectPlan } from "@fathom/shared";
import { and, eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  addingOne,
  generalReader,
  rejectedInPlace,
  unique,
} from "./test-app.ts";
import {
  test,
  type Account,
  allocator,
  manager,
  projectManager,
  viewer,
  month,
  dayIn,
  addPerson,
  addFeature,
  addActivity,
  activityAllocation,
  director,
  nameOfFeature,
  change,
  changed,
  read,
  allocationOf,
  decide,
  startAllocationTests,
  closeAllocationTests,
} from "./test-allocations.ts";

beforeAll(startAllocationTests);

afterAll(closeAllocationTests);

describe("reading", () => {
  it("names each feature allocated, with its status's meaning", async () => {
    const personId = await addPerson();
    const possible = await addFeature("possible");
    await changed({
      personId,
      featureId: possible,
      percentage: 25,
      from: month(0),
    });
    const { features: named } = await read(viewer);
    expect(named.find(({ id }) => id === possible)?.meaning).toBe("possible");
  });

  it("names a feature as its draft renames it, with its live name and the rename's state", async () => {
    // Given a feature someone is allocated to, whose rename was rejected where it stands
    const personId = await addPerson();
    const featureId = await addFeature();
    await changed({ personId, featureId, percentage: 50, from: month(0) });
    const live = await nameOfFeature(featureId);
    const renamed = unique("Fictional Renamed");
    const drafted = await test.request(
      director.cookie,
      "PUT",
      `/api/features/${featureId}`,
      { name: renamed },
    );
    expect(drafted.statusCode, drafted.body).toBe(200);
    await rejectedInPlace(
      test,
      { type: "feature", id: featureId },
      "Fictional reason",
    );

    // When the allocations are read
    const { features: named } = await read(viewer);

    // Then the feature is named as drafted, with its live name and the rejection beside it
    expect(named.find(({ id }) => id === featureId)).toMatchObject({
      name: renamed,
      rename: {
        action: "changed",
        changed: ["name"],
        live: { name: live },
        state: "rejected",
        reason: "Fictional reason",
      },
    });
  });

  it("marks the reader's own rename, not yet published, as unpublished", async () => {
    const personId = await addPerson();
    const featureId = await addFeature();
    await changed({ personId, featureId, percentage: 50, from: month(0) });
    const drafted = await test.request(
      director.cookie,
      "PUT",
      `/api/features/${featureId}`,
      { name: unique("Fictional Renamed") },
      { publish: false },
    );
    expect(drafted.statusCode, drafted.body).toBe(200);

    const { features: named } = await read(director);

    expect(named.find(({ id }) => id === featureId)?.rename).toMatchObject({
      state: "waiting",
      unpublished: true,
    });
  });

  it("names an activity as its draft renames it, with its live name", async () => {
    // Given an activity someone is allocated to, drafted to be renamed
    const { activityId } = await activityAllocation();
    const projectId = String(
      (
        await test.connection
          .select({ projectId: activities.projectId })
          .from(activities)
          .where(eq(activities.id, activityId))
      )[0]?.projectId,
    );
    const renamed = unique("Fictional Renamed");
    const drafted = await test.request(
      director.cookie,
      "PUT",
      `/api/activities/${activityId}`,
      { name: renamed, projectId, releaseId: null },
    );
    expect(drafted.statusCode, drafted.body).toBe(200);

    // When the allocations are read
    const { activities: named } = await read(director);

    // Then the activity is named as drafted, with its live name beside it
    expect(named.find(({ id }) => id === activityId)).toMatchObject({
      name: renamed,
      rename: { live: { name: "Fictional Activity" }, state: "waiting" },
    });
  });

  it("gives a feature no rename while its draft keeps its name", async () => {
    const personId = await addPerson();
    const featureId = await addFeature();
    await changed({ personId, featureId, percentage: 50, from: month(0) });

    const { features: named } = await read(viewer);

    expect(named.find(({ id }) => id === featureId)?.rename).toBeUndefined();
  });

  // The planning settings as approved, which the hours are worked out from.
  async function settings() {
    const [row] = await test.connection.select().from(planningSettings);
    return row as NonNullable<typeof row>;
  }

  // An effort with no span, as for work with no dates.
  const noSpan = { firstMonth: null, lastMonth: null, ends: null, team: null };

  // A reader who sees the planning settings.
  const settingsReader = () =>
    test.signedIn([...generalReader, "personal:view", "configuration:view"]);

  it("gives a reader who sees the planning settings each feature's estimate and the hours it needs with the buffer, its Needed by being no end", async () => {
    const personId = await addPerson();
    const featureId = await addFeature();
    await test.connection
      .update(features)
      .set({ estimateHours: 50, neededBy: month(3) })
      .where(eq(features.id, featureId));
    await changed({ personId, featureId, percentage: 50, from: month(0) });
    const { features: named } = await read(await settingsReader());
    const { bufferPercent } = await settings();
    expect(named.find(({ id }) => id === featureId)?.effort).toEqual({
      live: {
        estimate: 50,
        needed: 50 + (50 * bufferPercent) / 100,
        ...noSpan,
      },
    });
  });

  it("gives the estimate and hours as a waiting draft makes them, beside the approved ones", async () => {
    const personId = await addPerson();
    const featureId = await addFeature();
    await changed({ personId, featureId, percentage: 50, from: month(0) });
    const editor = await test.signedIn([
      ...generalReader,
      "personal:view",
      "configuration:view",
      "features:edit",
    ]);
    const [feature] = await test.connection
      .select({ name: features.name })
      .from(features)
      .where(eq(features.id, featureId));
    const drafting = await test.request(
      editor.cookie,
      "PUT",
      `/api/features/${featureId}`,
      { name: feature?.name, estimateHours: 80 },
    );
    expect(drafting.statusCode).toBe(200);
    const { features: named } = await read(editor);
    const { bufferPercent } = await settings();
    expect(named.find(({ id }) => id === featureId)?.effort).toEqual({
      live: { estimate: null, needed: null, ...noSpan },
      drafted: {
        estimate: 80,
        needed: 80 + (80 * bufferPercent) / 100,
        ...noSpan,
      },
    });
  });

  it("gives each activity its estimate and the hours it needs, as a feature's", async () => {
    const { activityId } = await activityAllocation();
    await test.connection
      .update(activities)
      .set({ estimateHours: 40 })
      .where(eq(activities.id, activityId));
    const { activities: named } = await read(await settingsReader());
    const { bufferPercent } = await settings();
    expect(named.find(({ id }) => id === activityId)?.effort).toEqual({
      live: {
        estimate: 40,
        needed: 40 + (40 * bufferPercent) / 100,
        ...noSpan,
      },
    });
  });

  it("gives an activity its span, from its Start to its Needed by, and its team size over it", async () => {
    const { activityId } = await activityAllocation();
    await test.connection
      .update(activities)
      .set({ estimateHours: 1024, startMonth: month(0), neededBy: month(3) })
      .where(eq(activities.id, activityId));
    const answer = await read(await settingsReader());
    const shown = await settings();
    const needed = 1024 + (1024 * shown.bufferPercent) / 100;
    expect(
      answer.activities.find(({ id }) => id === activityId)?.effort,
    ).toMatchObject({
      live: {
        firstMonth: month(0),
        lastMonth: month(3),
        ends: { start: { field: "startMonth" }, end: { field: "neededBy" } },
        team: {
          months: 4,
          people: Math.round((needed / (4 * allocationHours(shown))) * 10) / 10,
        },
      },
    });
    expect(answer.monthHours).toBe(allocationHours(shown));
  });

  it("gives a reader who sees the planning settings each allocation's hours, a new starter's at full output, and the Default buffer", async () => {
    const personId = await addPerson({ startDate: dayIn(-1) });
    const featureId = await addFeature();
    await changed({ personId, featureId, percentage: 50, from: month(0) });
    const answer = await read(await settingsReader());
    const allocated = answer.allocations.find(
      (one) => one.personId === personId,
    );
    const shown = await settings();
    expect(allocated?.hours).toEqual(allocationHours(shown));
    expect(answer.bufferPercent).toBe(shown.bufferPercent);
  });

  it("gives a reader who doesn't see the planning settings no hours and no effort, which tell them", async () => {
    const personId = await addPerson();
    const featureId = await addFeature();
    await changed({ personId, featureId, percentage: 50, from: month(0) });
    const answer = await read(viewer);
    expect([
      answer.allocations.find((one) => one.personId === personId)?.hours,
      answer.features.find(({ id }) => id === featureId)?.effort,
      answer.bufferPercent,
      answer.monthHours,
    ]).toEqual([undefined, undefined, undefined, undefined]);
  });

  it("reads allocations to activities beside a feature's, naming each activity with its project", async () => {
    const { personId, id, activityId, project, projectId } =
      await activityAllocation();
    const featureId = await addFeature();
    await changed({ personId, featureId, percentage: 50, from: month(0) });
    const { allocations: all, activities: named } = await read();
    const allocated = all.filter((one) => one.personId === personId);
    expect(
      allocated.map((one) => [one.id === id, one.featureId, one.activityId]),
    ).toEqual(
      expect.arrayContaining([
        [true, null, activityId],
        [false, featureId, null],
      ]),
    );
    expect(named.find((one) => one.id === activityId)).toEqual({
      id: activityId,
      name: "Fictional Activity",
      owner: project,
      meaning: "in-progress",
      colour: null,
      teamId: null,
      projectIds: [projectId],
    });
  });

  it("names an activity's project as it is live beside the drafted name, to those who read projects", async () => {
    const { activityId, project } = await activityAllocation();
    const [owned] = await test.connection
      .select({ projectId: activities.projectId })
      .from(activities)
      .where(eq(activities.id, activityId));
    const renamed = unique("Fictional Renamed");
    const featuresAlone = await test.signedIn([
      ...generalReader.filter((permission) => permission !== "plan:view"),
      "personal:view",
    ]);
    const response = await test.request(
      projectManager.cookie,
      "PUT",
      `/api/projects/${String(owned?.projectId)}`,
      { name: renamed },
    );
    expect(response.statusCode, response.body).toBe(200);

    const named = (await read()).activities.find(({ id }) => id === activityId);

    expect(named).toMatchObject({
      owner: renamed,
      owners: { live: project, applied: renamed },
    });
    expect(JSON.stringify(await read(featuresAlone))).not.toContain(project);
  });

  // A feature of a teal team, and one of no team, each allocated.
  async function tealAndTeamless(): Promise<[string, string]> {
    const personId = await addPerson();
    const [team] = await test.connection
      .insert(featureTeams)
      .values({ name: unique("Fictional Team"), colour: "teal" })
      .returning({ id: featureTeams.id });
    const teamed = await addFeature();
    await test.connection
      .update(features)
      .set({ featureTeamId: team?.id })
      .where(eq(features.id, teamed));
    const teamless = await addFeature();
    for (const featureId of [teamed, teamless]) {
      await changed({ personId, featureId, percentage: 50, from: month(0) });
    }
    return [teamed, teamless];
  }

  const coloursFor = async (
    who: Awaited<ReturnType<typeof test.signedIn>>,
    ids: readonly string[],
  ) => {
    const { features: named } = await read(who);
    return ids.map((id) => named.find((feature) => feature.id === id)?.colour);
  };

  it("gives each feature its feature team's colour, to a role that sees feature teams", async () => {
    const ids = await tealAndTeamless();
    expect(await coloursFor(viewer, ids)).toEqual(["teal", null]);
  });

  it("gives no feature a colour for a role that doesn't see feature teams", async () => {
    // Given a role that reads allocations, Personal details and features, but not feature teams
    const ids = await tealAndTeamless();
    const noTeams = await test.signedIn([
      "allocations:view",
      "personal:view",
      "features:view",
    ]);

    // Then neither feature has a colour
    expect(await coloursFor(noTeams, ids)).toEqual([null, null]);
  });

  it("lists every feature, allocated or not, each with its feature team, to a role that sees feature teams", async () => {
    const [teamed, teamless] = await tealAndTeamless();
    const nobodyOn = await addFeature();
    const teamOf = new Map(
      (await read(viewer)).features.map(({ id, teamId }) => [id, teamId]),
    );
    const [team] = await test.connection
      .select({ id: features.featureTeamId })
      .from(features)
      .where(eq(features.id, teamed));

    expect([
      teamOf.get(teamed),
      teamOf.get(teamless),
      teamOf.has(nobodyOn),
    ]).toEqual([team?.id, null, true]);
  });

  it("gives no feature or activity its team for a role that doesn't see feature teams", async () => {
    const [teamed] = await tealAndTeamless();
    const noTeams = await test.signedIn([
      "allocations:view",
      "personal:view",
      "features:view",
    ]);
    const { activityId } = await activityAllocation();
    const { features: named, activities: listed } = await read(noTeams);

    expect(named.find(({ id }) => id === teamed)).not.toHaveProperty("teamId");
    expect(listed.find(({ id }) => id === activityId)).not.toHaveProperty(
      "teamId",
    );
  });

  it("lists only the work some allocation names to a role that doesn't read features or activities", async () => {
    const nobodyOn = await addFeature();
    const { activityId: allocated } = await activityAllocation();
    const { activityId: idle } = await addActivity();
    const noWork = await test.signedIn([
      "allocations:view",
      "people:view",
      "personal:view",
      "feature-teams:view",
    ]);
    const { features: named, activities: listed } = await read(noWork);

    expect([
      named.some(({ id }) => id === nobodyOn),
      listed.some(({ id }) => id === idle),
      listed.some(({ id }) => id === allocated),
    ]).toEqual([false, false, true]);
  });

  it("leaves out a feature only drafted to be added, which isn't on the plan yet", async () => {
    const name = unique("Fictional Feature");
    const drafted = await test.request(
      director.cookie,
      "POST",
      "/api/features",
      addingOne({ name }),
    );
    expect(drafted.statusCode, drafted.body).toBe(201);

    const { features: named } = await read(director);

    expect(named.some((feature) => feature.name === name)).toBe(false);
  });

  it("gives a feature its own colour over its team's, whether or not the role sees feature teams", async () => {
    const ids = await tealAndTeamless();
    for (const [id, colour] of [
      [ids[0], "grape"],
      [ids[1], "lime"],
    ] as const) {
      await test.connection
        .update(features)
        .set({ colour })
        .where(eq(features.id, id));
    }
    const noTeams = await test.signedIn([
      "allocations:view",
      "personal:view",
      "features:view",
    ]);
    expect(await coloursFor(viewer, ids)).toEqual(["grape", "lime"]);
    expect(await coloursFor(noTeams, ids)).toEqual(["grape", "lime"]);
  });

  it("shows someone who has not started, recording a view of Personal details", async () => {
    const personId = await addPerson({ startDate: dayIn(2) });
    const featureId = await addFeature();
    await changed(
      { personId, featureId, percentage: 50, from: month(2) },
      manager,
    );
    expect(await allocationOf({ personId }, featureId, manager)).toBeDefined();
    expect(
      await test.connection
        .select({ id: accessHistory.id })
        .from(accessHistory)
        .where(
          and(
            eq(accessHistory.actorId, manager.id),
            eq(accessHistory.action, "personal-viewed"),
          ),
        ),
    ).not.toEqual([]);
  });
});

describe("a feature's staffing on the plan", () => {
  // Seen by everyone who sees features, though the allocations themselves aren't.
  const staffingOf = async (
    featureId: string,
    who: Account,
  ): Promise<[boolean, boolean]> => {
    const response = await test.request(who.cookie, "GET", "/api/projects");
    expect(response.statusCode).toBe(200);
    const feature = response
      .json<ProjectPlan>()
      .features.find(({ id }) => id === featureId);
    return [Boolean(feature?.staffed), Boolean(feature?.staffedLive)];
  };

  it("is not staffed with no allocation, to a role that doesn't see allocations", async () => {
    const featureLead = await test.signedIn("feature-lead");
    const featureId = await addFeature();
    expect(await staffingOf(featureId, featureLead)).toEqual([false, false]);
  });

  it("is staffed as drafted while an allocation's draft waits, and live once approved", async () => {
    const featureLead = await test.signedIn("feature-lead");
    const personId = await addPerson();
    const featureId = await addFeature();
    await changed({ personId, featureId, percentage: 50, from: month(0) });
    expect(await staffingOf(featureId, featureLead)).toEqual([true, false]);
    const id = String((await allocationOf({ personId }, featureId))?.id);
    expect((await decide(projectManager, "approval", [id])).statusCode).toBe(
      200,
    );
    expect(await staffingOf(featureId, featureLead)).toEqual([true, true]);
  });

  it("is staffed only to its maker while the change is unpublished", async () => {
    const featureLead = await test.signedIn("feature-lead");
    const personId = await addPerson();
    const featureId = await addFeature();
    const response = await change(
      { personId, featureId, percentage: 50, from: month(0) },
      allocator,
      false,
    );
    expect(response.statusCode).toBe(200);
    expect(await staffingOf(featureId, allocator)).toEqual([true, false]);
    expect(await staffingOf(featureId, featureLead)).toEqual([false, false]);
  });

  const staffedDraftsOf = async (featureId: string, who: Account) => {
    const response = await test.request(who.cookie, "GET", "/api/projects");
    return response
      .json<ProjectPlan>()
      .features.find(({ id }) => id === featureId)?.staffedDrafts;
  };

  it("marks staffing a waiting allocation changes, telling only how the draft stands", async () => {
    // Given an allocation's draft waiting, which staffs a feature
    const featureLead = await test.signedIn("feature-lead");
    const personId = await addPerson();
    const featureId = await addFeature();
    await changed({ personId, featureId, percentage: 50, from: month(0) });

    // When a role that doesn't see allocations reads the plan
    const marks = await staffedDraftsOf(featureId, featureLead);

    // Then its staffing has the draft's mark, and nothing of whose allocation it is
    expect(marks).toEqual([{ state: "waiting" }]);
  });

  it("marks staffing as private only to the maker of a change not yet published", async () => {
    const featureLead = await test.signedIn("feature-lead");
    const personId = await addPerson();
    const featureId = await addFeature();
    const response = await change(
      { personId, featureId, percentage: 50, from: month(0) },
      allocator,
      false,
    );
    expect(response.statusCode).toBe(200);

    expect(await staffedDraftsOf(featureId, allocator)).toEqual([
      { state: "waiting", unpublished: true },
    ]);
    expect(await staffedDraftsOf(featureId, featureLead)).toBeUndefined();
  });

  it("tells each mark once, however many allocations' drafts staff the feature", async () => {
    const featureLead = await test.signedIn("feature-lead");
    const featureId = await addFeature();
    for (const personId of [await addPerson(), await addPerson()]) {
      await changed({ personId, featureId, percentage: 50, from: month(0) });
    }

    expect(await staffedDraftsOf(featureId, featureLead)).toEqual([
      { state: "waiting" },
    ]);
  });

  it("marks nothing once the allocation is approved", async () => {
    const featureLead = await test.signedIn("feature-lead");
    const personId = await addPerson();
    const featureId = await addFeature();
    await changed({ personId, featureId, percentage: 50, from: month(0) });
    const id = String((await allocationOf({ personId }, featureId))?.id);
    expect((await decide(projectManager, "approval", [id])).statusCode).toBe(
      200,
    );

    expect(await staffedDraftsOf(featureId, featureLead)).toBeUndefined();
  });

  it("is not staffed by an allocation drafted to stop from its first month", async () => {
    const featureLead = await test.signedIn("feature-lead");
    const personId = await addPerson();
    const featureId = await addFeature();
    await changed({ personId, featureId, percentage: 50, from: month(0) });
    await changed({ personId, featureId, percentage: null, from: month(0) });
    expect(await staffingOf(featureId, featureLead)).toEqual([false, false]);
  });
});
