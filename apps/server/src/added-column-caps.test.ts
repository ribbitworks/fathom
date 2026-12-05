// SPDX-License-Identifier: Apache-2.0

// Tests that a table's added columns stop at their cap, against a PostgreSQL server of its own:
// drafting one past it, and approving drafts that would pass it, each refused, and each table
// counted on its own.

import { fields } from "@fathom/db";
import {
  type ColumnTable,
  type Field,
  mostAddedColumns,
  tooManyAddedColumns,
} from "@fathom/shared";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { errorOf, unique } from "./test-app.ts";
import {
  addColumn,
  approveColumn,
  closePlanColumnTests,
  columnApprover,
  editor,
  startPlanColumnTests,
  test,
} from "./test-plan-columns.ts";

beforeAll(startPlanColumnTests);

afterAll(closePlanColumnTests);

// Live columns stored straight on a table, as many as given.
async function storedColumns(tableName: ColumnTable, count: number) {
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

const numberColumn = { type: "number", visibility: "general" };

// The column a request drafted, which is expected to have been drafted.
const drafted = (response: Awaited<ReturnType<typeof addColumn>>) => {
  expect(response.statusCode, response.body).toBe(201);
  return response.json<{ field: Field }>().field;
};

describe("a table's added columns", () => {
  it("drafts the last column the cap allows, counting drafts, and refuses one more", async () => {
    // Given Features with two columns fewer than the cap, one drafted
    await storedColumns("features", mostAddedColumns - 2);
    drafted(await addColumn(numberColumn));

    // When two more are drafted
    const last = await addColumn(numberColumn);
    const refused = await addColumn(numberColumn);

    // Then the second is refused
    expect(last.statusCode, last.body).toBe(201);
    expect(refused.statusCode).toBe(409);
    expect(errorOf(refused)).toBe(tooManyAddedColumns);

    // And Activities, counted on its own, still takes one
    const activities = await test.request(
      editor.cookie,
      "POST",
      "/api/activities/columns",
      { name: unique("Fictional Column"), ...numberColumn },
    );
    expect(activities.statusCode, activities.body).toBe(201);
  });

  it("refuses approving drafts that would pass the cap, and approves those that fit", async () => {
    // Given Releases with room for two columns, both drafted, then one made live another way
    await storedColumns("releases", mostAddedColumns - 2);
    const add = () =>
      test.request(editor.cookie, "POST", "/api/releases/columns", {
        name: unique("Fictional Column"),
        ...numberColumn,
      });
    const first = drafted(await add());
    const second = drafted(await add());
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
    expect(errorOf(refused)).toBe(tooManyAddedColumns);
    await approveColumn(first.id);
  });
});
