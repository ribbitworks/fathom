// SPDX-License-Identifier: Apache-2.0

// Integration tests for publishing private changes around a fill, against a migrated PostgreSQL
// server: changes begun before it, and the fill itself.

import { fields, listItems, lists } from "@fathom/db";
import { startingRoles } from "@fathom/shared";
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
  approved,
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

describe("publishing a private fill", () => {
  it("is refused once the person filling it is removed", async () => {
    // Given a private fill by someone whose removal is approved since
    const other = await test.signedIn("workforce-administrator");
    const transfer = await person({ isManager: false });
    const id = await hire();
    await ok(await fill(id, existing(transfer), other, { publish: false }));
    await ok(await send(editor, "DELETE", `/api/people/${transfer}`));
    await approved({ people: [transfer] });

    const response = await publishing(other)();

    expect(response.statusCode, response.body).toBe(409);
    expect(errorOf(response)).toContain(
      "The person filling this planned hire is no longer in Fathom; discard the fill",
    );
    await ok(await send(other, "POST", "/api/unpublished/discard"));
    expect((await hireOf(id))?.draft).toBeUndefined();
  });
});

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
    const second = await person({ isManager: false });
    await privately(editor, "DELETE", `/api/planned-hires/${id}/draft`);
    await ok(await fill(id, existing(second), editor, { publish: false }));

    await ok(await publishing(editor)());

    expect((await hireOf(id))?.filler).toBe(second);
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

  it("publishes when kept over someone else's removal of the hire, published since", async () => {
    // Given the editor's private fill of a hire, and another editor's removal of it, published
    const id = await hire();
    await ok(
      await fill(id, existing(await person()), editor, { publish: false }),
    );
    const other = await test.signedIn("workforce-administrator");
    await ok(await send(other, "DELETE", `/api/planned-hires/${id}`));

    // When the editor keeps the fill over the removal, then it publishes
    await ok(await publishKeeping(publishing(editor), "mine"));
  });

  it("gives its person another day, once the maker's published fill is discarded", async () => {
    const id = await hire({ managerId: await person() });
    const transfer = await person({ isManager: false });
    await filled(id, existing(transfer, { managerFrom: "2026-01-05" }));
    await privately(editor, "DELETE", `/api/planned-hires/${id}/draft`);
    await ok(
      await fill(
        id,
        existing(transfer, { managerFrom: "2026-01-06" }),
        editor,
        { publish: false },
      ),
    );

    const response = await publishing(editor)();

    expect(response.statusCode, response.body).toBe(200);
  });

  it("is refused once its person has left, unnamed to a maker who doesn't see Personal details", async () => {
    // Given a private fill by someone who sees no dates
    const maker = await test.signedIn(
      startingRoles["workforce-administrator"].permissions.filter(
        (permission) => !permission.startsWith("personal:"),
      ),
    );
    const id = await hire();
    const transfer = await person();
    await ok(
      await fill(id, existing(transfer, { managerFrom: "2026-01-05" }), maker, {
        publish: false,
      }),
    );

    // When its person leaves, and the fill is then published
    await ok(
      await send(editor, "PATCH", `/api/people/${transfer}`, {
        endDate: "2026-01-20",
      }),
    );
    await approved({ people: [transfer] });
    const response = await publishing(maker)();

    // Then it is refused as if there were no such person
    expect(response.statusCode, response.body).toBe(409);
    expect(errorOf(response)).toContain("There is no such person");
  });

  it("is refused where someone else filled the hire since, though the maker's fill is kept", async () => {
    const id = await hire({ managerId: await person() });
    const mine = await person({ isManager: false });
    const theirs = await person({ isManager: false });
    await ok(await fill(id, existing(mine), editor, { publish: false }));
    const other = await test.signedIn("workforce-administrator");
    await ok(await fill(id, existing(theirs), other));

    const response = await publishKeeping(publishing(editor), "mine");

    expect(response.statusCode, response.body).toBe(409);
    expect(errorOf(response)).toContain("This planned hire is already filled");
    await ok(await send(editor, "POST", "/api/unpublished/discard"));
  });

  it("is refused for someone filling another hire in a published draft, though that hire is changed too", async () => {
    const [first, second] = [await hire(), await hire()];
    const transfer = await person();
    await ok(await fill(first, existing(transfer), editor, { publish: false }));
    await privately(editor, "PATCH", `/api/planned-hires/${second}`, {
      requisition: unique("FR"),
    });
    const other = await test.signedIn("workforce-administrator");
    await ok(await fill(second, existing(transfer), other));

    const response = await publishing(editor)();

    expect(response.statusCode, response.body).toBe(409);
    expect(errorOf(response)).toContain("is already filling a planned hire");
    await ok(await send(editor, "POST", "/api/unpublished/discard"));
  });

  it("follows putting back the manager a published draft changed", async () => {
    const managerId = await person();
    const id = await hire({ managerId });
    await ok(
      await send(editor, "PATCH", `/api/planned-hires/${id}`, {
        managerId: await person(),
      }),
    );
    await privately(editor, "PATCH", `/api/planned-hires/${id}`, { managerId });
    const transfer = await person({ isManager: false });
    await ok(await fill(id, existing(transfer), editor, { publish: false }));

    const response = await publishing(editor)();

    expect(response.statusCode, response.body).toBe(200);
  });
});
