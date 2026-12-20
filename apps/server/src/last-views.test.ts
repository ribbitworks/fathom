// SPDX-License-Identifier: Apache-2.0

// Tests for the view each account last showed on each page, against a PostgreSQL server of its
// own. Every role on every page is in views.test.ts.

import { lastViews } from "@fathom/db";
import type { LastViews, Permission } from "@fathom/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  errorOf,
  generalReader,
  startTestApp,
  type TestApp,
  unique,
} from "./test-app.ts";

let test: TestApp;

beforeAll(async () => {
  test = await startTestApp();
});

afterAll(async () => {
  await test.close();
});

const pathOf = (page: string) => `/api/last-views/${page}`;

const remember = (cookie: string, page: string, body: object) =>
  test.request(cookie, "PUT", pathOf(page), body);

const lastViewsOf = async (cookie: string) =>
  (await test.request(cookie, "GET", "/api/last-views")).json<LastViews>();

const lastOf = async (cookie: string, page: keyof LastViews) =>
  // The page is always one of the fixed pages.
  // eslint-disable-next-line security/detect-object-injection
  (await lastViewsOf(cookie))[page] ?? null;

const peopleView = {
  table: "people",
  definition: {
    search: "fictional",
    sort: ["-preferredName"],
    onTimeline: ["40000000-0000-4000-8000-000000000001.3"],
  },
};

describe("the last view of a page", () => {
  it("is kept for its account alone, read back, and replaced", async () => {
    // Given two accounts, one of which shows a view on People
    const { cookie } = await test.signedIn(generalReader);
    const other = await test.signedIn(generalReader);
    expect(await lastOf(cookie, "people")).toBeNull();

    // When it is kept, then another view replaces it
    expect((await remember(cookie, "people", peopleView)).statusCode).toBe(204);
    const first = await lastOf(cookie, "people");
    const replaced = {
      table: "people",
      definition: { grouping: "positionId" },
    };
    await remember(cookie, "people", replaced);

    // Then it reads back, only for its account
    expect(first).toEqual(peopleView);
    expect(await lastOf(cookie, "people")).toEqual(replaced);
    expect(await lastOf(other.cookie, "people")).toBeNull();
  });

  it("keeps the tab shown, as its table, and the page's mode", async () => {
    const { cookie } = await test.signedIn(generalReader);
    const proposals = { table: "proposals", definition: { search: "new" } };
    const board = {
      table: "features",
      definition: { choices: { hide: ["status"] } },
      mode: "board",
    };

    await remember(cookie, "projects", proposals);
    await remember(cookie, "features", board);

    expect(await lastOf(cookie, "projects")).toEqual(proposals);
    expect(await lastOf(cookie, "features")).toEqual(board);
  });

  it("keeps the saved view it started from while the account may see it", async () => {
    // Given a view of one's own, and another's personal view
    const { cookie } = await test.signedIn(generalReader);
    const other = await test.signedIn(generalReader);
    const saved = async (on: string) =>
      (
        await test.request(on, "POST", "/api/views/people", {
          name: unique("Mine"),
          scope: "personal",
          definition: {},
        })
      ).json<{ view: { id: string } }>().view.id;
    const mine = await saved(cookie);
    const theirs = await saved(other.cookie);

    // When the last view names each, then one's own is deleted
    await remember(cookie, "people", { ...peopleView, view: theirs });
    const withTheirs = await lastOf(cookie, "people");
    await remember(cookie, "people", { ...peopleView, view: mine });
    const withMine = await lastOf(cookie, "people");
    await test.request(cookie, "DELETE", `/api/views/people/${mine}`);

    // Then only one's own is kept, until it is deleted
    expect([withTheirs, withMine, await lastOf(cookie, "people")]).toEqual([
      peopleView,
      { ...peopleView, view: mine },
      peopleView,
    ]);
  });

  it.each([
    [
      "a table of another page",
      "projects",
      { table: "people", definition: {} },
      "Choose a table of this page.",
    ],
    [
      "a mode the page doesn't have",
      "people",
      { table: "people", definition: {}, mode: "board" },
      "Choose a mode this page has.",
    ],
    [
      "a mode on a page with none",
      "releases",
      { table: "releases", definition: {}, mode: "timeline" },
      "Choose a mode this page has.",
    ],
    [
      "a column the role can't see",
      "people",
      { table: "people", definition: { sort: ["endDate"] } },
      "Choose only columns this role can see.",
    ],
    [
      "a choice the page doesn't offer",
      "people",
      { table: "people", definition: { choices: { teams: "feature" } } },
      "Choose only what this page offers.",
    ],
  ])("refuses %s", async (_, page, body, error) => {
    const { cookie } = await test.signedIn(generalReader);
    const response = await remember(cookie, page, body);
    expect([response.statusCode, response.json()]).toEqual([
      400,
      { worded: true, error },
    ]);
  });

  it("keeps the day a page shows, for a role that sees people then", async () => {
    // Given an account that sees People on other days
    const { cookie } = await test.signedIn("engineering-director");

    // When its last view on People is on a later day
    await remember(cookie, "people", {
      table: "people",
      definition: { search: "fictional", day: "2099-01-01" },
    });

    // Then the view reads back on that day
    expect(await lastOf(cookie, "people")).toEqual({
      table: "people",
      definition: { search: "fictional", day: "2099-01-01" },
    });
  });

  it("refuses a day the role doesn't see people on, keeping the last view before it", async () => {
    // Given an account that sees People on earlier days but not later ones, with a last view
    const { cookie } = await test.signedIn([
      "people:view",
      "people:edit",
      "personal:view",
    ]);
    await remember(cookie, "people", {
      table: "people",
      definition: { search: "kept" },
    });

    // When its last view names a later day
    const response = await remember(cookie, "people", {
      table: "people",
      definition: { search: "fictional", day: "2099-01-01" },
    });

    // Then it is refused, and the view before it stays
    expect([response.statusCode, response.json()]).toEqual([
      400,
      { worded: true, error: "Choose only what this page offers." },
    ]);
    expect(await lastOf(cookie, "people")).toEqual({
      table: "people",
      definition: { search: "kept" },
    });
  });

  it("sends a kept day only while the role still sees people then", async () => {
    // Given a last view on a later day, kept by a role that sees people then
    const before: Permission[] = [
      "people:view",
      "people:edit",
      "personal:view",
      "confidential:view",
    ];
    const { id, cookie } = await test.signedIn(before);
    await remember(cookie, "people", {
      table: "people",
      definition: { search: "fictional", day: "2099-01-01" },
    });

    // When the role no longer sees people on later days
    await test.holdOnly(
      id,
      before.filter((permission) => permission !== "confidential:view"),
    );

    // Then the view comes back without the day
    expect(await lastOf(cookie, "people")).toEqual({
      table: "people",
      definition: { search: "fictional" },
    });
  });

  it("refuses a day on a page whose views keep none", async () => {
    const { cookie } = await test.signedIn("engineering-director");
    const response = await remember(cookie, "features", {
      table: "features",
      definition: { day: "2099-01-01" },
    });
    expect(response.statusCode).toBe(400);
  });

  it("needs sign-in", async () => {
    const response = await test.app.inject("/api/last-views");
    expect(response.statusCode).toBe(401);
  });

  it("answers that a page with no Views menu is no such page", async () => {
    const { cookie } = await test.signedIn("administrator");
    const response = await test.request(
      cookie,
      "PUT",
      pathOf("settings"),
      peopleView,
    );
    expect(response.statusCode).toBe(404);
  });

  it("leaves out what the reader's role can no longer see", async () => {
    // Given a view filtered, sorted, grouped, broken down and added up on Personal columns
    const reader: Permission[] = [...generalReader, "personal:view"];
    const { id, cookie } = await test.signedIn(reader);
    await remember(cookie, "people", {
      table: "people",
      definition: {
        search: "fictional",
        filters: {
          startDate: { from: "2026-11-01" },
          draft: { any: ["waiting"] },
        },
        sort: ["endDate", "preferredName"],
        grouping: "endDate",
        thenBy: "positionId",
        groupsReversed: true,
        hidden: ["startDate", "employeeId"],
        breakdown: ["endDate", "employeeId"],
        sum: "endDate",
      },
    });

    // When the role no longer sees Personal data
    await test.holdOnly(id, generalReader);

    // Then only what it sees comes back
    expect(await lastOf(cookie, "people")).toEqual({
      table: "people",
      definition: {
        search: "fictional",
        filters: { draft: { any: ["waiting"] } },
        sort: ["preferredName"],
        hidden: ["employeeId"],
        breakdown: ["employeeId"],
      },
    });
  });

  it("keeps a grouping by manager only while the role sees the data it needs", async () => {
    // Given a view of People grouped by manager
    const assignmentsReader: Permission[] = [
      "allocations:view",
      "feature-teams:view",
      "people:view",
      "personal:view",
    ];
    const { id, cookie } = await test.signedIn([
      ...assignmentsReader,
      "confidential:view",
    ]);
    const byManager = {
      table: "capacity",
      definition: { grouping: "manager", groupsReversed: true },
    };
    await remember(cookie, "capacity", byManager);
    const kept = await lastOf(cookie, "capacity");

    // When the role no longer sees what the grouping needs
    await test.holdOnly(id, assignmentsReader);

    // Then the grouping is kept until then
    expect([kept, await lastOf(cookie, "capacity")]).toEqual([
      byManager,
      { table: "capacity", definition: {} },
    ]);
  });

  it("sends neither a stored view it can't read nor a saved view the account no longer may apply", async () => {
    // Given stored views of an unknown page, an unknown table, a table of another page, a view it
    // can't read, choices the page doesn't offer, and another account's personal view
    const { id, cookie } = await test.signedIn(generalReader);
    const other = await test.signedIn(generalReader);
    const theirs = (
      await test.request(other.cookie, "POST", "/api/views/people", {
        name: unique("Theirs"),
        scope: "personal",
        definition: {},
      })
    ).json<{ view: { id: string } }>().view.id;
    const row = (page: string, tableName: string, definition: unknown) => ({
      userId: id,
      page,
      tableName,
      definition,
    });
    await test.connection
      .insert(lastViews)
      .values([
        row("gone", "people", {}),
        row("releases", "gone", {}),
        row("projects", "people", {}),
        row("accounts", "accounts", { sort: "unread" }),
        row("features", "features", { choices: { teams: "feature" } }),
        { ...row("people", "people", {}), savedViewId: theirs },
      ]);

    // Then only what it may show comes back
    expect(await lastViewsOf(cookie)).toEqual({
      features: { table: "features", definition: {} },
      people: { table: "people", definition: {} },
    });
  });

  it("is not sent to a role that no longer opens its page, and is sent with the others", async () => {
    // Given a last view of Capacity's Features
    const { id, cookie } = await test.signedIn(generalReader);
    await remember(cookie, "capacity", {
      table: "feature-assignments",
      definition: { search: "fictional" },
    });
    await remember(cookie, "people", peopleView);

    // When the role no longer opens it
    await test.holdOnly(
      id,
      generalReader.filter((one) => one !== "feature-teams:view"),
    );

    // Then only the last views of the pages it opens are sent
    expect(Object.keys(await lastViewsOf(cookie))).toEqual(["people"]);
  });
});

describe("the last view's added columns", () => {
  const addColumn = async (cookie: string, visibility = "general") =>
    (
      await test.request(cookie, "POST", "/api/people/columns", {
        name: unique("Fictional Review"),
        type: "date",
        visibility,
      })
    ).json<{ field: { id: string } }>().field.id;

  it("is kept filtering by a column drafted to be added, which its maker sees", async () => {
    // Given the maker of a column only drafted to be added
    const { cookie } = await test.signedIn("workforce-administrator");
    const id = await addColumn(cookie);

    // When a view filtering and sorting by it is kept
    const view = {
      table: "people",
      definition: { filters: { [id]: { empty: true } }, sort: [id] },
    };
    const kept = await remember(cookie, "people", view);

    // Then it is kept and read back whole
    expect(kept.statusCode).toBe(204);
    expect(await lastOf(cookie, "people")).toEqual(view);
  });

  it("is refused filtering by a drafted column of a class the role doesn't see", async () => {
    // Given a Personal column drafted to be added by someone else, and a role without Personal
    const maker = await test.signedIn("workforce-administrator");
    const id = await addColumn(maker.cookie, "personal");
    const { cookie } = await test.signedIn(generalReader);

    // When the role keeps a view filtering by it
    const kept = await remember(cookie, "people", {
      table: "people",
      definition: { filters: { [id]: { empty: true } } },
    });

    // Then it is refused, as a published column of that class is
    expect(kept.statusCode).toBe(400);
    expect(errorOf(kept)).toBe("Choose only columns this role can see.");
  });

  it("is kept without a column removed since, rather than refused", async () => {
    // Given a column, removed while only drafted
    const { cookie } = await test.signedIn("workforce-administrator");
    const id = await addColumn(cookie);
    await test.request(cookie, "DELETE", `/api/people/columns/${id}`);

    // When a view still naming it is kept
    const kept = await remember(cookie, "people", {
      table: "people",
      definition: { search: "north", filters: { [id]: { empty: true } } },
    });

    // Then it is kept, without the column
    expect(kept.statusCode).toBe(204);
    expect(await lastOf(cookie, "people")).toEqual({
      table: "people",
      definition: { search: "north" },
    });
  });
});
