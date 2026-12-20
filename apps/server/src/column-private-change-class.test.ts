// SPDX-License-Identifier: Apache-2.0

// Integration tests that a private change to a column keeps the column out of sight, and its draft
// beyond reach but for the reader's own change, where the submitted draft it stands over is in a
// class the reader doesn't see.

import type { Field, Unpublished } from "@fathom/shared";
import { afterAll, beforeAll, beforeEach, expect, it } from "vitest";
import { unique } from "./test-app.ts";
import {
  approver,
  closeColumnDraftTests,
  editor,
  startColumnDraftTests,
  test,
} from "./test-column-drafts.ts";

beforeAll(startColumnDraftTests);
afterAll(closeColumnDraftTests);

let id: string;
let secret: string;

// A note column drafted to be added, Personal, changed privately by the editor, who sees Personal
// but not Confidential details, then submitted as Confidential by someone else under a new name.
beforeEach(async () => {
  const note = (cookie: string, settings: object, submitted: boolean) =>
    test.request(cookie, "PUT", `/api/people/columns/${id}`, settings, {
      publish: submitted,
    });
  const name = unique("Fictional Note");
  const added = await test.request(
    approver.cookie,
    "POST",
    "/api/people/columns",
    { name, type: "note", visibility: "personal" },
  );
  id = added.json<{ field: Field }>().field.id;
  await test.holdOnly(editor.id, [
    "configuration:edit",
    "configuration:view",
    "data:classify",
    "people:edit",
    "people:view",
    "personal:view",
  ]);
  const own = await note(
    editor.cookie,
    { name, type: "note", visibility: "general" },
    false,
  );
  expect(own.statusCode, own.body).toBe(200);
  secret = unique("Fictional Confidential Note");
  const theirs = await note(
    approver.cookie,
    { name: secret, type: "note", visibility: "confidential" },
    true,
  );
  expect(theirs.statusCode, theirs.body).toBe(200);
});

it("leaves the column out for a reader who doesn't see the submitted draft's class", async () => {
  // When the editor reads People and their unpublished changes
  const people = await test.request(editor.cookie, "GET", "/api/people");
  const unpublished = await test.request(
    editor.cookie,
    "GET",
    "/api/unpublished",
  );

  // Then the column, and its submitted name, are not there
  expect(people.statusCode, people.body).toBe(200);
  expect(
    people.json<{ fields: Field[] }>().fields.map((field) => field.id),
  ).not.toContain(id);
  expect(people.body).not.toContain(secret);
  expect(unpublished.statusCode, unpublished.body).toBe(200);
  expect(
    unpublished
      .json<Unpublished>()
      .changes.find((change) => change.key === `field ${id}`),
  ).toMatchObject({ subject: "a column" });
  expect(unpublished.body).not.toContain(secret);
});

const column = () => `/api/people/columns/${id}`;
const changed = () => ({
  name: unique("Fictional Note"),
  type: "note",
  visibility: "general",
});

it("discards only the reader's own private change, the submitted draft staying", async () => {
  // When the editor discards the column's draft
  const discarded = await test.request(
    editor.cookie,
    "DELETE",
    `${column()}/draft`,
    undefined,
    { publish: false },
  );

  // Then their change is gone, with nothing to undo, and the submitted draft is still there
  expect(discarded.statusCode, discarded.body).toBe(200);
  expect(discarded.json()).toEqual({ changeSetId: null });
  const unpublished = await test.request(
    editor.cookie,
    "GET",
    "/api/unpublished",
  );
  expect(
    unpublished.json<Unpublished>().changes.map((change) => change.key),
  ).not.toContain(`field ${id}`);
  const people = await test.request(approver.cookie, "GET", "/api/people");
  expect(
    people.json<{ fields: Field[] }>().fields.find((field) => field.id === id),
  ).toMatchObject({ name: secret });
});

it.each([
  [
    "removing the column",
    "DELETE",
    column,
    undefined,
    "There is no such column.",
  ],
  ["changing the column", "PUT", column, changed, "There is no such column."],
  [
    "moving the column's class",
    "PUT",
    () => `/api/columns/${id}/class`,
    () => ({ dataClass: "general" }),
    "There is no such column.",
  ],
] as const)(
  "refuses %s to a reader who doesn't see the submitted draft's class",
  async (_, method, url, body, refusal) => {
    // When the editor acts on the column
    const refused = await test.request(editor.cookie, method, url(), body?.(), {
      publish: false,
    });

    // Then the column isn't there for them
    expect(refused.statusCode, refused.body).toBe(404);
    expect(refused.json<{ error: string }>().error).toBe(refusal);
  },
);
