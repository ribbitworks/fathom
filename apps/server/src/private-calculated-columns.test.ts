// SPDX-License-Identifier: Apache-2.0

// Tests for calculated columns on private pages, against a PostgreSQL server of their own: the
// wiring of their checks on adding a column that works out from the page's own columns, never given
// a value, the columns they use kept while they do, and undoing changes to them.

import { type PrivatePage, startingRoles } from "@fathom/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  errorOf,
  startTestApp,
  type TestApp,
  type TestUser,
  unique,
} from "./test-app.ts";
import {
  pageUrl,
  privatePageHelpers,
  type SavedPage,
} from "./test-private-pages.ts";

let test: TestApp;

beforeAll(async () => {
  test = await startTestApp();
});

afterAll(async () => {
  await test.close();
});

const { sent, makePage, undo, undone, read } = privatePageHelpers(() => test);

const maker = () => test.signedIn("workforce-administrator");

const weeksAfter = (
  column: string,
  {
    weeks = 2,
    name = unique("Fictional Kick-off"),
    visibility = "general",
  } = {},
) => ({
  name,
  type: "calculated_date",
  visibility,
  calculation: {
    start: { column },
    add: { length: { amount: weeks, unit: "wk" } },
  },
});
const twoWeeksAfter = (column: string) => weeksAfter(column);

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

// Adds a column the server takes, and gives the page as it then is.
const added = (as: TestUser, page: PrivatePage, column: object) =>
  sent<SavedPage>(as, "POST", `${pageUrl(page)}/columns`, column, 201);

const namesOf = (page: PrivatePage) => page.columns.map(({ name }) => name);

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

describe("undoing a change to a private page's calculated column", () => {
  it("puts back a removed page with its calculated columns", async () => {
    // Given a page with many calculated dates from its Date column, so some are made before it
    // in any order the removal records them
    const as = await maker();
    const { page, award } = await datedPage(as);
    for (let weeks = 1; weeks <= 10; weeks++) {
      await added(as, page, weeksAfter(award, { weeks }));
    }
    const before = namesOf(await read(as, page));

    // When the page is removed, and the removal undone
    const { changeSetId } = await sent<{ changeSetId: string }>(
      as,
      "DELETE",
      pageUrl(page),
    );
    await undone(as, changeSetId);

    // Then the page is back with every column
    expect(namesOf(await read(as, page))).toEqual(before);
  });

  it("puts back the calculation a change replaced", async () => {
    // Given a calculated date changed from two weeks after its Date column to three
    const as = await maker();
    const { page, award } = await datedPage(as);
    const column = weeksAfter(award);
    const id = String((await added(as, page, column)).page.columns.at(-1)?.id);
    const { changeSetId } = await sent<SavedPage>(
      as,
      "PUT",
      `${pageUrl(page)}/columns/${id}`,
      weeksAfter(award, { weeks: 3, name: column.name }),
    );

    // When the change is undone
    await undone(as, changeSetId);

    // Then it works out two weeks after its Date column again
    const back = (await read(as, page)).columns.find((each) => each.id === id);
    expect(back?.calculation).toEqual(column.calculation);
  });

  it("refuses putting back a calculation whose Date column is gone, as a conflict", async () => {
    // Given a calculated date moved from Award to another Date column, and Award then removed
    const as = await maker();
    const { page, award } = await datedPage(as);
    const column = weeksAfter(award);
    const id = String((await added(as, page, column)).page.columns.at(-1)?.id);
    const withDue = await added(as, page, {
      name: "Due",
      type: "date",
      visibility: "general",
    });
    const due = String(withDue.page.columns.at(-1)?.id);
    const { changeSetId } = await sent<SavedPage>(
      as,
      "PUT",
      `${pageUrl(page)}/columns/${id}`,
      weeksAfter(due, { name: column.name }),
    );
    await sent<SavedPage>(as, "DELETE", `${pageUrl(page)}/columns/${award}`);

    // When the move is undone
    const undoing = await undo(as, changeSetId);

    // Then it is refused, naming what its start needs
    expect([undoing.statusCode, errorOf(undoing)]).toEqual([
      409,
      "Start needs to be a Date column",
    ]);
  });

  it("is taken off with its Date column once hidden, and put back hidden by Undo", async () => {
    // Given a Confidential calculated date from a General Date column, and its maker no longer
    // seeing Confidential details
    const as = await maker();
    const { page, award } = await datedPage(as);
    const column = weeksAfter(award, { visibility: "confidential" });
    await added(as, page, column);
    const everything = startingRoles["workforce-administrator"].permissions;
    await test.holdOnly(
      as.id,
      everything.filter(
        (permission) => !permission.startsWith("confidential:"),
      ),
    );

    // When the Date column is removed, and the removal undone
    const removed = await sent<SavedPage>(
      as,
      "DELETE",
      `${pageUrl(page)}/columns/${award}`,
    );
    expect(namesOf(removed.page)).toEqual(["Title"]);
    await undone(as, removed.changeSetId);

    // Then the Date column is back, and the calculated date with it once its maker sees it again
    expect(namesOf(await read(as, page))).toEqual(["Title", "Award"]);
    await test.holdOnly(as.id, everything);
    expect(namesOf(await read(as, page))).toEqual([
      "Title",
      "Award",
      column.name,
    ]);
  });
});

describe("a private page's Date column used by a calculated column", () => {
  it("is refused a stricter class than the calculated column", async () => {
    // Given a General calculated date from a page's General Date column
    const as = await maker();
    const { page, award } = await datedPage(as);
    const column = twoWeeksAfter(award);
    await added(as, page, column);

    // When the Date column is moved to Personal
    const moved = await test.request(
      as.cookie,
      "PUT",
      `${pageUrl(page)}/columns/${award}`,
      { name: "Award", type: "date", visibility: "personal" },
    );

    // Then it is refused, naming the calculated date
    expect([moved.statusCode, errorOf(moved)]).toEqual([
      409,
      `${column.name} works out from Award, so give ${column.name} that class first`,
    ]);
  });
});
