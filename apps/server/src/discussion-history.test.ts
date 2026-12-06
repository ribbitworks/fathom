// SPDX-License-Identifier: Apache-2.0

// Tests for how the change history shows changes to messages, by the one rule for discussions,
// against a migrated PostgreSQL server.

import { accessHistory, dataClasses, people, plannedHires } from "@fathom/db";
import type { ChangeHistory, Permission, Tier } from "@fathom/shared";
import { and, eq } from "drizzle-orm";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { addingOne, changeEntry, ok, unique } from "./test-app.ts";
import {
  approved,
  changeSetOf,
  closeDiscussionTests,
  discussion,
  idOf,
  newPerson,
  posted,
  startDiscussionTests,
  test,
} from "./test-discussions.ts";

beforeAll(startDiscussionTests);

afterAll(closeDiscussionTests);

// Keeps Person discussions in another class, until unclassed.
const classed = async (dataClass: Tier) =>
  test.connection
    .insert(dataClasses)
    .values({ field: "personDiscussions", dataClass });

const unclassed = async () =>
  test.connection
    .delete(dataClasses)
    .where(eq(dataClasses.field, "personDiscussions"));

afterEach(unclassed);

const searched = async (cookie: string, words: string) =>
  (
    await ok<ChangeHistory>(
      await test.request(
        cookie,
        "GET",
        `/api/changes?search=${encodeURIComponent(words)}`,
      ),
    )
  ).entries;

const personalViews = async (actorId: string) =>
  test.connection.$count(
    accessHistory,
    and(
      eq(accessHistory.actorId, actorId),
      eq(accessHistory.action, "personal-viewed"),
    ),
  );

describe("the change history", () => {
  it("shows a message's entries, worded with its words, to those who read its discussion", async () => {
    const writer = await test.signedIn("workforce-administrator");
    const outsider = await test.signedIn("product-manager");
    const message = await posted(
      writer.cookie,
      discussion("person"),
      "Fictional **plain** words",
    );
    const changeSetId = await changeSetOf(message.id, "created");
    expect(await changeEntry(test, writer.cookie, changeSetId)).toMatchObject({
      records: [
        {
          kind: "message",
          action: "created",
          fields: [
            {
              field: "body",
              oldValue: null,
              newValue: "Fictional plain words",
            },
          ],
        },
      ],
    });
    expect(
      await changeEntry(test, outsider.cookie, changeSetId),
    ).toBeUndefined();
  });

  it("shows a discarded draft's messages to its maker alone, named by the record", async () => {
    const drafter = await test.signedIn("product-manager");
    const other = await test.signedIn("product-manager");
    const name = unique("Fictional Customer");
    const added = await test.request(
      drafter.cookie,
      "POST",
      "/api/customers",
      addingOne({ name }),
      { publish: false },
    );
    const id = String(
      added
        .json<{ plan: { customers: { id: string; name: string }[] } }>()
        .plan.customers.find((customer) => customer.name === name)?.id,
    );
    const message = await posted(
      drafter.cookie,
      discussion("customer", id),
      undefined,
      { publish: false },
    );
    await ok(
      await test.request(
        drafter.cookie,
        "DELETE",
        `/api/records/customer/${id}/draft`,
      ),
    );
    const changeSetId = await changeSetOf(message.id, "created");
    expect(
      (await changeEntry(test, drafter.cookie, changeSetId))?.records,
    ).toMatchObject([{ kind: "message", name }]);
    expect(await changeEntry(test, other.cookie, changeSetId)).toBeUndefined();
  });

  it("names a message on a planned hire by the hire, for readers of the hiring plan", async () => {
    const writer = await test.signedIn("workforce-administrator");
    const [hire] = await test.connection
      .select({ requisition: plannedHires.requisition })
      .from(plannedHires)
      .where(eq(plannedHires.id, idOf("hire")));
    const message = await posted(writer.cookie, discussion("hire"));
    const changeSetId = await changeSetOf(message.id, "created");
    const [record] =
      (await changeEntry(test, writer.cookie, changeSetId))?.records ?? [];
    expect(record?.kind).toBe("message");
    expect(record?.name).toContain(String(hire?.requisition));
  });

  it("hides a message on a person who has left from a reader who doesn't see end dates", async () => {
    // Given
    await classed("general");
    const writer = await test.signedIn("workforce-administrator");
    const reader = await test.signedIn(["people:view"] satisfies Permission[]);
    const personId = await newPerson(writer.cookie);
    const message = await posted(
      writer.cookie,
      discussion("person", personId),
      "Fictional words before leaving",
    );
    const changeSetId = await changeSetOf(message.id, "created");
    const before = await changeEntry(test, reader.cookie, changeSetId);
    // When
    await test.connection
      .update(people)
      .set({ endDate: "2021-01-01" })
      .where(eq(people.id, personId));
    // Then
    expect(before).toBeDefined();
    expect(await changeEntry(test, reader.cookie, changeSetId)).toBeUndefined();
  });

  it("shows a message on a removed person to readers still shown the person's own entries", async () => {
    // Given
    await classed("general");
    const writer = await test.signedIn("workforce-administrator");
    const outsider = await test.signedIn([
      "features:view",
      "personal:view",
    ] satisfies Permission[]);
    const withoutDates = await test.signedIn([
      "people:view",
    ] satisfies Permission[]);
    const personId = await newPerson(writer.cookie);
    const message = await posted(writer.cookie, discussion("person", personId));
    await test.connection
      .update(people)
      .set({ endDate: "2021-01-01" })
      .where(eq(people.id, personId));
    // When
    await ok(
      await test.request(writer.cookie, "DELETE", `/api/people/${personId}`),
    );
    await approved({ people: [personId] });
    // Then
    const changeSetId = await changeSetOf(message.id, "created");
    const [record] =
      (await changeEntry(test, writer.cookie, changeSetId))?.records ?? [];
    expect(record?.kind).toBe("message");
    expect(
      await changeEntry(test, outsider.cookie, changeSetId),
    ).toBeUndefined();
    expect(
      await changeEntry(test, withoutDates.cookie, changeSetId),
    ).toBeUndefined();
  });

  it("judges a message by its discussion's class now, recording Personal data viewed", async () => {
    // Given
    await classed("general");
    const writer = await test.signedIn("workforce-administrator");
    const generalReader = await test.signedIn([
      "people:view",
    ] satisfies Permission[]);
    const personalReader = await test.signedIn([
      "people:view",
      "personal:view",
    ] satisfies Permission[]);
    const marker = unique("Fictional Stricter Remark");
    await posted(writer.cookie, discussion("person"), marker);
    // When
    await unclassed();
    // Then
    expect(await searched(generalReader.cookie, marker)).toHaveLength(0);
    expect(await searched(personalReader.cookie, marker)).toHaveLength(1);
    expect(await personalViews(personalReader.id)).toBe(1);
  });

  it("finds a message's words only among the entries shown", async () => {
    const writer = await test.signedIn("workforce-administrator");
    const outsider = await test.signedIn("product-manager");
    const marker = unique("Fictional Searched Remark");
    await posted(writer.cookie, discussion("person"), marker);
    expect(await searched(outsider.cookie, marker)).toHaveLength(0);
    expect(await searched(writer.cookie, marker)).toMatchObject([
      { records: [{ kind: "message" }] },
    ]);
  });
});
