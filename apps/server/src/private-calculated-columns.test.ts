// SPDX-License-Identifier: Apache-2.0

// Tests for calculated columns on private pages, against a PostgreSQL server of their own: the
// wiring of their checks on adding a column that works out from the page's own columns, never given
// a value, and the columns they use kept while they do.

import type { PrivatePage } from "@fathom/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  errorOf,
  startTestApp,
  type TestApp,
  type TestUser,
  unique,
} from "./test-app.ts";
import { pageUrl, privatePageHelpers } from "./test-private-pages.ts";

let test: TestApp;

beforeAll(async () => {
  test = await startTestApp();
});

afterAll(async () => {
  await test.close();
});

const { sent, makePage } = privatePageHelpers(() => test);

const maker = () => test.signedIn("workforce-administrator");

const twoWeeksAfter = (column: string) => ({
  name: unique("Fictional Kick-off"),
  type: "calculated_date",
  visibility: "general",
  calculation: {
    start: { column },
    add: { length: { amount: 2, unit: "wk" } },
  },
});

// A page with a Date column, of the class given, its id given.
async function datedPage(as: TestUser, visibility = "general") {
  const { page } = await makePage(as, [
    { name: "Title", type: "text", visibility: "general" },
    { name: "Award", type: "date", visibility },
  ]);
  return { page, award: String(page.columns[1]?.id) };
}

const addColumn = (as: TestUser, page: PrivatePage, column: object) =>
  test.request(as.cookie, "POST", `${pageUrl(page)}/columns`, column);

describe("a calculated date on a private page", () => {
  it("is added from the page's own Date column", async () => {
    // Given a page with a Date column
    const as = await maker();
    const { page, award } = await datedPage(as);

    // When a calculated date from it is added
    const added = await addColumn(as, page, twoWeeksAfter(award));

    // Then the page has it, with its calculation
    expect(added.statusCode, added.body).toBe(201);
    const { page: after } = added.json<{ page: PrivatePage }>();
    expect(after.columns.at(-1)).toMatchObject({
      type: "calculated_date",
      calculation: { start: { column: award } },
    });
  });

  it("is refused from another page's Date column", async () => {
    // Given two pages, each with a Date column
    const as = await maker();
    const { page } = await datedPage(as);
    const { award: elsewhere } = await datedPage(as);

    // When a calculated date on the first follows the second's
    const added = await addColumn(as, page, twoWeeksAfter(elsewhere));

    // Then it is refused, naming what its start needs
    expect([added.statusCode, errorOf(added)]).toEqual([
      400,
      "Start needs to be a Date column",
    ]);
  });

  it("is refused in a looser class than the Date column it works out from", async () => {
    // Given a page whose Date column is Personal
    const as = await maker();
    const { page, award } = await datedPage(as, "personal");

    // When a General calculated date from it is added
    const column = twoWeeksAfter(award);
    const added = await addColumn(as, page, column);

    // Then it is refused, naming the class it needs
    expect([added.statusCode, errorOf(added)]).toEqual([
      400,
      `Award is Personal, so ${column.name} needs that class or a stricter one`,
    ]);
  });

  it("is never given a value", async () => {
    // Given a page with a calculated date and a row
    const as = await maker();
    const { page, award } = await datedPage(as);
    const { page: withColumn } = await sent<{ page: PrivatePage }>(
      as,
      "POST",
      `${pageUrl(page)}/columns`,
      twoWeeksAfter(award),
      201,
    );
    const field = String(withColumn.columns.at(-1)?.id);
    const { page: withRow } = await sent<{ page: PrivatePage }>(
      as,
      "POST",
      `${pageUrl(page)}/rows`,
      { texts: { [String(page.columns[0]?.id)]: "Fictional Row" } },
      201,
    );

    // When its row is given a day in it
    const given = await test.request(
      as.cookie,
      "PATCH",
      `${pageUrl(page)}/rows/${String(withRow.rows[0]?.id)}`,
      { days: { [field]: "2027-01-11" } },
    );

    // Then it is refused
    expect(given.statusCode).toBe(400);
  });

  it("keeps the Date column it uses until it no longer does", async () => {
    // Given a calculated date from a page's Date column
    const as = await maker();
    const { page, award } = await datedPage(as);
    const { page: withColumn } = await sent<{ page: PrivatePage }>(
      as,
      "POST",
      `${pageUrl(page)}/columns`,
      twoWeeksAfter(award),
      201,
    );
    const field = withColumn.columns.at(-1);

    // When the Date column is removed
    const removed = await test.request(
      as.cookie,
      "DELETE",
      `${pageUrl(page)}/columns/${award}`,
    );

    // Then it is refused, naming the column that uses it
    expect([removed.statusCode, errorOf(removed)]).toEqual([
      409,
      `${String(field?.name)} works out from Award, so change or remove ${String(field?.name)} first`,
    ]);
  });
});
