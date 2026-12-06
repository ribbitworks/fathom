// SPDX-License-Identifier: Apache-2.0

// Tests that each way of adding a page, a column or a row stops at its cap, against a PostgreSQL
// server of its own: making, adding, and undoing a removal once another took its place.

import {
  type PrivatePage,
  privatePageCaps,
  tooManyColumns,
  tooManyPages,
  tooManyRows,
} from "@fathom/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { errorOf, startTestApp, type TestApp } from "./test-app.ts";
import {
  numberColumn,
  pageUrl,
  privatePageHelpers,
  type SavedPage,
  type StoredColumn,
  storedPage,
} from "./test-private-pages.ts";

let test: TestApp;

beforeAll(async () => {
  test = await startTestApp();
});

afterAll(async () => {
  await test.close();
});

const { sent, makePage, addRow, undo, read } = privatePageHelpers(() => test);

const maker = () => test.signedIn("workforce-administrator");

const columnsNamed = (count: number): StoredColumn[] =>
  Array.from({ length: count }, (_, index) => ({
    name: `Column ${String(index + 1)}`,
    type: "number",
  }));

// A page stored for its maker with the columns and rows given, read as the maker sees it.
async function storedWith(
  makerId: string,
  as: Awaited<ReturnType<typeof maker>>,
  columns: number,
  rows = 0,
): Promise<PrivatePage> {
  const { pageId } = await storedPage(
    test.connection,
    makerId,
    columnsNamed(columns),
    Array.from({ length: rows }, (_, index) => ({ "Column 1": index })),
  );
  return read(as, { id: pageId });
}

const firstValue = (page: PrivatePage, value: number) => ({
  [String(page.firstFieldId)]: value,
});

describe("a person's pages", () => {
  it("makes the last page the cap allows, and refuses one more", async () => {
    // Given a person with one page fewer than the cap
    const as = await maker();
    for (let position = 0; position < privatePageCaps.pages - 1; position++) {
      await storedPage(test.connection, as.id, columnsNamed(1), [], position);
    }

    // When they make two more
    await makePage(as);
    const refused = await test.request(
      as.cookie,
      "POST",
      "/api/private-pages",
      {
        name: "Fictional Page Too Many",
        columns: [numberColumn("Number")],
      },
    );

    // Then the second is refused
    expect(refused.statusCode).toBe(409);
    expect(errorOf(refused)).toBe(tooManyPages);
  });

  it("refuses undoing a page's removal once another took its place", async () => {
    // Given a person at the cap, who removed a page and made another
    const as = await maker();
    for (let position = 0; position < privatePageCaps.pages - 1; position++) {
      await storedPage(test.connection, as.id, columnsNamed(1), [], position);
    }
    const { page } = await makePage(as);
    const { changeSetId } = await sent<SavedPage>(as, "DELETE", pageUrl(page));
    await makePage(as);

    // When the removal is undone
    const refused = await undo(as, changeSetId);

    // Then it is refused, and the page stays gone
    expect(refused.statusCode).toBe(409);
    expect(errorOf(refused)).toBe(tooManyPages);
    expect(
      (await test.request(as.cookie, "GET", pageUrl(page))).statusCode,
    ).toBe(404);
  });
});

describe("a page's columns", () => {
  const addColumn = (
    as: Awaited<ReturnType<typeof maker>>,
    page: PrivatePage,
    name: string,
  ) =>
    test.request(
      as.cookie,
      "POST",
      `${pageUrl(page)}/columns`,
      numberColumn(name),
    );

  it("adds the last column the cap allows, and refuses one more", async () => {
    // Given a page with one column fewer than the cap
    const as = await maker();
    const page = await storedWith(as.id, as, privatePageCaps.columns - 1);

    // When two more are added
    const last = await addColumn(as, page, "Last");
    const refused = await addColumn(as, page, "Too Many");

    // Then the second is refused
    expect(last.statusCode, last.body).toBe(201);
    expect(refused.statusCode).toBe(409);
    expect(errorOf(refused)).toBe(tooManyColumns);
    expect((await read(as, page)).columns).toHaveLength(
      privatePageCaps.columns,
    );
  });

  it("refuses undoing a column's removal once another took its place", async () => {
    // Given a page at the cap, one of whose columns was removed and another added; not its first,
    // whose removal is refused, wherever the order puts it
    const as = await maker();
    const page = await storedWith(as.id, as, privatePageCaps.columns);
    const removed = String(
      page.columns.find(({ id }) => id !== page.firstFieldId)?.id,
    );
    const { changeSetId } = await sent<SavedPage>(
      as,
      "DELETE",
      `${pageUrl(page)}/columns/${removed}`,
    );
    expect((await addColumn(as, page, "Instead")).statusCode).toBe(201);

    // When the removal is undone
    const refused = await undo(as, changeSetId);

    // Then it is refused, and the column stays gone
    expect(refused.statusCode).toBe(409);
    expect(errorOf(refused)).toBe(tooManyColumns);
    expect((await read(as, page)).columns.map(({ id }) => id)).not.toContain(
      removed,
    );
  });
});

describe("a page's rows", () => {
  it("adds the last row the cap allows, and refuses one more", async () => {
    // Given a page with one row fewer than the cap
    const as = await maker();
    const page = await storedWith(as.id, as, 1, privatePageCaps.rows - 1);

    // When two more are added
    await addRow(as, page, firstValue(page, 1));
    const refused = await test.request(
      as.cookie,
      "POST",
      `${pageUrl(page)}/rows`,
      { numbers: firstValue(page, 2) },
    );

    // Then the second is refused
    expect(refused.statusCode).toBe(409);
    expect(errorOf(refused)).toBe(tooManyRows(0));
    expect((await read(as, page)).rows).toHaveLength(privatePageCaps.rows);
  });

  it("refuses undoing a row's removal once another took its place", async () => {
    // Given a page at the cap, one of whose rows was removed and another added
    const as = await maker();
    const page = await storedWith(as.id, as, 1, privatePageCaps.rows);
    const removed = String(page.rows[0]?.id);
    const { changeSetId } = await sent<SavedPage>(
      as,
      "DELETE",
      `${pageUrl(page)}/rows/${removed}`,
    );
    await addRow(as, page, firstValue(page, 1));

    // When the removal is undone
    const refused = await undo(as, changeSetId);

    // Then it is refused, and the row stays gone
    expect(refused.statusCode).toBe(409);
    expect(errorOf(refused)).toBe(tooManyRows(0));
    expect((await read(as, page)).rows.map(({ id }) => id)).not.toContain(
      removed,
    );
  });
});
