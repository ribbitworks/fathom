// SPDX-License-Identifier: Apache-2.0

// Tests that a table's added columns stop at their cap, against a PostgreSQL server of its own:
// drafting one past it, publishing one others filled the table before, undoing the discard of one
// once the table is full, and approving drafts that would pass it, each refused, and each table
// counted on its own.

import { fields } from "@fathom/db";
import {
  type ColumnTable,
  type Field,
  mostAddedColumns,
  tooManyAddedColumns,
} from "@fathom/shared";
import { eq } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { errorOf, unique } from "./test-app.ts";
import {
  addColumn,
  approveColumn,
  closePlanColumnTests,
  columnApprover,
  editor,
  planner,
  startPlanColumnTests,
  test,
} from "./test-plan-columns.ts";

beforeAll(startPlanColumnTests);

afterAll(closePlanColumnTests);

// Live columns stored straight on a table, as many as given.
async function storedColumns(tableName: ColumnTable, count: number) {
  if (count === 0) return;
  await test.connection.insert(fields).values(
    Array.from({ length: count }, () => ({
      id: randomUUID(),
      tableName,
      name: unique("Fictional Stored Column"),
      type: "number",
      visibility: "general",
      required: false,
    })),
  );
}

// Live columns stored on a table until it holds as many as given, counting those it has.
const filledTo = async (tableName: ColumnTable, total: number) =>
  storedColumns(
    tableName,
    total -
      (await test.connection.$count(fields, eq(fields.tableName, tableName))),
  );

const numberColumn = { type: "number", visibility: "general" };

// Drafts a number column on a table as the user given, published or kept unpublished.
const addTo = (
  path: string,
  cookie = editor.cookie,
  options?: { publish: boolean },
) =>
  test.request(
    cookie,
    "POST",
    `/api/${path}/columns`,
    { name: unique("Fictional Column"), ...numberColumn },
    options,
  );

// The column a request drafted, which is expected to have been drafted.
const drafted = (response: Awaited<ReturnType<typeof addColumn>>) => {
  expect(response.statusCode, response.body).toBe(201);
  return response.json<{ field: Field }>().field;
};

describe("a table's added columns", () => {
  it("drafts the last column the cap allows, counting drafts, and refuses one more", async () => {
    // Given Activities with two columns fewer than the cap, one drafted
    await filledTo("activities", mostAddedColumns - 2);
    drafted(await addTo("activities"));

    // When two more are drafted
    const last = await addTo("activities");
    const refused = await addTo("activities");

    // Then the second is refused
    expect(last.statusCode, last.body).toBe(201);
    expect(refused.statusCode).toBe(409);
    expect(errorOf(refused)).toBe(tooManyAddedColumns("activities"));

    // And Schedules, counted on its own, still takes one
    drafted(await addTo("schedules"));
  });

  it("refuses publishing a column once another published first filled the table", async () => {
    // Given Features a column short of the cap, and a column on it kept unpublished
    await filledTo("features", mostAddedColumns - 1);
    const kept = drafted(
      await addTo("features", editor.cookie, { publish: false }),
    );

    // When someone else drafts the last column and publishes it, then the first is published
    drafted(await addTo("features", planner.cookie));
    const refused = await test.request(
      editor.cookie,
      "POST",
      "/api/unpublished/publish",
    );
    await test.request(editor.cookie, "POST", "/api/unpublished/discard");

    // Then that is refused
    expect(refused.statusCode).toBe(409);
    expect(errorOf(refused)).toBe(
      `The column ${kept.name}: ${tooManyAddedColumns("features")}`,
    );
  });

  it("refuses undoing the discard of a column once another took its place", async () => {
    // Given People a column short of the cap, and a column drafted on it, then discarded
    await filledTo("people", mostAddedColumns - 1);
    const discarded = drafted(await addTo("people"));
    const thrown = await test.request(
      editor.cookie,
      "DELETE",
      `/api/people/columns/${discarded.id}`,
    );
    expect(thrown.statusCode, thrown.body).toBe(200);

    // When another column is drafted, then the discard undone
    drafted(await addTo("people"));
    const refused = await test.request(
      editor.cookie,
      "POST",
      `/api/undo/${thrown.json<{ changeSetId: string }>().changeSetId}`,
    );

    // Then that is refused
    expect(refused.statusCode).toBe(409);
    expect(errorOf(refused)).toBe(tooManyAddedColumns("people"));
  });

  it("refuses approving drafts that would pass the cap, and approves those that fit", async () => {
    // Given Releases with room for two columns, both drafted, then one made live another way
    await filledTo("releases", mostAddedColumns - 2);
    const first = drafted(await addTo("releases"));
    const second = drafted(await addTo("releases"));
    await storedColumns("releases", 1);

    // When both are approved
    const refused = await test.request(
      columnApprover.cookie,
      "POST",
      "/api/drafts/approval",
      { columns: [first.id, second.id] },
    );

    // Then they're refused, and the first alone is approved
    expect(refused.statusCode).toBe(409);
    expect(errorOf(refused)).toBe(tooManyAddedColumns("releases"));
    await approveColumn(first.id);
  });
});
