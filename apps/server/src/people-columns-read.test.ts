// SPDX-License-Identifier: Apache-2.0

// Integration test that reading People, its planned hires included, reads the columns once, against
// a migrated PostgreSQL server.

import { createDatabase } from "@fathom/db";
import { afterAll, beforeAll, expect, it } from "vitest";
import { actorFor } from "./access.ts";
import { readPeople } from "./data/people-table-reads.ts";
import {
  closeHireTests,
  draftHire,
  editor,
  startHireTests,
  test,
} from "./test-hires.ts";

beforeAll(startHireTests);

afterAll(closeHireTests);

it("reads the columns once for everyone and every planned hire", async () => {
  // Given a planned hire, and a reader who sees the whole hiring plan with its drafts
  await draftHire();
  const queries: string[] = [];
  const counted = createDatabase(test.connection.$client, {
    logQuery: (query) => {
      queries.push(query);
    },
  });

  // When People is read
  const read = await readPeople(
    counted,
    actorFor(
      { id: editor.id, name: "Fictional Editor", email: "" },
      "workforce-administrator",
    ),
  );

  // Then its hires are there, and the columns were read once
  expect(read.people.some(({ kind }) => kind === "planned-hire")).toBe(true);
  expect(
    queries.filter((query) => /from "[a-z_]+"\."fields"/u.test(query)),
  ).toHaveLength(1);
});
