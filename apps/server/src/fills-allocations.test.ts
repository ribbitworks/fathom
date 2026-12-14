// SPDX-License-Identifier: Apache-2.0

// Integration tests for filling a planned hire with allocations, against a PostgreSQL server of their
// own: approving the fill moves them to its person, adding the person's own on the same work to them,
// and a draft of them refuses the fill, naming who holds it to a role that reads allocations.

import { changes, privateChanges, users } from "@fathom/db";
import { startingRoles } from "@fathom/shared";
import { and, eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { errorOf } from "./test-app.ts";
import {
  test,
  allocator,
  director,
  month,
  dayIn,
  addPerson,
  addHire,
  addFeature,
  change,
  changed,
  allocationOf,
  approved,
  startAllocationTests,
  closeAllocationTests,
  type Account,
} from "./test-allocations.ts";

beforeAll(startAllocationTests);

afterAll(closeAllocationTests);

const fill = (
  plannedHireId: string,
  personId: string,
  who = director,
  publish = true,
) =>
  test.request(
    who.cookie,
    "POST",
    `/api/planned-hires/${plannedHireId}/fill`,
    { by: "existing person", personId },
    { publish },
  );

const approveFill = (plannedHireId: string) =>
  test.request(director.cookie, "POST", "/api/drafts/approval", {
    plannedHires: [plannedHireId],
  });

// A live allocation of the assignee to the feature, from this month at the percentage given.
async function allocated(
  assignee: { personId: string } | { plannedHireId: string },
  featureId: string,
  percentage: number,
): Promise<string> {
  await changed({ ...assignee, featureId, percentage, from: month(0) });
  const id = String((await allocationOf(assignee, featureId))?.id);
  await approved(id);
  return id;
}

const nameOf = async ({ id }: Account) =>
  (
    await test.connection
      .select({ name: users.name })
      .from(users)
      .where(eq(users.id, id))
  )[0]?.name;

const heldBy = (who: string) =>
  `${who} has a draft of allocations this fill changes. Approve or discard it before filling the hire.`;

describe("filling a planned hire with allocations", () => {
  it("moves them to its person once the fill is approved, keeping private changes to them", async () => {
    // Given a hire allocated to a feature, with a private change to it, filled by someone in Fathom
    const plannedHireId = await addHire();
    const personId = await addPerson();
    const featureId = await addFeature();
    const id = await allocated({ plannedHireId }, featureId, 50);
    const privately = await change(
      { plannedHireId, featureId, percentage: 25, from: month(1) },
      allocator,
      false,
    );
    expect(privately.statusCode, privately.body).toBe(200);
    expect((await fill(plannedHireId, personId)).statusCode).toBe(200);

    // When the fill is approved
    const response = await approveFill(plannedHireId);

    // Then the allocation is the person's, and the hire has none
    expect(response.statusCode, response.body).toBe(200);
    expect((await allocationOf({ personId }, featureId))?.months).toEqual({
      [month(0)]: 50,
    });
    expect(await allocationOf({ plannedHireId }, featureId)).toBeUndefined();
    expect(
      await test.connection
        .select()
        .from(privateChanges)
        .where(
          and(
            eq(privateChanges.recordId, id),
            eq(privateChanges.userId, allocator.id),
          ),
        ),
    ).not.toEqual([]);
  });

  // Moving copies the months as they are, so none before the person's start is dropped.
  it("keeps months before the person starts", async () => {
    const plannedHireId = await addHire();
    const personId = await addPerson({ startDate: dayIn(2) });
    const featureId = await addFeature();
    await allocated({ plannedHireId }, featureId, 50);
    expect((await fill(plannedHireId, personId)).statusCode).toBe(200);

    expect((await approveFill(plannedHireId)).statusCode).toBe(200);

    expect((await allocationOf({ personId }, featureId))?.months).toEqual({
      [month(0)]: 50,
    });
  });

  it("adds the person's own on the same feature to them, keeping the hire's, recording both, and withdraws private changes to the person's alone", async () => {
    // Given a hire, the person filling it and someone else, all allocated to a feature, and private
    // changes to each of their allocations
    const plannedHireId = await addHire();
    const personId = await addPerson();
    const otherId = await addPerson();
    const featureId = await addFeature();
    const hires = await allocated({ plannedHireId }, featureId, 10);
    const theirs = await allocated({ personId }, featureId, 25);
    const others = await allocated({ personId: otherId }, featureId, 50);
    const privately = await change(
      { personId, featureId, percentage: 50, from: month(1) },
      allocator,
      false,
    );
    expect(privately.statusCode, privately.body).toBe(200);
    const keeper = await test.signedIn("engineering-manager");
    for (const assignee of [{ plannedHireId }, { personId: otherId }]) {
      const kept = await change(
        { ...assignee, featureId, percentage: 75, from: month(1) },
        keeper,
        false,
      );
      expect(kept.statusCode, kept.body).toBe(200);
    }
    expect((await fill(plannedHireId, personId)).statusCode).toBe(200);

    // When the fill is approved
    expect((await approveFill(plannedHireId)).statusCode).toBe(200);

    // Then the two are one, the hire's, the change history records it, and the private change is
    // withdrawn
    const merged = await allocationOf({ personId }, featureId);
    expect(merged?.months).toEqual({ [month(0)]: 35 });
    expect(merged?.id).toBe(hires);
    const recorded = async (recordId: string) =>
      (
        await test.connection
          .select({ action: changes.action, field: changes.field })
          .from(changes)
          .where(and(eq(changes.recordId, recordId), eq(changes.draft, false)))
      ).map(({ action, field }) => `${action} ${field}`);
    expect(await recorded(theirs)).toContain("deleted months");
    expect(await recorded(hires)).toContain("changed months");
    expect(
      await test.connection
        .select()
        .from(privateChanges)
        .where(
          and(
            eq(privateChanges.recordId, theirs),
            eq(privateChanges.userId, allocator.id),
          ),
        ),
    ).toEqual([]);
    const keptOn = async (recordId: string) =>
      test.connection
        .select({ recordId: privateChanges.recordId })
        .from(privateChanges)
        .where(
          and(
            eq(privateChanges.recordId, recordId),
            eq(privateChanges.userId, keeper.id),
          ),
        );
    expect(await keptOn(hires)).not.toEqual([]);
    expect(await keptOn(others)).not.toEqual([]);
  });

  it("refuses filling while a draft of the hire's allocations waits, naming who holds it", async () => {
    const plannedHireId = await addHire();
    await changed({
      plannedHireId,
      featureId: await addFeature(),
      percentage: 50,
      from: month(0),
    });

    const response = await fill(plannedHireId, await addPerson());

    expect(response.statusCode).toBe(409);
    expect(errorOf(response)).toBe(heldBy(String(await nameOf(allocator))));
  });

  it("refuses filling while the filler's own private change to the hire's allocations waits", async () => {
    const plannedHireId = await addHire();
    const privately = await change(
      {
        plannedHireId,
        featureId: await addFeature(),
        percentage: 50,
        from: month(0),
      },
      director,
      false,
    );
    expect(privately.statusCode, privately.body).toBe(200);

    const response = await fill(plannedHireId, await addPerson());

    expect(response.statusCode).toBe(409);
    expect(errorOf(response)).toBe(heldBy(String(await nameOf(director))));
  });

  it("refuses publishing a private fill once the hire's allocations have a draft", async () => {
    const plannedHireId = await addHire();
    const filling = await fill(
      plannedHireId,
      await addPerson(),
      director,
      false,
    );
    expect(filling.statusCode, filling.body).toBe(200);
    await changed({
      plannedHireId,
      featureId: await addFeature(),
      percentage: 50,
      from: month(0),
    });

    const response = await test.request(
      director.cookie,
      "POST",
      "/api/unpublished/publish",
    );

    expect(response.statusCode).toBe(409);
    expect(errorOf(response)).toContain(
      heldBy(String(await nameOf(allocator))),
    );
    await test.request(director.cookie, "POST", "/api/unpublished/discard");
  });

  it("refuses approving a fill once one of the hire's allocations has a draft", async () => {
    const plannedHireId = await addHire();
    const featureId = await addFeature();
    await allocated({ plannedHireId }, featureId, 50);
    expect((await fill(plannedHireId, await addPerson())).statusCode).toBe(200);
    await changed({ plannedHireId, featureId, percentage: 25, from: month(1) });

    const response = await approveFill(plannedHireId);

    expect(response.statusCode).toBe(409);
    expect(errorOf(response)).toBe(heldBy(String(await nameOf(allocator))));
  });

  it("names nobody to a drafter who doesn't read allocations", async () => {
    // Given a drafter with the Engineering Director's permissions but those of allocations
    const drafter = await test.signedIn(
      startingRoles["engineering-director"].permissions.filter(
        (permission) => !permission.startsWith("allocations:"),
      ),
    );
    const plannedHireId = await addHire();
    await changed({
      plannedHireId,
      featureId: await addFeature(),
      percentage: 50,
      from: month(0),
    });

    const response = await fill(plannedHireId, await addPerson(), drafter);

    expect(response.statusCode).toBe(409);
    expect(errorOf(response)).toBe(
      "A draft of allocations this fill changes is waiting. Approve or discard it before filling the hire.",
    );
  });
});
