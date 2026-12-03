// SPDX-License-Identifier: Apache-2.0

// Integration tests for publishing private changes with a value in an added column removed since:
// the value is left out, and the maker is told.

import { drafts, valueField } from "@fathom/db";
import { type Field } from "@fathom/shared";
import { and, eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { unique } from "./test-app.ts";
import {
  alice,
  bob,
  closeUnpublishedTests,
  livePeople,
  north,
  publish,
  saved,
  send,
  siteList,
  startUnpublishedTests,
  test,
} from "./test-unpublished.ts";

beforeAll(startUnpublishedTests);

afterAll(closeUnpublishedTests);

const publishedOf = async (id: string) =>
  (
    await test.connection
      .select({ fields: drafts.fields })
      .from(drafts)
      .where(and(eq(drafts.recordType, "person"), eq(drafts.recordId, id)))
  )[0]?.fields;

// A live column on People, removed, with its removal approved, once the change given is made.
async function removedAfter(change: (column: string) => Promise<unknown>) {
  const { field } = await saved<{ field: Field }>(
    alice,
    "POST",
    "/api/people/columns",
    { name: unique("Fictional Column"), listId: siteList.id },
  );
  await publish(alice);
  await test.approveLists();
  await change(field.id);
  await saved(alice, "DELETE", `/api/people/columns/${field.id}`);
  await publish(alice);
  await test.approveLists();
  return field.id;
}

describe("a private value in a column removed since", () => {
  it("is left out on publishing, keeping the rest of the change and saying so", async () => {
    // Given a private change to a person's name and their value in a column, removed since
    const [person = ""] = await livePeople(1);
    const preferredName = unique("Fictional Renamed");
    const column = await removedAfter((id) =>
      saved(bob, "PATCH", `/api/people/${person}`, {
        preferredName,
        values: { [id]: [north.id] },
      }),
    );

    // When it is published
    const response = await send(bob, "POST", "/api/unpublished/publish");

    // Then the name alone is, and the value is named as given up
    expect(response.statusCode, response.body).toBe(200);
    expect(response.json()).toMatchObject({
      total: 1,
      givenUp: [
        {
          recordType: "person",
          recordId: person,
          field: valueField(column),
          columnRemoved: true,
        },
      ],
    });
    expect(await publishedOf(person)).toEqual({ preferredName });
  });
});
