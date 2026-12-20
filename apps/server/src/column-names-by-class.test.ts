// SPDX-License-Identifier: Apache-2.0

// Integration tests that a column a reader's class doesn't reach is never named to them: not in the
// change history, not by a refusal, and not in their unpublished changes.

import type { Field, Unpublished } from "@fathom/shared";
import { afterAll, afterEach, beforeAll, beforeEach, expect, it } from "vitest";
import { unique } from "./test-app.ts";
import {
  approver,
  closeColumnDraftTests,
  decide,
  editor,
  startColumnDraftTests,
  test,
} from "./test-column-drafts.ts";

beforeAll(startColumnDraftTests);
afterAll(closeColumnDraftTests);

// The editor sees People's columns and Personal details, but not Confidential ones.
beforeEach(async () => {
  await test.holdOnly(editor.id, [
    "configuration:edit",
    "configuration:view",
    "data:classify",
    "people:edit",
    "people:view",
    "personal:view",
  ]);
});

afterEach(async () => {
  const discarded = await test.request(
    editor.cookie,
    "POST",
    "/api/unpublished/discard",
  );
  expect(discarded.statusCode, discarded.body).toBe(200);
});

// A note column on People, added and approved by someone who sees every class.
async function liveNote(name: string, visibility: string): Promise<string> {
  const added = await test.request(
    approver.cookie,
    "POST",
    "/api/people/columns",
    { name, type: "note", visibility },
  );
  expect(added.statusCode, added.body).toBe(201);
  const { id } = added.json<{ field: Field }>().field;
  const approved = await decide("approval", { columns: [id] });
  expect(approved.statusCode, approved.body).toBe(200);
  return id;
}

const moveClass = async (id: string, to: string) => {
  const moved = await test.request(
    approver.cookie,
    "PUT",
    `/api/columns/${id}/class`,
    { dataClass: to },
  );
  expect(moved.statusCode, moved.body).toBe(200);
};

const historyOf = async (cookie: string) => {
  const read = await test.request(cookie, "GET", "/api/changes");
  expect(read.statusCode, read.body).toBe(200);
  return read.body;
};

it("leaves a column's changes out of the history once it moves to a class the reader doesn't see", async () => {
  // Given a General column, since moved to Confidential
  const secret = unique("Fictional Secret");
  const id = await liveNote(secret, "general");
  await moveClass(id, "confidential");

  // When the editor and the approver read the change history
  const editors = await historyOf(editor.cookie);
  const approvers = await historyOf(approver.cookie);

  // Then only the approver's names it
  expect(editors).not.toContain(secret);
  expect(approvers).toContain(secret);
});

it("leaves a column's changes made while it was Confidential out of the history once it is General", async () => {
  // Given a Confidential column, renamed, then moved to General
  const secret = unique("Fictional Secret");
  const id = await liveNote(secret, "confidential");
  const renamed = await test.request(
    approver.cookie,
    "PUT",
    `/api/people/columns/${id}`,
    {
      name: unique("Fictional Note"),
      type: "note",
      visibility: "confidential",
    },
  );
  expect(renamed.statusCode, renamed.body).toBe(200);
  expect((await decide("approval", { columns: [id] })).statusCode).toBe(200);
  await moveClass(id, "general");

  // When the editor reads the change history
  const read = await historyOf(editor.cookie);

  // Then it doesn't give the column's Confidential name
  expect(read).not.toContain(secret);
});

it("leaves a drafted column's changes out of the history once its draft moves to a class the reader doesn't see", async () => {
  // Given a General column drafted to be added, whose draft then renames it and moves it to
  // Confidential
  const generalName = unique("Fictional Note");
  const confidentialName = unique("Fictional Secret");
  const added = await test.request(
    approver.cookie,
    "POST",
    "/api/people/columns",
    { name: generalName, type: "note", visibility: "general" },
  );
  expect(added.statusCode, added.body).toBe(201);
  const { id } = added.json<{ field: Field }>().field;
  const moved = await test.request(
    approver.cookie,
    "PUT",
    `/api/people/columns/${id}`,
    { name: confidentialName, type: "note", visibility: "confidential" },
  );
  expect(moved.statusCode, moved.body).toBe(200);

  // When the editor and the approver read the change history
  const read = await historyOf(editor.cookie);
  const approvers = await historyOf(approver.cookie);

  // Then only the approver's gives the column's names, General or Confidential
  expect(read).not.toContain(generalName);
  expect(read).not.toContain(confidentialName);
  expect(approvers).toContain(confidentialName);
});

it("leaves the rejection of a Confidential column's draft out of the history of a reader who doesn't see Confidential", async () => {
  // Given a Confidential column drafted to be added, and rejected
  const added = await test.request(
    approver.cookie,
    "POST",
    "/api/people/columns",
    {
      name: unique("Fictional Note"),
      type: "note",
      visibility: "confidential",
    },
  );
  expect(added.statusCode, added.body).toBe(201);
  const { id } = added.json<{ field: Field }>().field;
  const reason = unique("Fictional Reason");
  const rejected = await decide("rejection", { columns: [id], reason });
  expect(rejected.statusCode, rejected.body).toBe(200);

  // When the editor reads the change history
  const read = await historyOf(editor.cookie);

  // Then it doesn't give the reason
  expect(read).not.toContain(reason);
});

it.each([
  [
    "changing",
    "PUT",
    (name: string) => ({ name, type: "note", visibility: "general" }),
  ],
  ["removing", "DELETE", () => undefined],
] as const)(
  "answers %s a Confidential column as for a column that isn't there",
  async (_doing, method, body) => {
    // Given a Confidential column
    const secret = unique("Fictional Secret");
    const id = await liveNote(secret, "confidential");

    // When the editor changes or removes it
    const refused = await test.request(
      editor.cookie,
      method,
      `/api/people/columns/${id}`,
      body(unique("Fictional Note")),
    );

    // Then there is no such column
    expect(refused.statusCode, refused.body).toBe(404);
    expect(refused.body).not.toContain(secret);
  },
);

// The editor's private change to a General column, which then moves to Confidential.
async function privateChangeMovedPast(): Promise<{
  id: string;
  secret: string;
}> {
  const id = await liveNote(unique("Fictional Note"), "general");
  const secret = unique("Fictional Secret");
  const changed = await test.request(
    editor.cookie,
    "PUT",
    `/api/people/columns/${id}`,
    { name: secret, type: "note", visibility: "general" },
    { publish: false },
  );
  expect(changed.statusCode, changed.body).toBe(200);
  await moveClass(id, "confidential");
  return { id, secret };
}

it("refuses publishing a change to a column since moved past the editor's class without naming it", async () => {
  // Given the editor's private change to a column since moved to Confidential
  const { secret } = await privateChangeMovedPast();

  // When they publish it
  const refused = await test.request(
    editor.cookie,
    "POST",
    "/api/unpublished/publish",
    {},
  );

  // Then it is a change to a column, which no longer fits
  expect(refused.statusCode, refused.body).toBe(409);
  expect(refused.json<{ error: string }>().error).toBe(
    "The change to a column conflicts with changes made since. Change or discard that change, then submit again.",
  );
  expect(refused.body).not.toContain(secret);
});

it("names a column since moved past the reader's class only as a column among their unpublished changes", async () => {
  // Given the editor's private change to a column since moved to Confidential
  const { id, secret } = await privateChangeMovedPast();

  // When they read their unpublished changes
  const unpublished = await test.request(
    editor.cookie,
    "GET",
    "/api/unpublished",
  );

  // Then the change is to "a column"
  expect(unpublished.statusCode, unpublished.body).toBe(200);
  expect(
    unpublished
      .json<Unpublished>()
      .changes.find((change) => change.key === `field ${id}`),
  ).toMatchObject({ subject: "a column" });
  expect(unpublished.body).not.toContain(secret);
});

it("lets an editor who sees a Personal column, but doesn't change Personal details, undo drafting it", async () => {
  // Given the editor's draft of a Personal column
  const added = await test.request(
    editor.cookie,
    "POST",
    "/api/people/columns",
    {
      name: unique("Fictional Note"),
      type: "note",
      visibility: "personal",
    },
  );
  expect(added.statusCode, added.body).toBe(201);
  const { changeSetId } = added.json<{ changeSetId: string }>();

  // When they undo it
  const undone = await test.request(
    editor.cookie,
    "POST",
    `/api/undo/${changeSetId}`,
  );

  // Then it is undone, as it was drafted, with sight of the class alone
  expect(undone.statusCode, undone.body).toBe(200);
});

it("answers discarding a draft of a column since moved past its maker's class as for a draft that isn't there", async () => {
  // Given the editor's submitted draft of a General column, which then moves to Confidential
  const id = await liveNote(unique("Fictional Note"), "general");
  const secret = unique("Fictional Secret");
  const drafted = await test.request(
    editor.cookie,
    "PUT",
    `/api/people/columns/${id}`,
    { name: secret, type: "note", visibility: "general" },
  );
  expect(drafted.statusCode, drafted.body).toBe(200);
  await moveClass(id, "confidential");

  // When the editor discards it
  const refused = await test.request(
    editor.cookie,
    "DELETE",
    `/api/people/columns/${id}/draft`,
  );

  // Then there is no such draft, and it waits for an approver who sees the column
  expect(refused.statusCode, refused.body).toBe(404);
  expect(refused.json<{ error: string }>().error).toBe(
    "There is no such draft.",
  );
  const rejected = await decide("rejection", {
    columns: [id],
    reason: "Fictional reason",
  });
  expect(rejected.statusCode, rejected.body).toBe(200);
});

it("refuses a lookup showing a column the editor doesn't see without naming it", async () => {
  // Given a Record column linking to People, and a Confidential column
  const secret = unique("Fictional Secret");
  const shown = await liveNote(secret, "confidential");
  const via = await test.request(
    approver.cookie,
    "POST",
    "/api/people/columns",
    {
      name: unique("Fictional Mentor"),
      type: "record",
      linkedTable: "people",
      visibility: "general",
    },
  );
  expect(via.statusCode, via.body).toBe(201);
  const viaId = via.json<{ field: Field }>().field.id;
  expect((await decide("approval", { columns: [viaId] })).statusCode).toBe(200);

  // When the editor drafts a lookup showing it
  const refused = await test.request(
    editor.cookie,
    "POST",
    "/api/people/columns",
    {
      name: unique("Fictional Lookup"),
      type: "lookup",
      visibility: "general",
      lookupVia: viaId,
      lookupShows: shown,
    },
  );

  // Then they are asked to choose another column
  expect(refused.statusCode, refused.body).toBe(400);
  expect(refused.body).toContain("Choose a column of the table it links to.");
  expect(refused.body).not.toContain(secret);
});
