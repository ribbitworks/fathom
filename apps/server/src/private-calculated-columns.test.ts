// SPDX-License-Identifier: Apache-2.0

// Tests for calculated columns on private pages, against a PostgreSQL server of their own: the
// wiring of their checks on adding a column that works out from the page's own columns, never given
// a value, the columns they use kept while they do, and undoing changes to them.

import { columnOrders } from "@fathom/db";
import { type PrivatePage, startingRoles, named } from "@fathom/shared";
import { eq } from "drizzle-orm";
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
      "Start needs to be a Date column.",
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
      `${named("Award")} is Personal, so ${named(column.name)} needs that class or a stricter one.`,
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
      `${named(String(field?.name))} uses ${named("Award")}, so change or remove ${named(String(field?.name))} first.`,
    ]);
  });

  it("names the left-most of the columns using it, whatever their identifiers", async () => {
    // Given two calculated dates from a page's Date column, placed against their identifiers' order
    const as = await maker();
    const { page, award } = await datedPage(as);
    const ids: string[] = [];
    for (const weeks of [2, 3]) {
      const { page: now } = await added(as, page, weeksAfter(award, { weeks }));
      ids.push(String(now.columns.at(-1)?.id));
    }
    const [first, second] = ids.toSorted().toReversed();
    await test.connection
      .update(columnOrders)
      .set({
        keys: [
          String(page.columns[0]?.id),
          award,
          String(first),
          String(second),
        ],
      })
      .where(eq(columnOrders.tableName, `private:${page.id}`));
    const leftMost = (await read(as, page)).columns.find(
      ({ id }) => id === first,
    )?.name;

    // When the Date column is removed
    const removed = await test.request(
      as.cookie,
      "DELETE",
      `${pageUrl(page)}/columns/${award}`,
    );

    // Then it is refused, naming the left-most
    expect(errorOf(removed)).toBe(
      `${named(leftMost)} uses ${named("Award")}, so change or remove ${named(leftMost)} first.`,
    );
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
      "Start needs to be a Date column.",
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
      `${named(column.name)} uses ${named("Award")}, so give ${named(column.name)} that class first.`,
    ]);
  });
});

// A page with two Date columns and an Effort column, for a team size or end date.
async function plannedPage(as: TestUser) {
  const general = { visibility: "general" };
  const { page } = await makePage(as, [
    { name: "Title", type: "text", ...general },
    { name: "Kick-off", type: "date", ...general },
    { name: "Finish", type: "date", ...general },
    { name: "Estimate", type: "effort", ...general },
  ]);
  const [, kickOff, finish, estimate] = page.columns.map(({ id }) => id) as [
    string,
    string,
    string,
    string,
  ];
  return { page, kickOff, finish, estimate };
}

const teamSize = (start: string, end: string, effort: string) => ({
  name: unique("Fictional Team"),
  type: "calculated_team_size",
  visibility: "general",
  calculation: {
    start: { column: start },
    end: { column: end },
    effort: { column: effort },
  },
});

const endDate = (start: string, effort: string, team: object) => ({
  name: unique("Fictional Done by"),
  type: "calculated_end_date",
  visibility: "general",
  calculation: { start: { column: start }, effort: { column: effort }, team },
});

describe("a team size or end date on a private page", () => {
  it("is added from the page's own Date and Effort columns", async () => {
    // Given a page with two Date columns and an Effort column
    const as = await maker();
    const { page, kickOff, finish, estimate } = await plannedPage(as);

    // When a team size between the days, and an end date for two people, are added
    const sized = await addColumn(
      as,
      page,
      teamSize(kickOff, finish, estimate),
    );
    const ended = await addColumn(
      as,
      page,
      endDate(kickOff, estimate, { people: 2 }),
    );

    // Then the page has both
    expect([sized.statusCode, ended.statusCode], ended.body).toEqual([
      201, 201,
    ]);
    const { page: after } = ended.json<{ page: PrivatePage }>();
    expect(after.columns.slice(-2).map(({ type }) => type)).toEqual([
      "calculated_team_size",
      "calculated_end_date",
    ]);
  });

  it("is refused from another page's Effort column", async () => {
    // Given two pages, each with an Effort column
    const as = await maker();
    const { page, kickOff, finish } = await plannedPage(as);
    const { estimate: elsewhere } = await plannedPage(as);

    // When a team size on the first works from the second's
    const added = await addColumn(
      as,
      page,
      teamSize(kickOff, finish, elsewhere),
    );

    // Then it is refused, naming what its effort needs
    expect([added.statusCode, errorOf(added)]).toEqual([
      400,
      "Effort needs to be an Effort column.",
    ]);
  });

  it("is refused a change that makes it work from itself", async () => {
    // Given an end date for two people, and a team size running to it
    const as = await maker();
    const { page, kickOff, estimate } = await plannedPage(as);
    const ending = endDate(kickOff, estimate, { people: 2 });
    const ends = String(
      (await added(as, page, ending)).page.columns.at(-1)?.id,
    );
    const sized = await added(as, page, teamSize(kickOff, ends, estimate));
    const size = String(sized.page.columns.at(-1)?.id);

    // When the end date is changed to take its team from that team size
    const changed = await test.request(
      as.cookie,
      "PUT",
      `${pageUrl(page)}/columns/${ends}`,
      { ...endDate(kickOff, estimate, { column: size }), name: ending.name },
    );

    // Then it is refused, naming it
    expect([changed.statusCode, errorOf(changed)]).toEqual([
      400,
      `${named(ending.name)} can't use itself.`,
    ]);
  });

  it("puts back a removed page whose team columns work from one another", async () => {
    // Given a team size working from a calculated date, and end dates taking their team from it,
    // so some are made before what they work from in any order the removal records them
    const as = await maker();
    const { page, kickOff, finish, estimate } = await plannedPage(as);
    const start = (await added(as, page, weeksAfter(kickOff))).page.columns.at(
      -1,
    );
    const sized = await added(
      as,
      page,
      teamSize(String(start?.id), finish, estimate),
    );
    const size = String(sized.page.columns.at(-1)?.id);
    for (let each = 0; each < 6; each++) {
      await added(as, page, endDate(kickOff, estimate, { column: size }));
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

  it("refuses putting back a change that brings back a loop, naming the column that closes it", async () => {
    // Given a team size moved from running to an end date to running to Finish, and then the end
    // date taking its team from it
    const as = await maker();
    const { page, kickOff, finish, estimate } = await plannedPage(as);
    const ending = endDate(kickOff, estimate, { people: 2 });
    const ends = String(
      (await added(as, page, ending)).page.columns.at(-1)?.id,
    );
    const sizing = teamSize(kickOff, ends, estimate);
    const size = String(
      (await added(as, page, sizing)).page.columns.at(-1)?.id,
    );
    const { changeSetId } = await sent<SavedPage>(
      as,
      "PUT",
      `${pageUrl(page)}/columns/${size}`,
      { ...teamSize(kickOff, finish, estimate), name: sizing.name },
    );
    await sent<SavedPage>(as, "PUT", `${pageUrl(page)}/columns/${ends}`, {
      ...endDate(kickOff, estimate, { column: size }),
      name: ending.name,
    });

    // When the team size's move is undone
    const undoing = await undo(as, changeSetId);

    // Then it is refused, naming the end date
    expect([undoing.statusCode, errorOf(undoing)]).toEqual([
      409,
      `${named(ending.name)} uses ${named(sizing.name)}, so change or remove ${named(ending.name)} first.`,
    ]);
  });

  it("is taken off with the chain it heads once hidden, and put back hidden by Undo", async () => {
    // Given a Confidential date and team size from a General Date column, a Confidential end date
    // from both, and their maker no longer seeing Confidential details
    const as = await maker();
    const { page, kickOff, finish, estimate } = await plannedPage(as);
    const confidential = { visibility: "confidential" };
    const kickOffAgain = weeksAfter(finish, confidential);
    const again = String(
      (await added(as, page, kickOffAgain)).page.columns.at(-1)?.id,
    );
    const sizing = { ...teamSize(kickOff, finish, estimate), ...confidential };
    const size = String(
      (await added(as, page, sizing)).page.columns.at(-1)?.id,
    );
    const ending = {
      ...endDate(again, estimate, { column: size }),
      ...confidential,
    };
    await added(as, page, ending);
    const everything = startingRoles["workforce-administrator"].permissions;
    await test.holdOnly(
      as.id,
      everything.filter(
        (permission) => !permission.startsWith("confidential:"),
      ),
    );

    // When Finish is removed, and, once they see Confidential details again, the removal undone
    const removed = await sent<SavedPage>(
      as,
      "DELETE",
      `${pageUrl(page)}/columns/${finish}`,
    );
    await test.holdOnly(as.id, everything);
    const taken = namesOf(await read(as, page));
    await undone(as, removed.changeSetId);

    // Then the columns following Finish went with it, and are back with it
    expect(taken).toEqual(["Title", "Kick-off", "Estimate"]);
    expect(namesOf(await read(as, page))).toEqual([
      "Title",
      "Kick-off",
      "Finish",
      "Estimate",
      kickOffAgain.name,
      sizing.name,
      ending.name,
    ]);
  });
});
