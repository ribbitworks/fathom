// SPDX-License-Identifier: Apache-2.0

// Integration tests for changing several allocations together, as a month's cell does, against a
// PostgreSQL server of their own: one change set for them all, or none saved when one is refused.

import { changeSets, drafts } from "@fathom/db";
import { and, eq, inArray } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { errorOf } from "./test-app.ts";
import {
  addFeature,
  addPerson,
  allocationOf,
  allocator,
  closeAllocationTests,
  dayIn,
  liveAllocation,
  month,
  startAllocationTests,
  test,
} from "./test-allocations.ts";

beforeAll(startAllocationTests);
afterAll(closeAllocationTests);

type Change = {
  personId: string;
  featureId: string;
  percentage: number | null;
  from: string;
};

const changedTogether = (changes: Change[]) =>
  test.request(allocator.cookie, "POST", "/api/allocations/change-sets", {
    changes,
  });

const draftsOf = (ids: string[]) =>
  test.connection
    .select({ recordId: drafts.recordId })
    .from(drafts)
    .where(
      and(eq(drafts.recordType, "allocation"), inArray(drafts.recordId, ids)),
    );

describe("allocations changed together", () => {
  it("drafts every change in one change set", async () => {
    const { personId, featureId: changedId, id } = await liveAllocation();
    const addedId = await addFeature();
    const response = await changedTogether([
      { personId, featureId: changedId, percentage: 25, from: month(1) },
      { personId, featureId: addedId, percentage: 25, from: month(1) },
    ]);
    expect(response.statusCode, response.body).toBe(200);
    const { changeSetId } = response.json<{ changeSetId: string }>();
    const [set] = await test.connection
      .select({ id: changeSets.id })
      .from(changeSets)
      .where(eq(changeSets.id, changeSetId));
    expect(set?.id).toBe(changeSetId);
    const changed = await allocationOf({ personId }, changedId);
    const added = await allocationOf({ personId }, addedId);
    expect([changed?.id, changed?.draft?.months]).toEqual([
      id,
      { [month(0)]: 50, [month(1)]: 25 },
    ]);
    expect(added?.draft?.months).toEqual({ [month(1)]: 25 });
  });

  it("ends a line from a month as one of the changes", async () => {
    const { personId, featureId, id } = await liveAllocation();
    const response = await changedTogether([
      { personId, featureId, percentage: null, from: month(1) },
    ]);
    expect(response.statusCode, response.body).toBe(200);
    expect((await allocationOf({ personId }, featureId))?.id).toBe(id);
    expect(
      (await allocationOf({ personId }, featureId))?.draft?.months,
    ).toEqual({ [month(0)]: 50, [month(1)]: null });
  });

  it("refuses changing an allocation twice, saving nothing", async () => {
    const personId = await addPerson();
    const featureId = await addFeature();
    const response = await changedTogether([
      { personId, featureId, percentage: 50, from: month(1) },
      { personId, featureId, percentage: 25, from: month(2) },
    ]);
    expect([response.statusCode, errorOf(response)]).toEqual([
      400,
      "Each allocation can change only once in a save.",
    ]);
    expect(await allocationOf({ personId }, featureId)).toBeUndefined();
  });

  it("refuses a month already past, saving nothing", async () => {
    const { personId, featureId, id } = await liveAllocation();
    const response = await changedTogether([
      { personId, featureId, percentage: 25, from: month(-1) },
    ]);
    expect([response.statusCode, errorOf(response)]).toEqual([
      400,
      "Past months can't be changed.",
    ]);
    expect(await draftsOf([id])).toEqual([]);
  });

  it("saves none when one is refused", async () => {
    const { personId, featureId: keptId, id } = await liveAllocation();
    const leaver = await addPerson({ endDate: dayIn(1) });
    const refusedId = await addFeature();
    const response = await changedTogether([
      { personId, featureId: keptId, percentage: 25, from: month(1) },
      {
        personId: leaver,
        featureId: refusedId,
        percentage: 50,
        from: month(3),
      },
    ]);
    expect(response.statusCode).toBe(400);
    expect(await draftsOf([id])).toEqual([]);
  });
});
