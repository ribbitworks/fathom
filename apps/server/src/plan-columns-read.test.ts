// SPDX-License-Identifier: Apache-2.0

// Integration test that reading the plan reads the lists its columns draw on once, against a
// migrated PostgreSQL server.

import { afterAll, beforeAll, expect, it } from "vitest";
import { actorFor } from "./access.ts";
import { readPlanRecords } from "./data/project-reads.ts";
import {
  closePlanColumnTests,
  liveColumn,
  planner,
  startPlanColumnTests,
  test,
} from "./test-plan-columns.ts";
import { countingQueries, readsDraftsOf } from "./test-queries.ts";

beforeAll(startPlanColumnTests);

afterAll(closePlanColumnTests);

it("reads the lists the plan's columns draw on once, without the columns using them", async () => {
  // Given a column on Features drawing on a list, and a reader who opens Lists
  const { listId } = await liveColumn();
  const { database, queries } = countingQueries(test.connection.$client);

  // When the plan is read
  const read = await readPlanRecords(
    database,
    actorFor(
      { id: planner.id, name: "Fictional Planner", email: "" },
      "product-manager",
    ),
  );

  // Then the list is sent with the column, the lists and their drafts were read once, and no
  // column was read for the lists' uses
  expect(read.featureColumns.lists.map(({ id }) => id)).toContain(listId);
  expect(
    queries.filter(({ text }) =>
      /^select .* from "[a-z_]+"\."lists" order by/u.test(text),
    ),
  ).toHaveLength(1);
  expect(queries.filter(readsDraftsOf("list"))).toHaveLength(1);
  expect(
    queries.filter(({ text }) =>
      text.startsWith('select "list_id", "name", "table_name" from'),
    ),
  ).toHaveLength(0);
  expect(read.featureColumns.lists.some((list) => "usedBy" in list)).toBe(
    false,
  );
});
