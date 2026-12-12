// SPDX-License-Identifier: Apache-2.0

// Integration tests that reading People, its planned hires included, reads the columns and the
// built-in lists once, against a migrated PostgreSQL server.

import { createDatabase } from "@fathom/db";
import { afterAll, beforeAll, expect, it } from "vitest";
import { actorFor } from "./access.ts";
import { createPeopleAccess } from "./data/people-access.ts";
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

// A reader who sees the whole hiring plan with its drafts.
const administrator = () =>
  actorFor(
    { id: editor.id, name: "Fictional Editor", email: "" },
    "workforce-administrator",
  );

// A database that keeps every query made through it, with its parameters.
function counting() {
  const queries: { text: string; params: unknown[] }[] = [];
  const database = createDatabase(test.connection.$client, {
    logQuery: (text, params) => {
      queries.push({ text, params });
    },
  });
  return { database, queries };
}

const readsDrafts = (text: string) =>
  /^select .* from "[a-z_]+"\."drafts"/u.test(text);

it("reads the columns once for everyone and every planned hire", async () => {
  // Given a planned hire
  await draftHire();
  const { database, queries } = counting();

  // When People is read
  const read = await readPeople(database, administrator());

  // Then its hires are there, and the columns were read once
  expect(read.people.some(({ kind }) => kind === "planned-hire")).toBe(true);
  expect(
    queries.filter(({ text }) => /from "[a-z_]+"\."fields"/u.test(text)),
  ).toHaveLength(1);
});

it("reads each built-in list's visibility once for everyone and every planned hire", async () => {
  // Given a planned hire
  await draftHire();
  const { database, queries } = counting();

  // When People is read
  await readPeople(database, administrator());

  // Then the positions' and hiring states' visibility were each read once
  expect(
    queries
      .filter(({ text }) =>
        /^select "visibility" from "[a-z_]+"\."lists" where/u.test(text),
      )
      .map(({ params }) => params),
  ).toEqual([["positions"], ["hiring-states"]]);
});

it("reads People's rows and columns as of one moment, the columns' drafts once", async () => {
  // Given a planned hire
  await draftHire();
  const { database, queries } = counting();

  // When People's page reads its rows and columns
  const read = await createPeopleAccess(database).read(administrator());

  // Then both come from one read-only transaction, which read the columns' drafts once
  expect(read.order.length).toBeGreaterThan(0);
  expect(
    queries.filter(({ text }) => text.startsWith("begin isolation level")),
  ).toHaveLength(1);
  expect(
    queries.filter(
      ({ text, params }) => readsDrafts(text) && params.includes("field"),
    ),
  ).toHaveLength(1);
});
