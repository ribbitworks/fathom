// SPDX-License-Identifier: Apache-2.0

// Tests that a table's added columns stop at their cap, against a PostgreSQL server of its own, on
// each way of adding one: drafting, publishing, undoing a discard and approving.

import { fields } from "@fathom/db";
import {
  type ColumnTable,
  type Field,
  mostAddedColumns,
  tooManyAddedColumns,
} from "@fathom/shared";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { addedColumnsOn, readColumnsState } from "./data/column-state.ts";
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

// Live columns stored on a table until it holds as many added columns as given, counting those it
// has, live or in published drafts.
const filledTo = async (tableName: ColumnTable, total: number) =>
  storedColumns(
    tableName,
    total - addedColumnsOn(await readColumnsState(test.connection), tableName),
  );

const publish = (cookie = editor.cookie) =>
  test.request(cookie, "POST", "/api/unpublished/publish");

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

  it("refuses publishing columns once those others published first leave too little room", async () => {
    // Given Features two columns short of the cap, and two columns on it kept unpublished
    await filledTo("features", mostAddedColumns - 2);
    const unpublished = { publish: false };
    drafted(await addTo("features", editor.cookie, unpublished));
    drafted(await addTo("features", editor.cookie, unpublished));

    // When someone else drafts a column and publishes it, then the two are published
    drafted(await addTo("features", planner.cookie));
    const refused = await publish();
    await test.request(editor.cookie, "POST", "/api/unpublished/discard");

    // Then that is refused
    expect(refused.statusCode).toBe(409);
    expect(errorOf(refused)).toBe(tooManyAddedColumns("features"));
  });

  it("publishes a column on a full table along with the discard of another", async () => {
    // Given Schedules full, its last column a published draft
    await filledTo("schedules", mostAddedColumns - 1);
    const last = drafted(await addTo("schedules"));

    // When that draft is discarded and another column drafted, unpublished, then both published
    const unpublished = { publish: false };
    const discarded = await test.request(
      editor.cookie,
      "DELETE",
      `/api/schedules/columns/${last.id}`,
      undefined,
      unpublished,
    );
    expect(discarded.statusCode, discarded.body).toBe(200);
    drafted(await addTo("schedules", editor.cookie, unpublished));
    const published = await publish();

    // Then they are
    expect(published.statusCode, published.body).toBe(200);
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
    // Given Releases with room for two columns, both drafted, then one made live straight in the
    // database, which no request can do while the drafts are counted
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
