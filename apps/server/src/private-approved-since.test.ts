// SPDX-License-Identifier: Apache-2.0

// Integration tests for publishing private changes over a draft approved meanwhile: one to a record
// only drafted to be added publishes as a change to the live record, or as its removal, and a value
// put back as it was live stays put back.

import { drafts, valueField } from "@fathom/db";
import { and, eq } from "drizzle-orm";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { otherTestPosition, unique } from "./test-app.ts";
import {
  alice,
  bob,
  closeUnpublishedTests,
  decide,
  discard,
  draftPeople,
  keepingSide,
  livePeople,
  north,
  personOf,
  publish,
  saved,
  siteColumn,
  startUnpublishedTests,
  test,
} from "./test-unpublished.ts";

beforeAll(startUnpublishedTests);

afterAll(closeUnpublishedTests);

afterEach(async () => {
  await discard(alice);
  await discard(bob);
});

// No route shows a published draft apart from the drafts over it, so the tests read storage.
const publishedOf = async (id: string) =>
  (
    await test.connection
      .select({ action: drafts.action, fields: drafts.fields })
      .from(drafts)
      .where(and(eq(drafts.recordType, "person"), eq(drafts.recordId, id)))
  )[0];

// Ana adds Kai and publishes; Ben then changes Kai privately, and Kai's addition is approved.
async function approvedAfter(change: (kai: string) => Promise<unknown>) {
  const [kai = ""] = await draftPeople(alice, [unique("Fictional Kai")]);
  await publish(alice);
  await change(kai);
  expect((await decide("approval", { people: [kai] })).statusCode).toBe(200);
  return kai;
}

describe("a private change to a record whose addition was approved since", () => {
  it("publishes as a change to the live record", async () => {
    const renamed = unique("Fictional Renamed");
    const kai = await approvedAfter((id) =>
      saved(bob, "PATCH", `/api/people/${id}`, { preferredName: renamed }),
    );

    expect(await publish(bob)).toBe(1);

    expect(await publishedOf(kai)).toEqual({
      action: "changed",
      fields: { preferredName: renamed },
    });
  });

  it("publishes a removal as the live record's removal", async () => {
    // Only someone who changed a draft may remove a record only it adds, so Ben renames Kai first.
    const kai = await approvedAfter(async (id) => {
      await saved(bob, "PATCH", `/api/people/${id}`, {
        preferredName: unique("Fictional Renamed"),
      });
      await saved(bob, "DELETE", `/api/people/${id}`);
    });

    expect(await publish(bob)).toBe(1);

    expect(await publishedOf(kai)).toEqual({ action: "deleted", fields: {} });
  });

  it("keeps only its maker's fields as their own when changed again", async () => {
    const renamed = unique("Fictional Renamed");
    const kai = await approvedAfter((id) =>
      saved(bob, "PATCH", `/api/people/${id}`, { preferredName: renamed }),
    );

    await saved(bob, "PATCH", `/api/people/${kai}`, {
      values: { [siteColumn.id]: [north.id] },
    });
    // Someone else's change to a field Ben never touched
    await saved(alice, "PATCH", `/api/people/${kai}`, {
      positionId: otherTestPosition,
    });
    await publish(alice);

    expect(await publish(bob)).toBe(1);
    expect((await publishedOf(kai))?.fields).toMatchObject({
      preferredName: renamed,
      positionId: otherTestPosition,
      [valueField(siteColumn.id)]: [north.id],
    });
  });

  it("keeps others' changes since when changed again", async () => {
    const kai = await approvedAfter((id) =>
      saved(bob, "PATCH", `/api/people/${id}`, {
        preferredName: unique("Fictional Renamed"),
      }),
    );
    await saved(alice, "PATCH", `/api/people/${kai}`, {
      positionId: otherTestPosition,
    });
    await publish(alice);
    expect((await decide("approval", { people: [kai] })).statusCode).toBe(200);

    await saved(bob, "PATCH", `/api/people/${kai}`, {
      values: { [siteColumn.id]: [north.id] },
    });

    expect(await publish(bob)).toBe(1);
    expect((await publishedOf(kai))?.fields).not.toHaveProperty("positionId");
  });

  it("stays a removal once another change to the record is approved", async () => {
    const kai = await approvedAfter(async (id) => {
      await saved(bob, "PATCH", `/api/people/${id}`, {
        preferredName: unique("Fictional Renamed"),
      });
      await saved(bob, "DELETE", `/api/people/${id}`);
    });
    await saved(alice, "PATCH", `/api/people/${kai}`, {
      preferredName: unique("Fictional Later"),
    });
    await publish(alice);
    expect((await decide("approval", { people: [kai] })).statusCode).toBe(200);

    expect((await keepingSide(bob, "mine")).statusCode).toBe(200);

    expect(await publishedOf(kai)).toEqual({ action: "deleted", fields: {} });
  });
});

describe("a value put back privately as it was live", () => {
  it("is published as a change once the draft it was put back from is approved", async () => {
    const [person = ""] = await livePeople(1);
    const before = (await personOf(alice, person))?.preferredName;
    await saved(alice, "PATCH", `/api/people/${person}`, {
      preferredName: unique("Fictional Approved"),
      values: { [siteColumn.id]: [north.id] },
    });
    await publish(alice);
    await saved(bob, "PATCH", `/api/people/${person}`, {
      preferredName: before,
      values: { [siteColumn.id]: [] },
    });
    expect((await decide("approval", { people: [person] })).statusCode).toBe(
      200,
    );

    expect(await publish(bob)).toBe(1);

    expect(await publishedOf(person)).toEqual({
      action: "changed",
      fields: { preferredName: before, [valueField(siteColumn.id)]: [] },
    });
  });

  it("gives back a manager in place of the one approved", async () => {
    // Given someone with a manager since January, and a published move to another
    const [person = "", first = "", second = ""] = await livePeople(3);
    const changing = async (change: object, ...ids: string[]) => {
      for (const id of ids) {
        await saved(alice, "PATCH", `/api/people/${id}`, change);
      }
      await publish(alice);
    };
    const approving = async (...people: string[]) => {
      expect((await decide("approval", { people })).statusCode).toBe(200);
    };
    await changing({ isManager: true }, first, second);
    await approving(first, second);
    await changing({ managerId: first, managerFrom: "2026-01-05" }, person);
    await approving(person);
    await changing({ managerId: second }, person);

    // When its maker puts the manager back privately, it is approved meanwhile, and they publish
    await saved(alice, "PATCH", `/api/people/${person}`, { managerId: first });
    await approving(person);
    expect(await publish(alice)).toBe(1);

    // Then approving that gives the first manager back
    await approving(person);
    expect((await personOf(alice, person))?.manager?.id).toBe(first);
  });
});
