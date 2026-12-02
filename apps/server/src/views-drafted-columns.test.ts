// SPDX-License-Identifier: Apache-2.0

// Tests for saved views on People's drafted columns, against a PostgreSQL server of its own: a view
// filtering by a column its maker sees only as a draft is saved and read back.

import type { SavedView } from "@fathom/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { startTestApp, type TestApp, unique } from "./test-app.ts";

let test: TestApp;

beforeAll(async () => {
  test = await startTestApp();
});

afterAll(async () => {
  await test.close();
});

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
});
