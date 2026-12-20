// SPDX-License-Identifier: Apache-2.0

// Integration tests for drafting allocations, against a PostgreSQL server of their own: changing one
// as a draft from a month, the people, planned hires and features that can be allocated and when,
// unpublished changes, and someone's employment dates.

import { features, people, users } from "@fathom/db";
import { eq } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import { type ChangeHistory, monthInWords } from "@fathom/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { errorOf, unique } from "./test-app.ts";
import {
  test,
  manager,
  director,
  month,
  dayIn,
  addPerson,
  addHire,
  addFeature,
  addActivity,
  change,
  changed,
  read,
  allocationOf,
  approved,
  liveAllocation,
  startAllocationTests,
  closeAllocationTests,
} from "./test-allocations.ts";

beforeAll(startAllocationTests);

afterAll(closeAllocationTests);

describe("allocating", () => {
  it("refuses in words to stop an allocation that was never made", async () => {
    const personId = await addPerson();
    const featureId = await addFeature();

    const response = await change({
      personId,
      featureId,
      percentage: null,
      from: month(0),
    });

    expect(response.statusCode).toBe(400);
    expect(response.json()).toEqual({
      worded: true,
      error: "There is no allocation to stop on that feature.",
    });
  });

  it("holds clearing a new allocation someone else submitted, leaving it waiting", async () => {
    // Given a new allocation one account submitted
    const personId = await addPerson();
    const featureId = await addFeature();
    const allocation = { personId, featureId, from: month(0) };
    await changed({ ...allocation, percentage: 50 });

    // When another clears it and submits
    const cleared = await change({ ...allocation, percentage: null }, manager);
    expect(cleared.statusCode, cleared.body).toBe(200);

    // Then it still waits
    expect((await allocationOf({ personId }, featureId))?.draft).toMatchObject({
      action: "created",
      state: "waiting",
    });
    await test.request(manager.cookie, "POST", "/api/unpublished/discard");
  });

  it("shows whoever clears a new allocation someone else submitted what their change takes back", async () => {
    // Given a new allocation one account submitted, and another who cleared it privately
    const personId = await addPerson();
    const featureId = await addFeature();
    const allocation = { personId, featureId, from: month(0) };
    await changed({ ...allocation, percentage: 50 });
    await change({ ...allocation, percentage: null }, director, false);

    // Then they see it beside the waiting one, and everyone else sees only that
    const seen = await allocationOf({ personId }, featureId, director);
    expect(seen).toMatchObject({
      months: {},
      draft: {
        action: "changed",
        months: {},
        unpublished: true,
        takesBack: true,
        shared: {
          action: "created",
          state: "waiting",
          fields: { months: { [month(0)]: 50 } },
        },
      },
    });
    const others = await allocationOf({ personId }, featureId);
    expect(others?.draft?.action).toBe("created");
    expect(others?.draft).not.toHaveProperty("shared");
    await test.request(director.cookie, "POST", "/api/unpublished/discard");
  });

  it("changes the same allocation where whoever cleared one someone else submitted allocates it again", async () => {
    // Given a new allocation one account submitted, and another who cleared it privately
    const personId = await addPerson();
    const featureId = await addFeature();
    const allocation = { personId, featureId, from: month(0) };
    await changed({ ...allocation, percentage: 50 });
    const waiting = await allocationOf({ personId }, featureId);
    await change({ ...allocation, percentage: null }, director, false);

    // When they allocate them to the same work again
    await change({ ...allocation, percentage: 25 }, director, false);

    // Then it's that allocation, changed
    const seen = await allocationOf({ personId }, featureId, director);
    expect(seen).toMatchObject({
      id: waiting?.id,
      draft: {
        months: { [month(0)]: 25 },
        shared: { fields: { months: { [month(0)]: 50 } } },
      },
    });

    // And allocated as it was submitted, no change of theirs is left
    await change({ ...allocation, percentage: 50 }, director, false);
    const same = await allocationOf({ personId }, featureId, director);
    expect(same?.id).toBe(waiting?.id);
    expect(same?.draft).not.toHaveProperty("shared");
    await test.request(director.cookie, "POST", "/api/unpublished/discard");
  });

  it("refuses in words to clear a new allocation someone else submitted twice", async () => {
    const personId = await addPerson();
    const featureId = await addFeature();
    const allocation = { personId, featureId, from: month(0) };
    await changed({ ...allocation, percentage: 50 });
    await change({ ...allocation, percentage: null }, director, false);

    const again = await change(
      { ...allocation, percentage: null },
      director,
      false,
    );

    expect([again.statusCode, again.json()]).toEqual([
      400,
      {
        worded: true,
        error: "There is no allocation to stop on that feature.",
      },
    ]);
    await test.request(director.cookie, "POST", "/api/unpublished/discard");
  });

  it("shows whoever sets an allocation's months back what their change takes back", async () => {
    const { personId, featureId } = await liveAllocation();
    const allocation = { personId, featureId, from: month(0) };
    await changed({ ...allocation, percentage: 25 });
    await change({ ...allocation, percentage: 50 }, director, false);

    const seen = await allocationOf({ personId }, featureId, director);
    expect(seen?.draft).toMatchObject({
      action: "changed",
      months: { [month(0)]: 50 },
      takesBack: true,
      shared: { action: "changed", fields: { months: { [month(0)]: 25 } } },
    });
    await test.request(director.cookie, "POST", "/api/unpublished/discard");
  });

  it("holds clearing a new allocation someone else submitted, though its person is removed too", async () => {
    // Given a new allocation one account submitted, and another who cleared it
    const personId = await addPerson();
    const featureId = await addFeature();
    const allocation = { personId, featureId, from: month(0) };
    await changed({ ...allocation, percentage: 50 });
    await change({ ...allocation, percentage: null }, director, false);

    // When they remove the person as well, and submit both
    const removed = await test.request(
      director.cookie,
      "DELETE",
      `/api/people/${personId}`,
    );
    expect(removed.statusCode, removed.body).toBe(200);

    // Then the allocation still waits
    expect((await allocationOf({ personId }, featureId))?.draft).toMatchObject({
      action: "created",
      state: "waiting",
    });
    await test.request(director.cookie, "POST", "/api/unpublished/discard");
  });

  it("saves a range as a draft of its first month and the month it stops, live once approved", async () => {
    const personId = await addPerson();
    const featureId = await addFeature();
    await changed({
      personId,
      featureId,
      percentage: 50,
      from: month(1),
      to: month(3),
    });
    const drafted = await allocationOf({ personId }, featureId);
    expect(drafted?.months).toEqual({});
    expect(drafted?.draft).toMatchObject({
      action: "created",
      state: "waiting",
      months: { [month(1)]: 50, [month(4)]: null },
    });
    await approved(String(drafted?.id));
    const live = await allocationOf({ personId }, featureId);
    expect(live?.months).toEqual({ [month(1)]: 50, [month(4)]: null });
    expect(live?.draft).toBeUndefined();
  });

  it("keeps the months around one month changed within a range, in the allocation's one draft", async () => {
    const { personId, featureId, id } = await liveAllocation({
      from: 0,
      to: 5,
    });
    await changed({
      personId,
      featureId,
      percentage: 100,
      from: month(2),
      to: month(2),
    });
    await changed({
      personId,
      featureId,
      percentage: 25,
      from: month(4),
      to: month(4),
    });
    const allocations = (await read()).allocations.filter(
      (allocation) =>
        allocation.personId === personId && allocation.featureId === featureId,
    );
    expect(allocations.map((allocation) => allocation.id)).toEqual([id]);
    expect(allocations[0]?.draft).toMatchObject({
      action: "changed",
      months: {
        [month(0)]: 50,
        [month(2)]: 100,
        [month(3)]: 50,
        [month(4)]: 25,
        [month(5)]: 50,
        [month(6)]: null,
      },
    });
  });

  it("drafts removing an allocation a change leaves with no months, which can be allocated again", async () => {
    const { personId, featureId, id } = await liveAllocation({
      from: 0,
      to: 1,
    });
    const stop = {
      personId,
      featureId,
      percentage: null,
      from: month(0),
      to: month(1),
    };
    await changed(stop);
    expect((await allocationOf({ personId }, featureId))?.draft?.action).toBe(
      "deleted",
    );
    await changed({ ...stop, percentage: 75 });
    expect((await allocationOf({ personId }, featureId))?.draft).toMatchObject({
      action: "changed",
      months: { [month(0)]: 75, [month(2)]: null },
    });
    await changed(stop);
    await approved(id);
    expect(await allocationOf({ personId }, featureId)).toBeUndefined();
  });

  it("takes away an allocation only drafted to be added once a change leaves it no months", async () => {
    const personId = await addPerson();
    const featureId = await addFeature();
    await changed({ personId, featureId, percentage: 50, from: month(0) });
    await changed({ personId, featureId, percentage: null, from: month(0) });
    expect(await allocationOf({ personId }, featureId)).toBeUndefined();
  });

  it("allocates a planned hire from the month it is expected", async () => {
    const plannedHireId = await addHire({ targetDate: dayIn(2) });
    const featureId = await addFeature();
    const early = await change({
      plannedHireId,
      featureId,
      percentage: 100,
      from: month(1),
    });
    expect(early.statusCode).toBe(400);
    expect(errorOf(early)).toMatch(/^.+ is expected in /u);
    expect(errorOf(early).endsWith(` in ${monthInWords(month(2))}`)).toBe(true);
    await changed({
      plannedHireId,
      featureId,
      percentage: 100,
      from: month(2),
    });
    expect(
      (await allocationOf({ plannedHireId }, featureId))?.draft?.months,
    ).toEqual({ [month(2)]: 100 });
  });

  it("expects a planned hire with no target date from the current month", async () => {
    const plannedHireId = await addHire();
    const featureId = await addFeature();
    const early = await change({
      plannedHireId,
      featureId,
      percentage: 100,
      from: month(-1),
    });
    expect(early.statusCode).toBe(400);
    await changed({
      plannedHireId,
      featureId,
      percentage: 100,
      from: month(0),
    });
  });

  it("refuses a planned hire that has been filled", async () => {
    const plannedHireId = await addHire({ filledBy: await addPerson() });
    const response = await change({
      plannedHireId,
      featureId: await addFeature(),
      percentage: 50,
      from: month(0),
    });
    expect(response.statusCode).toBe(409);
    expect(errorOf(response)).toBe("This planned hire can't be allocated yet.");
  });

  it.each([
    ["person", { personId: randomUUID() }],
    ["planned hire", { plannedHireId: randomUUID() }],
  ])("refuses a %s who does not exist", async (_, assignee) => {
    const response = await change({
      ...assignee,
      featureId: await addFeature(),
      percentage: 50,
      from: month(0),
    });
    expect(response.statusCode).toBe(404);
    expect(errorOf(response)).toBe("Choose someone from People.");
  });

  it("refuses a feature that does not exist", async () => {
    const response = await change({
      personId: await addPerson(),
      featureId: randomUUID(),
      percentage: 50,
      from: month(0),
    });
    expect(response.statusCode).toBe(404);
  });

  it("refuses a feature only drafted to be added", async () => {
    const name = unique("Fictional Feature");
    const response = await test.request(
      director.cookie,
      "POST",
      "/api/features",
      {
        records: [
          {
            name,
          },
        ],
      },
    );
    expect(response.statusCode, response.body).toBe(201);
    const drafted = response
      .json<{ plan: { features: { id: string; name: string }[] } }>()
      .plan.features.find((feature) => feature.name === name);
    const refused = await change({
      personId: await addPerson(),
      featureId: String(drafted?.id),
      percentage: 50,
      from: month(0),
    });
    expect(refused.statusCode).toBe(409);
    expect(errorOf(refused)).toBe(
      "This feature is waiting for approval. Allocate people to it once it's approved.",
    );
  });

  it("allocates someone to an activity, changing that allocation after", async () => {
    // Given someone allocated to an activity from this month
    const personId = await addPerson();
    const { activityId } = await addActivity();
    await changed({ personId, activityId, percentage: 50, from: month(0) });
    const first = await allocationOf({ personId }, activityId);

    // When their share changes from next month
    await changed({ personId, activityId, percentage: 25, from: month(1) });

    // Then the one allocation holds both, naming the activity and no feature
    const after = await allocationOf({ personId }, activityId);
    expect(after).toMatchObject({ id: first?.id, featureId: null, activityId });
    expect(after?.draft?.months).toEqual({ [month(0)]: 50, [month(1)]: 25 });
  });

  it("keeps someone's allocations to two activities apart", async () => {
    const personId = await addPerson();
    const first = (await addActivity()).activityId;
    const second = (await addActivity()).activityId;
    await changed({
      personId,
      activityId: first,
      percentage: 50,
      from: month(0),
    });
    await changed({
      personId,
      activityId: second,
      percentage: 25,
      from: month(0),
    });
    const [one, two] = await Promise.all([
      allocationOf({ personId }, first),
      allocationOf({ personId }, second),
    ]);
    expect(one?.id).not.toBe(two?.id);
    expect([one?.draft?.months, two?.draft?.months]).toEqual([
      { [month(0)]: 50 },
      { [month(0)]: 25 },
    ]);
  });

  it("refuses an activity that does not exist", async () => {
    const response = await change({
      personId: await addPerson(),
      activityId: randomUUID(),
      percentage: 50,
      from: month(0),
    });
    expect(response.statusCode).toBe(404);
    expect(errorOf(response)).toBe("There is no such activity.");
  });

  it("refuses stopping an allocation to an activity someone doesn't have", async () => {
    const response = await change({
      personId: await addPerson(),
      activityId: (await addActivity()).activityId,
      percentage: null,
      from: month(0),
    });
    expect(response.statusCode).toBe(400);
    expect(errorOf(response)).toBe(
      "There is no allocation to stop on that activity.",
    );
  });

  it("refuses an activity only drafted to be added", async () => {
    const { projectId } = await addActivity();
    const name = unique("Fictional Activity");
    const response = await test.request(
      director.cookie,
      "POST",
      "/api/activities",
      { records: [{ name, projectId }] },
    );
    expect(response.statusCode, response.body).toBe(201);
    const drafted = response
      .json<{ plan: { activities: { id: string; name: string }[] } }>()
      .plan.activities.find((activity) => activity.name === name);
    const refused = await change({
      personId: await addPerson(),
      activityId: String(drafted?.id),
      percentage: 50,
      from: month(0),
    });
    expect(refused.statusCode).toBe(409);
    expect(errorOf(refused)).toBe(
      "This activity is waiting for approval. Allocate people to it once it's approved.",
    );
  });

  it("changes an allocation someone else is changing, unpublished", async () => {
    const personId = await addPerson();
    const featureId = await addFeature();
    expect(
      (
        await change(
          { personId, featureId, percentage: 50, from: month(0) },
          manager,
          false,
        )
      ).statusCode,
    ).toBe(200);
    const changed = await change({
      personId,
      featureId,
      percentage: 25,
      from: month(0),
    });
    expect(changed.statusCode, changed.body).toBe(200);
    await test.request(manager.cookie, "POST", "/api/unpublished/discard");
  });
});

describe("unpublished changes", () => {
  it("are seen as drafts only by their maker, and named by their feature", async () => {
    const personId = await addPerson();
    const featureId = await addFeature();
    expect(
      (
        await change(
          { personId, featureId, percentage: 50, from: month(0) },
          manager,
          false,
        )
      ).statusCode,
    ).toBe(200);
    expect(
      (await allocationOf({ personId }, featureId, manager))?.draft
        ?.unpublished,
    ).toBe(true);
    expect(await allocationOf({ personId }, featureId)).toBeUndefined();
    const [feature] = await test.connection
      .select({ name: features.name })
      .from(features)
      .where(eq(features.id, featureId));
    const listed = await test.request(
      manager.cookie,
      "GET",
      "/api/unpublished",
    );
    expect(
      listed
        .json<{ changes: { subject: string }[] }>()
        .changes.map(({ subject }) => subject)
        .sort(),
    ).toEqual([`an allocation to the feature ${String(feature?.name)}`]);
    await test.request(manager.cookie, "POST", "/api/unpublished/discard");
  });

  it("name their maker, on a draft waiting for approval as on a new one", async () => {
    // Given a new draft, and a waiting one, each changed by the Engineering Manager without
    // publishing
    const [{ name }] = (await test.connection
      .select({ name: users.name })
      .from(users)
      .where(eq(users.id, manager.id))) as [{ name: string }];
    const added = {
      personId: await addPerson(),
      featureId: await addFeature(),
    };
    const waiting = {
      personId: await addPerson(),
      featureId: await addFeature(),
    };
    await changed({ ...waiting, percentage: 50, from: month(0) });
    for (const drafted of [added, waiting]) {
      const response = await change(
        { ...drafted, percentage: 75, from: month(0) },
        manager,
        false,
      );
      expect(response.statusCode, response.body).toBe(200);
    }

    // Then each draft names them as its maker
    for (const { personId, featureId } of [added, waiting]) {
      expect(
        (await allocationOf({ personId }, featureId, manager))?.draft,
      ).toMatchObject({ unpublished: true, madeBy: name });
    }
    await test.request(manager.cookie, "POST", "/api/unpublished/discard");
  });

  it("send the waiting draft they stand over to their maker alone, as it makes the months", async () => {
    // Given a live allocation of 25% whose waiting draft makes it 50% from next month, and the
    // Engineering Manager's change to 75% from the month after, not published
    const { personId, featureId } = await liveAllocation({
      from: 0,
      percentage: 25,
    });
    await changed({ personId, featureId, percentage: 50, from: month(1) });
    const response = await change(
      { personId, featureId, percentage: 75, from: month(2) },
      manager,
      false,
    );
    expect(response.statusCode, response.body).toBe(200);

    // Then their draft has the waiting one beside it, and the allocator's has none
    const [theirs, others] = [
      (await allocationOf({ personId }, featureId, manager))?.draft,
      (await allocationOf({ personId }, featureId))?.draft,
    ];
    expect([theirs, others?.shared]).toEqual([
      expect.objectContaining({
        unpublished: true,
        months: { [month(0)]: 25, [month(1)]: 50, [month(2)]: 75 },
        shared: {
          action: "changed",
          state: "waiting",
          fields: { months: { [month(0)]: 25, [month(1)]: 50 } },
          changed: ["months"],
          changedBy: { months: expect.any(String) as unknown },
          madeBy: expect.any(String) as unknown,
          madeAs: expect.any(String) as unknown,
          madeAt: expect.any(String) as unknown,
          editors: [expect.any(String)],
          othersOnly: true,
        },
      }),
      undefined,
    ]);
    await test.request(manager.cookie, "POST", "/api/unpublished/discard");
  });
});

describe("employment dates", () => {
  it("refuses, to an editor who sees Personal details, months before someone's start", async () => {
    const personId = await addPerson({ startDate: dayIn(2) });
    const response = await change(
      {
        personId,
        featureId: await addFeature(),
        percentage: 50,
        from: month(1),
      },
      manager,
    );
    expect(response.statusCode).toBe(400);
    expect(errorOf(response)).toMatch(/^.+ starts in /u);
    expect(errorOf(response).endsWith(` in ${monthInWords(month(2))}`)).toBe(
      true,
    );
    expect(response.json<{ field?: string }>().field).toBe("from");
  });

  it("refuses, to an editor who sees Personal details, months after someone's end, and no end", async () => {
    const personId = await addPerson({ endDate: dayIn(3) });
    const featureId = await addFeature();
    const ongoing = await change(
      { personId, featureId, percentage: 50, from: month(0) },
      manager,
    );
    expect(ongoing.statusCode).toBe(400);
    expect(errorOf(ongoing)).toMatch(/^.+ leaves in /u);
    expect(errorOf(ongoing).endsWith(` in ${monthInWords(month(3))}`)).toBe(
      true,
    );
    expect(ongoing.json<{ field?: string }>().field).toBe("to");
    await changed(
      { personId, featureId, percentage: 50, from: month(0), to: month(3) },
      manager,
    );
  });

  it("refuses, to any editor, months after an end date that has passed", async () => {
    const personId = await addPerson({ endDate: dayIn(-2) });
    const response = await change({
      personId,
      featureId: await addFeature(),
      percentage: 50,
      from: month(-1),
    });
    expect(response.statusCode).toBe(400);
  });

  it("lets a stop be drafted outside someone's employment", async () => {
    const { personId, featureId } = await liveAllocation({ from: 0 });
    await test.connection
      .update(people)
      .set({ endDate: dayIn(2) })
      .where(eq(people.id, personId));
    await changed(
      { personId, featureId, percentage: null, from: month(3) },
      manager,
    );
  });
});

describe("the change history", () => {
  it("names an allocation by who it puts on which feature or activity", async () => {
    const personId = await addPerson();
    const featureId = await addFeature();
    const { activityId } = await addActivity();
    await changed({ personId, featureId, percentage: 50, from: month(0) });
    await changed({ personId, activityId, percentage: 25, from: month(0) });
    const response = await test.request(director.cookie, "GET", "/api/changes");
    expect(response.statusCode, response.body).toBe(200);
    const names = response
      .json<ChangeHistory>()
      .entries.flatMap(({ records }) => records)
      .filter(({ kind }) => kind === "allocation")
      .map(({ name }) => name);
    const [person] = await test.connection
      .select({ name: people.preferredName })
      .from(people)
      .where(eq(people.id, personId));
    const [feature] = await test.connection
      .select({ name: features.name })
      .from(features)
      .where(eq(features.id, featureId));
    expect(names).toEqual(
      expect.arrayContaining([
        `${String(person?.name)} on ${String(feature?.name)}`,
        `${String(person?.name)} on Fictional Activity`,
      ]),
    );
  });
});
