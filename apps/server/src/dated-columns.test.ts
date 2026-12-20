// SPDX-License-Identifier: Apache-2.0

// Tests for People columns that change over time against a migrated PostgreSQL server: the setting
// kept once approved, refused on other tables, and fixed once the column is made.

import type { Field } from "@fathom/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  errorOf,
  ok,
  sender,
  startTestApp,
  type TestApp,
  unique,
} from "./test-app.ts";

let test: TestApp;
const send = sender(() => test);

beforeAll(async () => {
  test = await startTestApp();
});

afterAll(async () => {
  await test.close();
});

const editor = () => test.signedIn("workforce-administrator");

const column = (name: string, body: object = {}) => ({
  name,
  type: "text",
  visibility: "general",
  ...body,
});

const fieldsOf = async (cookie: string) =>
  (await ok<{ fields: Field[] }>(await send(cookie, "GET", "/api/people")))
    .fields;

describe("a column that changes over time", () => {
  it("keeps the setting once approved", async () => {
    // Given a People column added to change over time
    const { cookie } = await editor();
    const name = unique("Fictional Desk");
    const { field } = await ok<{ field: Field }>(
      await send(
        cookie,
        "POST",
        "/api/people/columns",
        column(name, { dated: true }),
      ),
      201,
    );
    expect(field.dated).toBe(true);

    // When it is approved
    await test.approveLists();

    // Then People reads it as changing over time
    expect((await fieldsOf(cookie)).find(({ id }) => id === field.id)).toEqual(
      expect.objectContaining({ name, dated: true }),
    );
  });

  it("is refused on any table but People", async () => {
    const { cookie } = await test.signedIn("product-manager");
    const response = await send(
      cookie,
      "POST",
      "/api/features/columns",
      column(unique("Fictional Demo"), { dated: true }),
    );
    expect(response.statusCode).toBe(400);
    expect(errorOf(response)).toBe("Only a People column changes over time.");
  });

  it("can't be turned on or off once the column is made, but is kept by a change naming it or not", async () => {
    // Given an approved column that doesn't change over time
    const { cookie } = await editor();
    const name = unique("Fictional Badge");
    const { field } = await ok<{ field: Field }>(
      await send(cookie, "POST", "/api/people/columns", column(name)),
      201,
    );
    await test.approveLists();
    const path = `/api/people/columns/${field.id}`;

    // When a change turns it on
    const turned = await send(
      cookie,
      "PUT",
      path,
      column(name, { dated: true }),
    );

    // Then it is refused, while changes naming the setting as it is, or not at all, are kept
    expect(turned.statusCode).toBe(400);
    expect(errorOf(turned)).toBe(
      "A column can't start or stop changing over time.",
    );
    await ok(await send(cookie, "PUT", path, column(name, { dated: false })));
    await ok(await send(cookie, "PUT", path, column(`${name} 2`)));
  });
});
