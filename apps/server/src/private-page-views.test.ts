// SPDX-License-Identifier: Apache-2.0

// Tests for a private page's saved views, its last view and the record of its exports, against a
// PostgreSQL server of their own: its maker's alone, and never named to anyone else.

import { accessHistory } from "@fathom/db";
import {
  type LastViews,
  type ListedView,
  privateViewTable,
} from "@fathom/shared";
import { and, eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  errorOf,
  startTestApp,
  type TestApp,
  type TestUser,
} from "./test-app.ts";
import {
  numberColumn,
  pageUrl,
  privatePageHelpers,
} from "./test-private-pages.ts";

let test: TestApp;

beforeAll(async () => {
  test = await startTestApp();
});

afterAll(async () => {
  await test.close();
});

const { makePage, sent, undo, undone } = privatePageHelpers(() => test);

interface SavedView {
  view: ListedView;
  changeSetId: string;
}

const columns = [
  numberColumn("Number"),
  numberColumn("Pay", "confidential"),
  numberColumn("Age", "personal"),
  numberColumn("Bonus", "confidential"),
];

// A page with a General, a Personal and two Confidential columns, with its views' address.
async function pageOf(maker: TestUser) {
  const { page } = await makePage(maker, columns);
  const ids = page.columns.map(({ id }) => id);
  const table = privateViewTable(page.id);
  return { page, ids, table, views: `/api/views/${table}` };
}

const saveView = (
  as: TestUser,
  views: string,
  name: string,
  definition: object,
) =>
  sent<SavedView>(
    as,
    "POST",
    views,
    { name, scope: "personal", definition },
    201,
  );

const exportsBy = (actorId: string) =>
  test.connection
    .select()
    .from(accessHistory)
    .where(
      and(
        eq(accessHistory.actorId, actorId),
        eq(accessHistory.action, "data-exported"),
      ),
    );

describe("a private page's saved views", () => {
  it("are kept for its maker, apart from another page's", async () => {
    const maker = await test.signedIn("workforce-administrator");
    const one = await pageOf(maker);
    const two = await pageOf(maker);
    const definition = { sort: [String(one.ids[0])] };
    const { view } = await saveView(maker, one.views, "By number", definition);
    await saveView(maker, two.views, "By number", {});

    expect(view).toMatchObject({ name: "By number", definition });
    expect(await sent<ListedView[]>(maker, "GET", one.views)).toEqual([view]);
    const duplicate = await test.request(maker.cookie, "POST", one.views, {
      name: "by NUMBER",
      scope: "personal",
      definition: {},
    });
    expect(duplicate.statusCode).toBe(409);
  });

  it("are never shared", async () => {
    const maker = await test.signedIn("workforce-administrator");
    const { views } = await pageOf(maker);
    const response = await test.request(maker.cookie, "POST", views, {
      name: "Shared",
      scope: "shared",
      definition: {},
    });
    expect(response.statusCode).toBe(403);
  });

  it("answer anyone else, and a maker who may no longer make pages, as for a page nobody made", async () => {
    // Given a page with a view
    const maker = await test.signedIn("workforce-administrator");
    const { ids, table, views } = await pageOf(maker);
    const { view } = await saveView(maker, views, "By number", {});
    const requests = [
      ["GET", views, undefined],
      ["POST", views, { name: "Mine", scope: "personal", definition: {} }],
      ["PUT", `${views}/${view.id}`, { name: "Taken over" }],
      ["DELETE", `${views}/${view.id}`, undefined],
      ["PUT", `/api/last-views/${table}`, { table, definition: {} }],
      ["POST", "/api/exports", { table, columns: ids }],
    ] as const;
    const refused = async (as: TestUser) => {
      for (const [method, url, body] of requests) {
        const response = await test.request(as.cookie, method, url, body);
        expect(response.statusCode, `${method} ${url}`).toBe(404);
        expect(errorOf(response)).toBe("There is no such page");
      }
    };

    // When another maker of pages asks, then its maker without the permission
    await refused(await test.signedIn("workforce-administrator"));
    await test.holdOnly(maker.id, ["people:view"]);
    await refused(maker);
  });

  it("sort by each row's key, as its last view does", async () => {
    const maker = await test.signedIn("workforce-administrator");
    const { table, views } = await pageOf(maker);
    const definition = { sort: ["-recordKey"] };
    const { view } = await saveView(maker, views, "By key", definition);
    expect(view).toMatchObject({ definition });
    const last = { table, definition };
    await test.request(maker.cookie, "PUT", `/api/last-views/${table}`, last);
    expect(await sent<LastViews>(maker, "GET", "/api/last-views")).toEqual({
      [table]: last,
    });
  });

  it("undo their changes for their maker alone, answering anyone else as for a change nobody made", async () => {
    // Given a view its maker has deleted
    const maker = await test.signedIn("workforce-administrator");
    const { views } = await pageOf(maker);
    const { view } = await saveView(maker, views, "By number", {});
    const { changeSetId } = await sent<{ changeSetId: string }>(
      maker,
      "DELETE",
      `${views}/${view.id}`,
    );

    // When another maker of pages undoes it, it isn't there, and the maker puts the view back
    const other = await test.signedIn("workforce-administrator");
    expect((await undo(other, changeSetId)).statusCode).toBe(404);
    await undone(maker, changeSetId);
    expect(await sent<ListedView[]>(maker, "GET", views)).toEqual([view]);

    // And once the maker may no longer make pages, it isn't there for them either
    await test.holdOnly(maker.id, ["people:view"]);
    expect((await undo(maker, changeSetId)).statusCode).toBe(404);
  });

  it("are hidden from a maker who no longer sees a column's class", async () => {
    const maker = await test.signedIn("workforce-administrator");
    const { ids, views } = await pageOf(maker);
    await saveView(maker, views, "By pay", { sort: [String(ids[1])] });
    await saveView(maker, views, "By number", { sort: [String(ids[0])] });

    await test.holdOnly(maker.id, ["private-pages:make"]);

    const listed = await sent<ListedView[]>(maker, "GET", views);
    expect(
      listed.filter((view) => "definition" in view).map(({ name }) => name),
    ).toEqual(["By number"]);
    const refused = await test.request(maker.cookie, "POST", views, {
      name: "Pay again",
      scope: "personal",
      definition: { sort: [String(ids[1])] },
    });
    expect(refused.statusCode).toBe(400);
  });

  it("come back with the page when its removal is undone", async () => {
    const maker = await test.signedIn("workforce-administrator");
    const { page, views } = await pageOf(maker);
    const { view } = await saveView(maker, views, "By number", {});
    const { changeSetId } = await sent<{ changeSetId: string }>(
      maker,
      "DELETE",
      pageUrl(page),
    );
    expect((await test.request(maker.cookie, "GET", views)).statusCode).toBe(
      404,
    );

    await undone(maker, changeSetId);

    expect(await sent<ListedView[]>(maker, "GET", views)).toEqual([view]);
  });

  it("show their changes to their maker alone", async () => {
    const maker = await test.signedIn("workforce-administrator");
    const { views } = await pageOf(maker);
    const { changeSetId } = await saveView(maker, views, "Quiet plans", {});
    const other = await test.signedIn("workforce-administrator");
    const seenBy = async (as: TestUser) =>
      JSON.stringify(await sent<object>(as, "GET", "/api/changes")).includes(
        changeSetId,
      );
    expect(await seenBy(maker)).toBe(true);
    expect(await seenBy(other)).toBe(false);
  });
});

describe("a private page's last view", () => {
  it("is kept with its timeline, for its maker", async () => {
    const maker = await test.signedIn("workforce-administrator");
    const { table } = await pageOf(maker);
    const last = { table, definition: { search: "bulk" }, mode: "timeline" };
    const kept = await test.request(
      maker.cookie,
      "PUT",
      `/api/last-views/${table}`,
      last,
    );
    expect(kept.statusCode).toBe(204);
    const views = await sent<LastViews>(maker, "GET", "/api/last-views");
    expect(views).toEqual({ [table]: last });
  });
});

describe("recording an export of a private page", () => {
  it("names the classes and how many columns, never the page or its columns", async () => {
    const maker = await test.signedIn("workforce-administrator");
    const { ids, table, page } = await pageOf(maker);
    expect(
      await sent(maker, "POST", "/api/exports", { table, columns: ids }),
    ).toEqual({ recorded: true });

    const entries = await exportsBy(maker.id);
    expect(entries).toHaveLength(1);
    const recorded = JSON.stringify(entries[0]);
    expect(recorded).toContain("A private page");
    expect(recorded).toContain("2 columns");
    expect(recorded).toContain("1 column");
    for (const hidden of [page.name, page.id, "Pay", "Age", "Bonus"]) {
      expect(recorded).not.toContain(hidden);
    }
  });

  it("records nothing for General columns", async () => {
    const maker = await test.signedIn("workforce-administrator");
    const { ids, table } = await pageOf(maker);
    expect(
      await sent(maker, "POST", "/api/exports", {
        table,
        columns: ids.slice(0, 1),
      }),
    ).toEqual({ recorded: false });
    expect(await exportsBy(maker.id)).toEqual([]);
  });

  it("refuses a column the page doesn't have, and details", async () => {
    const maker = await test.signedIn("workforce-administrator");
    const { ids, table } = await pageOf(maker);
    const other = await pageOf(maker);
    const missing = await test.request(maker.cookie, "POST", "/api/exports", {
      table,
      columns: other.ids,
    });
    expect(missing.statusCode).toBe(409);
    const details = await test.request(maker.cookie, "POST", "/api/exports", {
      table,
      columns: ids,
      details: ["hiringPlan"],
    });
    expect(details.statusCode).toBe(400);
    expect(errorOf(details)).toBe(
      "This table's rows hold no details apart from their columns",
    );
  });
});
