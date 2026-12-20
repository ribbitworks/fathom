// SPDX-License-Identifier: Apache-2.0

// Tests for saved views on People's drafted columns, against a PostgreSQL server of its own: which
// views a column's draft lets a role save, and how one it leaves unusable names the column.

import type { SavedView } from "@fathom/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { errorOf, startTestApp, type TestApp, unique } from "./test-app.ts";

let test: TestApp;

beforeAll(async () => {
  test = await startTestApp();
});

afterAll(async () => {
  await test.close();
});

// A live People column on a live General list, with a live Confidential list to draft it onto, made
// by an editor.
async function liveListColumn(name: string) {
  const editor = await test.signedIn("workforce-administrator");
  const list = async (visibility: string) => {
    const { list: made } = (
      await test.request(editor.cookie, "POST", "/api/lists", {
        name: unique("Fictional List"),
        visibility,
      })
    ).json<{ list: { id: string } }>();
    await test.request(editor.cookie, "POST", `/api/lists/${made.id}/choices`, {
      choices: [{ label: "Fictional A" }],
    });
    return made.id;
  };
  const general = await list("general");
  const confidential = await list("confidential");
  await test.approveLists();
  const { field } = (
    await test.request(editor.cookie, "POST", "/api/people/columns", {
      name,
      listId: general,
    })
  ).json<{ field: { id: string } }>();
  await test.approveLists();
  return { editor, field, confidential };
}

describe("a saved view on a drafted column", () => {
  it("is saved by the column's maker, who sees it, and read back whole", async () => {
    // Given the maker of a column only drafted to be added
    const { cookie } = await test.signedIn("workforce-administrator");
    const { field } = (
      await test.request(cookie, "POST", "/api/people/columns", {
        name: unique("Fictional Review"),
        type: "date",
        visibility: "general",
      })
    ).json<{ field: { id: string } }>();

    // When they save a personal view filtering by it
    const definition = { filters: { [field.id]: { empty: true } } };
    const saved = await test.request(cookie, "POST", "/api/views/people", {
      name: unique("Fictional Reviewed"),
      scope: "personal",
      definition,
    });

    // Then it is saved, and read back with its filter
    expect(saved.statusCode).toBe(201);
    const { view } = saved.json<{ view: SavedView }>();
    const read = (await test.request(cookie, "GET", "/api/views/people")).json<
      SavedView[]
    >();
    expect(read.find(({ id }) => id === view.id)?.definition).toEqual(
      definition,
    );
  });

  it("is refused to a role that doesn't see the stricter class a live column's draft gives it", async () => {
    // Given a live column on a General list, drafted to draw on a Confidential one
    const name = unique("Fictional Grade");
    const { editor, field, confidential } = await liveListColumn(name);
    const drafted = await test.request(
      editor.cookie,
      "PUT",
      `/api/people/columns/${field.id}`,
      { name, listId: confidential },
    );
    expect(drafted.statusCode, drafted.body).toBe(200);

    // When a role that sees Personal details but not Confidential ones saves a view filtering by it
    const reader = await test.signedIn(["people:view", "personal:view"]);
    const saved = await test.request(
      reader.cookie,
      "POST",
      "/api/views/people",
      {
        name: unique("Fictional Graded"),
        scope: "personal",
        definition: { filters: { [field.id]: { empty: true } } },
      },
    );

    // Then it is refused
    expect(saved.statusCode, saved.body).toBe(400);
    expect(errorOf(saved)).toBe("Choose only columns this role can see.");
  });

  it("names a live column by its live name to one whose view it leaves, not by its drafted one", async () => {
    // Given a reader's view filtering by a live column on a General list
    const name = unique("Fictional Level");
    const { editor, field, confidential } = await liveListColumn(name);
    const reader = await test.signedIn(["people:view", "personal:view"]);
    const saved = await test.request(
      reader.cookie,
      "POST",
      "/api/views/people",
      {
        name: unique("Fictional Levelled"),
        scope: "personal",
        definition: { filters: { [field.id]: { empty: true } } },
      },
    );
    expect(saved.statusCode, saved.body).toBe(201);
    const { view } = saved.json<{ view: SavedView }>();

    // When the column is drafted onto a Confidential list under a new name
    const renamed = unique("Fictional Secret Level");
    const drafted = await test.request(
      editor.cookie,
      "PUT",
      `/api/people/columns/${field.id}`,
      { name: renamed, listId: confidential },
    );
    expect(drafted.statusCode, drafted.body).toBe(200);

    // Then the reader's view lists the column as missing by its live name only
    const listed = (
      await test.request(reader.cookie, "GET", "/api/views/people")
    ).json<{ id: string; missing?: { columns: string[] } }[]>();
    expect(listed.find(({ id }) => id === view.id)?.missing?.columns).toEqual([
      name,
    ]);
  });

  it("is saved on a live column drafted to be taken out, which is still there", async () => {
    // Given a live column drafted to be taken out
    const editor = await test.signedIn("workforce-administrator");
    const { field } = (
      await test.request(editor.cookie, "POST", "/api/people/columns", {
        name: unique("Fictional Badge"),
        type: "text",
        visibility: "general",
      })
    ).json<{ field: { id: string } }>();
    await test.approveLists();
    const removed = await test.request(
      editor.cookie,
      "DELETE",
      `/api/people/columns/${field.id}`,
    );
    expect(removed.statusCode, removed.body).toBe(200);

    // When its drafter saves a view filtering by it
    const saved = await test.request(
      editor.cookie,
      "POST",
      "/api/views/people",
      {
        name: unique("Fictional Badged"),
        scope: "personal",
        definition: { filters: { [field.id]: { empty: true } } },
      },
    );

    // Then it is saved
    expect(saved.statusCode, saved.body).toBe(201);
  });
});
