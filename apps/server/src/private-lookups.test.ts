// SPDX-License-Identifier: Apache-2.0

// Tests for lookup columns on private pages, against a PostgreSQL server of their own: the wiring of
// their checks on adding, changing, removing and undoing, and how they are hidden once their maker
// no longer sees what they show.

import {
  type Field,
  type PrivatePage,
  startingRoles,
  named,
} from "@fathom/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  errorOf,
  ok,
  startTestApp,
  type TestApp,
  type TestUser,
  unique,
} from "./test-app.ts";
import {
  numberColumn,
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

const mentor = {
  name: "Mentor",
  type: "record",
  visibility: "general",
  linkedTable: "people",
};

const lookupOf = (via: string, shows: string, visibility = "general") => ({
  name: unique("Fictional Lookup"),
  type: "lookup",
  visibility,
  lookupVia: via,
  lookupShows: shows,
});

// A page with a Record column linking to People.
async function mentorPage(as: TestUser) {
  const { page } = await makePage(as, [numberColumn("Number"), mentor]);
  return { page, via: String(page.columns[1]?.id) };
}

const addColumn = (as: TestUser, page: PrivatePage, column: object) =>
  test.request(as.cookie, "POST", `${pageUrl(page)}/columns`, column);

const columnOf = (page: PrivatePage, name: string) =>
  page.columns.find((column) => column.name === name);

// A column of People, drafted and, unless asked not to, approved.
async function peopleColumn(
  as: TestUser,
  visibility = "general",
  approve = true,
): Promise<Field> {
  const { field } = await ok<{ field: Field }>(
    await test.request(as.cookie, "POST", "/api/people/columns", {
      name: unique("Fictional Column"),
      type: "text",
      visibility,
    }),
    201,
  );
  if (approve) await test.approveLists();
  return field;
}

describe("a lookup on a private page", () => {
  it("follows the page's Record column, and comes back with its settings", async () => {
    // Given a page with a Record column
    const as = await maker();
    const { page, via } = await mentorPage(as);

    // When a lookup shows the linked person's name
    const column = lookupOf(via, "preferredName");
    const added = await ok<SavedPage>(await addColumn(as, page, column), 201);

    // Then it keeps what it follows and shows, and the table its Record column links to
    expect(columnOf(added.page, column.name)).toMatchObject({
      type: "lookup",
      lookupVia: via,
      lookupShows: "preferredName",
      linkedTable: "people",
    });
  });

  it("refuses following a Record column on another page", async () => {
    // Given a Record column on one page, and another page
    const as = await maker();
    const { via } = await mentorPage(as);
    const { page } = await mentorPage(as);

    // When a lookup on the other page follows it
    const elsewhere = await addColumn(as, page, lookupOf(via, "preferredName"));

    // Then it is refused
    expect(elsewhere.statusCode).toBe(400);
    expect(errorOf(elsewhere)).toBe("Choose a Record column on this page.");
  });

  it("keeps the Record column it follows from a stricter class than its own", async () => {
    // Given a General lookup following a General Record column
    const as = await maker();
    const { page, via } = await mentorPage(as);
    const column = lookupOf(via, "preferredName");
    await ok<SavedPage>(await addColumn(as, page, column), 201);

    // When the Record column is made Personal
    const moved = await test.request(
      as.cookie,
      "PUT",
      `${pageUrl(page)}/columns/${via}`,
      { ...mentor, visibility: "personal" },
    );

    // Then it is refused, naming the lookup
    expect(moved.statusCode).toBe(409);
    expect(errorOf(moved)).toBe(
      `${named(column.name)} uses ${named("Mentor")}, so give ${named(column.name)} that class first.`,
    );
  });

  it("keeps the Record column it follows from being removed, or its adding undone", async () => {
    // Given a lookup following a Record column added on its own
    const as = await maker();
    const { page } = await makePage(as, [numberColumn("Number")]);
    const madeVia = await ok<SavedPage>(await addColumn(as, page, mentor), 201);
    const via = String(columnOf(madeVia.page, "Mentor")?.id);
    const column = lookupOf(via, "preferredName");
    await ok<SavedPage>(await addColumn(as, page, column), 201);

    // When the Record column is removed, or its adding undone
    const removed = await test.request(
      as.cookie,
      "DELETE",
      `${pageUrl(page)}/columns/${via}`,
    );
    const undoneVia = await undo(as, madeVia.changeSetId);

    // Then each is refused, naming the lookup
    expect(removed.statusCode).toBe(409);
    expect(errorOf(removed)).toBe(
      `${named(column.name)} uses ${named("Mentor")}, so change or remove ${named(column.name)} first.`,
    );
    expect(undoneVia.statusCode).toBe(409);
  });

  it("changes what it shows, and is undone and brought back", async () => {
    // Given a lookup showing a person's name
    const as = await maker();
    const { page, via } = await mentorPage(as);
    const column = lookupOf(via, "preferredName");
    const added = await ok<SavedPage>(await addColumn(as, page, column), 201);
    const id = String(columnOf(added.page, column.name)?.id);
    const url = `${pageUrl(page)}/columns/${id}`;

    // When it is changed to show their start, and the change undone
    const changed = await sent<SavedPage>(as, "PUT", url, {
      ...column,
      visibility: "personal",
      lookupShows: "startDate",
    });
    expect(columnOf(changed.page, column.name)?.lookupShows).toBe("startDate");
    await undone(as, changed.changeSetId);

    // Then it shows their name again; and removed, then undone, it comes back as it was
    expect(columnOf(await read(as, page), column.name)?.lookupShows).toBe(
      "preferredName",
    );
    const removed = await sent<SavedPage>(as, "DELETE", url);
    await undone(as, removed.changeSetId);
    expect(columnOf(await read(as, page), column.name)).toMatchObject({
      lookupVia: via,
      lookupShows: "preferredName",
      linkedTable: "people",
    });
  });

  it("comes back with its page, after the Record column it follows", async () => {
    // Given a page with lookups following its Record column
    const as = await maker();
    const { page, via } = await mentorPage(as);
    const lookups = [
      lookupOf(via, "preferredName"),
      lookupOf(via, "employeeId"),
      lookupOf(via, "preferredName"),
    ];
    for (const lookup of lookups) {
      await ok<SavedPage>(await addColumn(as, page, lookup), 201);
    }

    // When the page is removed, and its removal undone
    const removed = await sent<SavedPage>(as, "DELETE", pageUrl(page));
    await undone(as, removed.changeSetId);

    // Then each lookup is back, following the Record column
    const columns = (await read(as, page)).columns;
    for (const lookup of lookups) {
      expect(columnOf({ ...page, columns }, lookup.name)?.lookupVia).toBe(via);
    }
  });

  it("stays once the column it shows is removed", async () => {
    // Given a lookup showing an added column of People
    const as = await maker();
    const { page, via } = await mentorPage(as);
    const shown = await peopleColumn(as);
    const column = lookupOf(via, shown.id);
    await ok<SavedPage>(await addColumn(as, page, column), 201);

    // When that column is removed from People
    const removed = await test.request(
      as.cookie,
      "DELETE",
      `/api/people/columns/${shown.id}`,
    );
    expect(removed.statusCode, removed.body).toBe(200);
    await test.approveLists();

    // Then the lookup stays on the page
    expect(columnOf(await read(as, page), column.name)?.lookupShows).toBe(
      shown.id,
    );
  });

  it("holds back no change to what it shows, and is hidden from a maker who no longer sees it", async () => {
    // Given a General lookup showing a General column of People, renamed since it was added
    const as = await maker();
    const { page, via } = await mentorPage(as);
    const shown = await peopleColumn(as);
    const column = lookupOf(via, shown.id);
    const added = await ok<SavedPage>(await addColumn(as, page, column), 201);
    const id = String(columnOf(added.page, column.name)?.id);
    const renamed = await sent<SavedPage>(
      as,
      "PUT",
      `${pageUrl(page)}/columns/${id}`,
      { ...column, name: unique("Fictional Renamed") },
    );

    // When the shown column moves to Confidential, and the maker no longer sees that class
    const classifier = await test.signedIn("engineering-director");
    const moved = await test.request(
      classifier.cookie,
      "PUT",
      `/api/columns/${shown.id}/class`,
      { dataClass: "confidential" },
    );
    expect(moved.statusCode, moved.body).toBe(200);
    await test.approveLists();
    await test.holdOnly(
      as.id,
      startingRoles["workforce-administrator"].permissions.filter(
        (permission) => !permission.startsWith("confidential:"),
      ),
    );

    // Then the lookup is left out of their page and its history, and undoing its rename is
    // refused as a conflict without naming the column it shows
    const names = (await read(as, page)).columns.map(({ name }) => name);
    expect(names).toEqual(["Number", "Mentor"]);
    const history = await sent<object>(as, "GET", "/api/changes");
    expect(JSON.stringify(history)).not.toContain(column.name);
    const undoing = await undo(as, renamed.changeSetId);
    expect(undoing.statusCode).toBe(409);
    expect(errorOf(undoing)).toBe("Choose a column of the table it links to.");
  });

  it("is taken off with its Record column once hidden, and put back hidden by Undo", async () => {
    // Given a lookup showing a column of People its maker no longer sees
    const as = await maker();
    const { page, via } = await mentorPage(as);
    const shown = await peopleColumn(as);
    const column = lookupOf(via, shown.id);
    await ok<SavedPage>(await addColumn(as, page, column), 201);
    const classifier = await test.signedIn("engineering-director");
    await ok<object>(
      await test.request(
        classifier.cookie,
        "PUT",
        `/api/columns/${shown.id}/class`,
        { dataClass: "confidential" },
      ),
    );
    await test.approveLists();
    const everything = startingRoles["workforce-administrator"].permissions;
    await test.holdOnly(
      as.id,
      everything.filter(
        (permission) => !permission.startsWith("confidential:"),
      ),
    );

    // When its Record column is removed, and the removal undone
    const removed = await sent<SavedPage>(
      as,
      "DELETE",
      `${pageUrl(page)}/columns/${via}`,
    );
    expect(removed.page.columns.map(({ name }) => name)).toEqual(["Number"]);
    const { changeSetId } = await sent<{ changeSetId: string }>(
      as,
      "POST",
      `/api/undo/${String(removed.changeSetId)}`,
    );

    // Then the Record column is back, and the lookup with it, named nowhere in its maker's history
    // and shown once they see it again; undoing the undo is refused
    const back = (await read(as, page)).columns.map(({ name }) => name);
    expect(back).toEqual(["Number", "Mentor"]);
    const history = await sent<object>(as, "GET", "/api/changes");
    expect(JSON.stringify(history)).not.toContain(column.name);
    expect((await undo(as, changeSetId)).statusCode).toBe(403);
    await test.holdOnly(as.id, everything);
    expect(columnOf(await read(as, page), column.name)?.lookupVia).toBe(via);
  });

  it("refuses undoing its own removal once its maker no longer sees it", async () => {
    // Given a lookup removed on its own, then hidden from its maker
    const as = await maker();
    const { page, via } = await mentorPage(as);
    const shown = await peopleColumn(as);
    const column = lookupOf(via, shown.id);
    const added = await ok<SavedPage>(await addColumn(as, page, column), 201);
    const id = String(columnOf(added.page, column.name)?.id);
    const removed = await sent<SavedPage>(
      as,
      "DELETE",
      `${pageUrl(page)}/columns/${id}`,
    );
    const classifier = await test.signedIn("engineering-director");
    await ok<object>(
      await test.request(
        classifier.cookie,
        "PUT",
        `/api/columns/${shown.id}/class`,
        { dataClass: "confidential" },
      ),
    );
    await test.approveLists();
    await test.holdOnly(
      as.id,
      startingRoles["workforce-administrator"].permissions.filter(
        (permission) => !permission.startsWith("confidential:"),
      ),
    );

    // When its removal is undone
    const undoing = await undo(as, removed.changeSetId);

    // Then it is refused as a conflict, naming no column
    expect(undoing.statusCode).toBe(409);
    expect(errorOf(undoing)).toBe("Choose a column of the table it links to.");
  });
});
