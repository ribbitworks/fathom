// SPDX-License-Identifier: Apache-2.0

// Integration tests for publishing private changes around a fill, against a migrated PostgreSQL
// server: changes begun before it, and the fill itself.

import { fields, listItems, lists } from "@fathom/db";
import { eq } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  errorOf,
  ok,
  otherTestPosition,
  publishKeeping,
  unique,
  type User,
} from "./test-app.ts";
import {
  closeFillTests,
  editor,
  existing,
  fill,
  filled,
  hire,
  hireOf,
  newPerson,
  partOfFill,
  person,
  rowOf,
  send,
  startFillTests,
  test,
} from "./test-fills.ts";

beforeAll(startFillTests);

afterAll(closeFillTests);

const privately = async (
  who: User,
  method: "PATCH" | "DELETE",
  url: string,
  body: object = {},
) => ok(await send(who, method, url, body, { publish: false }));

const publishing = (who: User) => (body?: object) =>
  send(who, "POST", "/api/unpublished/publish", body);

describe("publishing a private change begun before a fill", () => {
  let other: User;

  beforeEach(async () => {
    other = await test.signedIn("workforce-administrator");
  });

  const refusedAsPartOfFill = async (
    response: Awaited<ReturnType<typeof send>>,
  ) => {
    await ok(await send(other, "POST", "/api/unpublished/discard"));
    expect(response.statusCode, response.body).toBe(409);
    expect(errorOf(response)).toContain(partOfFill);
  };

  it("is refused where it would replace the manager the fill gave its person", async () => {
    const transfer = await person({ isManager: false });
    const id = await hire({ managerId: await person() });
    await privately(other, "PATCH", `/api/people/${transfer}`, {
      managerId: await person(),
    });
    await filled(id, existing(transfer));

    await refusedAsPartOfFill(await publishKeeping(publishing(other), "mine"));
  });

  it("is refused where it changes the position of the hire filled", async () => {
    const transfer = await person({ isManager: false });
    const id = await hire({ managerId: await person() });
    await privately(other, "PATCH", `/api/planned-hires/${id}`, {
      positionId: otherTestPosition,
    });
    await filled(id, existing(transfer));

    await refusedAsPartOfFill(await publishing(other)());
  });

  it("is refused where it removes a hire the fill moved to its person", async () => {
    const transfer = await person({ isManager: false });
    const id = await hire({ isManager: true, managerId: await person() });
    const report = await hire({ managerId: id });
    await privately(other, "DELETE", `/api/planned-hires/${report}`);
    await filled(id, existing(transfer));

    await refusedAsPartOfFill(await publishKeeping(publishing(other), "mine"));
  });

  it("keeps a change to what the fill doesn't set, as drafting it now does", async () => {
    const transfer = await person({ isManager: false });
    const id = await hire({ managerId: await person() });
    const preferredName = unique("Fictional Renamed");
    await privately(other, "PATCH", `/api/people/${transfer}`, {
      preferredName,
    });
    await filled(id, existing(transfer));

    await ok(await publishing(other)());

    expect((await rowOf(transfer))?.preferredName).toBe(preferredName);
  });
});

describe("publishing a fill", () => {
  it("fills the hire with someone else, once the maker's published fill is discarded", async () => {
    // Given a published fill its maker discards and makes again with someone else, unpublished
    const id = await hire({ managerId: await person() });
    await filled(id, existing(await person({ isManager: false })));
    const preferredName = unique("Fictional Second");
    const second = await person({ isManager: false, preferredName });
    await privately(editor, "DELETE", `/api/planned-hires/${id}/draft`);
    await ok(await fill(id, existing(second), editor, { publish: false }));

    await ok(await publishing(editor)());

    expect((await hireOf(id))?.filler).toBe(preferredName);
  });

  it("carries a choice of the hire's retired since to the person it adds", async () => {
    // Given a hire with a choice in a column on People, retired since
    const [listId, choiceId, columnId] = [
      randomUUID(),
      randomUUID(),
      randomUUID(),
    ] as const;
    await test.connection
      .insert(lists)
      .values({ id: listId, name: unique("Fictional List") });
    await test.connection
      .insert(listItems)
      .values({ id: choiceId, listId, label: "Fictional Band", position: 1 });
    await test.connection.insert(fields).values({
      id: columnId,
      tableName: "people",
      name: unique("Fictional Band"),
      listId,
    });
    const id = await hire({
      managerId: await person(),
      values: { [columnId]: [choiceId] },
    });
    await test.connection
      .update(listItems)
      .set({ retired: true })
      .where(eq(listItems.id, choiceId));

    // When it is filled with a new person and published
    await ok(await fill(id, newPerson(), editor, { publish: false }));
    const response = await publishing(editor)();

    // Then it is published
    expect(response.statusCode, response.body).toBe(200);
  });
});
