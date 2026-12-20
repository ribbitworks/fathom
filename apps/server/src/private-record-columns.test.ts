// SPDX-License-Identifier: Apache-2.0

// Tests for Record columns on private pages, against a PostgreSQL server of their own: linking rows
// to records, hidden from a maker whose role no longer sees the linked table, and undone whole.

import { type ChangeHistory, startingRoles } from "@fathom/shared";
import { fieldValues, people } from "@fathom/db";
import { eq, inArray, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import {
  approvedPerson,
  errorOf,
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

const { sent, makePage, addRow, undo, undone, read } = privatePageHelpers(
  () => test,
);

const mentor = {
  name: "Mentor",
  type: "record",
  visibility: "general",
  linkedTable: "people",
};
const makerRole = "workforce-administrator";
const withoutPeople = startingRoles[
  "workforce-administrator"
].permissions.filter(
  (permission) => !["people:view", "people:edit"].includes(permission),
);

// A person Fathom holds, for rows to link to.
async function linkedPerson(maker: TestUser): Promise<string> {
  const approver = await test.signedIn("engineering-director");
  return approvedPerson(test, maker.cookie, async (id) => {
    await sent(approver, "POST", "/api/drafts/approval", { people: [id] });
  });
}

// A page with a Record column, and a row linked to a person in it.
async function linkedPage(maker: TestUser) {
  const person = await linkedPerson(maker);
  const { page } = await makePage(maker, [numberColumn("Number"), mentor]);
  const column = String(page.columns[1]?.id);
  const added = await addRow(maker, page, { [String(page.firstFieldId)]: 1 });
  const rowUrl = `${pageUrl(page)}/rows/${String(added.page.rows[0]?.id)}`;
  const linked = await sent<SavedPage>(maker, "PATCH", rowUrl, {
    linked: { [column]: [person] },
  });
  return { page, column, person, rowUrl, linked };
}

// A page with a Record column taking several, and a row linked to a person in it.
async function severalLinked(maker: TestUser, person: string) {
  const { page } = await makePage(maker, [
    numberColumn("Number"),
    { ...mentor, multiple: true },
  ]);
  const column = String(page.columns[1]?.id);
  const added = await addRow(maker, page, { [String(page.firstFieldId)]: 1 });
  const rowUrl = `${pageUrl(page)}/rows/${String(added.page.rows[0]?.id)}`;
  await sent<SavedPage>(maker, "PATCH", rowUrl, {
    linked: { [column]: [person] },
  });
  return { page, column, rowUrl };
}

// Someone who has left, hidden from a maker whose role no longer sees end dates.
async function hideLeaver(maker: TestUser, person: string): Promise<void> {
  await test.connection
    .update(people)
    .set({ startDate: "2019-01-01", endDate: "2020-01-01" })
    .where(eq(people.id, person));
  await test.holdOnly(
    maker.id,
    startingRoles["workforce-administrator"].permissions.filter(
      (permission) => !/^(personal|confidential):/u.test(permission),
    ),
  );
}

describe("a Record column on a private page", () => {
  it("names its table, and keeps the records a row links to", async () => {
    const maker = await test.signedIn(makerRole);
    const { page, column, person } = await linkedPage(maker);

    const shown = await read(maker, page);
    expect(shown.columns[1]).toMatchObject({
      type: "record",
      linkedTable: "people",
    });
    expect(shown.rows[0]?.linked).toEqual({ [column]: [person] });
  });

  it("links nobody who has left for a role that can't see them, but keeps those already linked", async () => {
    // Given a row linked to a person who has since left, for a role that doesn't see end dates
    const maker = await test.signedIn(makerRole);
    const [left, staying] = [
      await linkedPerson(maker),
      await linkedPerson(maker),
    ];
    const { page, column, rowUrl } = await severalLinked(maker, left);
    const link = (...ids: string[]) =>
      test.request(maker.cookie, "PATCH", rowUrl, {
        linked: { [column]: ids },
      });
    await hideLeaver(maker, left);

    // When another is added, then the one who left linked in a row of its own
    expect((await link(left, staying)).statusCode).toBe(200);
    const shown = await read(maker, page);
    const held = await test.connection
      .select({ id: fieldValues.linkedPersonId })
      .from(fieldValues)
      .where(eq(fieldValues.fieldId, column));
    const other = await addRow(maker, page, {
      [String(page.firstFieldId)]: 2,
    });
    const again = await test.request(
      maker.cookie,
      "PATCH",
      `${pageUrl(page)}/rows/${String(other.page.rows[1]?.id)}`,
      { linked: { [column]: [left] } },
    );

    // Then the page shows only the other, with both kept, and the last is refused as someone who
    // doesn't exist would be
    expect(shown.rows.map(({ linked }) => linked)).toEqual([
      { [column]: [staying] },
    ]);
    expect(new Set(held.map(({ id }) => id))).toEqual(new Set([left, staying]));
    expect([again.statusCode, errorOf(again)]).toEqual([
      400,
      "Mentor links to a record that no longer exists.",
    ]);

    // And the change history names only the one still here
    const named = await test.connection
      .select({ id: people.id, name: people.preferredName })
      .from(people)
      .where(inArray(people.id, [left, staying]));
    const history = JSON.stringify(await sent(maker, "GET", "/api/changes"));
    expect(
      named.filter(({ name }) => history.includes(name)).map(({ id }) => id),
    ).toEqual([staying]);
  });

  it("is left out, with its values and changes, once its maker's role no longer sees the table", async () => {
    // Given a row linked to a person
    const maker = await test.signedIn(makerRole);
    const { page, column, rowUrl, linked } = await linkedPage(maker);
    const renamed = await sent<SavedPage>(
      maker,
      "PUT",
      `${pageUrl(page)}/columns/${column}`,
      { ...mentor, name: "Guide" },
    );

    // When the role no longer sees People
    await test.holdOnly(maker.id, withoutPeople);

    // Then the column, its values and its changes are left out, and it can't be given values
    const shown = await read(maker, page);
    expect(shown.columns.map(({ name }) => name)).toEqual(["Number"]);
    expect(shown.rows[0]?.linked).toEqual({});
    const refused = await test.request(maker.cookie, "PATCH", rowUrl, {
      linked: { [column]: [] },
    });
    expect([refused.statusCode, errorOf(refused)]).toEqual([
      400,
      "There is no such column.",
    ]);
    const { entries } = await sent<ChangeHistory>(maker, "GET", "/api/changes");
    const seen = entries.map(({ id }) => id);
    expect(seen).not.toContain(linked.changeSetId);
    expect(seen).not.toContain(renamed.changeSetId);
    // And another linking to People can't be added
    const added = await test.request(
      maker.cookie,
      "POST",
      `${pageUrl(page)}/columns`,
      { ...mentor, name: "Sponsor" },
    );
    expect([added.statusCode, errorOf(added)]).toEqual([
      403,
      "Choose a table this role can see.",
    ]);
  });

  it("can't have its adding undone once its maker's role no longer sees the table", async () => {
    const maker = await test.signedIn(makerRole);
    const { page } = await makePage(maker);
    const added = await sent<SavedPage>(
      maker,
      "POST",
      `${pageUrl(page)}/columns`,
      mentor,
      201,
    );
    await test.holdOnly(maker.id, withoutPeople);
    expect((await undo(maker, added.changeSetId)).statusCode).toBe(403);
  });

  it("keeps the table it links to when changed", async () => {
    const maker = await test.signedIn(makerRole);
    const { page, column } = await linkedPage(maker);
    const refused = await test.request(
      maker.cookie,
      "PUT",
      `${pageUrl(page)}/columns/${column}`,
      { ...mentor, linkedTable: "features" },
    );
    expect([refused.statusCode, errorOf(refused)]).toEqual([
      400,
      "A Record column's table can't change.",
    ]);
  });

  it("comes back with its links when its removal is undone", async () => {
    const maker = await test.signedIn(makerRole);
    const { page, column, person } = await linkedPage(maker);
    const removed = await sent<SavedPage>(
      maker,
      "DELETE",
      `${pageUrl(page)}/columns/${column}`,
    );
    await undone(maker, removed.changeSetId);
    const shown = await read(maker, page);
    expect(shown.columns[1]).toMatchObject({ linkedTable: "people" });
    expect(shown.rows[0]?.linked).toEqual({ [column]: [person] });
  });
});

// Removes a person, approved by someone who can't see the page.
async function removePerson(maker: TestUser, person: string) {
  await sent(maker, "DELETE", `/api/people/${person}`);
  const approver = await test.signedIn("engineering-director");
  await sent(approver, "POST", "/api/drafts/approval", { people: [person] });
}

describe("removing a record a private page links to", () => {
  it("goes ahead, taking the link with it and leaving the row", async () => {
    const maker = await test.signedIn(makerRole);
    const { page, person } = await linkedPage(maker);
    await removePerson(maker, person);
    const [row] = (await read(maker, page)).rows;
    expect(row?.linked).toEqual({});
    expect(row?.numbers).toEqual({ [String(page.firstFieldId)]: 1 });
  });

  it("goes ahead for a feature too", async () => {
    // Given a feature, and a page's row linked to it
    const maker = await test.signedIn("product-manager");
    const approver = await test.signedIn("engineering-director");
    const { ids } = await sent<{ ids: string[] }>(
      maker,
      "POST",
      "/api/features",
      { records: [{ name: unique("Fictional Feature") }] },
      201,
    );
    const records = ids.map((id) => ({ type: "feature", id }));
    await sent(approver, "POST", "/api/drafts/approval", { records });
    const { page } = await makePage(maker, [
      numberColumn("Number"),
      { ...mentor, name: "Owns", linkedTable: "features" },
    ]);
    const added = await sent<SavedPage>(
      maker,
      "POST",
      `${pageUrl(page)}/rows`,
      {
        numbers: { [String(page.firstFieldId)]: 1 },
        linked: { [String(page.columns[1]?.id)]: ids },
      },
      201,
    );
    expect(Object.values(added.page.rows[0]?.linked ?? {})).toEqual([ids]);

    // When the feature is removed
    await sent(maker, "DELETE", `/api/features/${String(ids[0])}`);
    await sent(approver, "POST", "/api/drafts/approval", { records });

    // Then the row is left without the link
    expect((await read(maker, page)).rows[0]?.linked).toEqual({});
  });

  it("leaves the link out when the maker undoes removing the page", async () => {
    // Given the page removed, then the person its row linked to
    const maker = await test.signedIn(makerRole);
    const { page, person } = await linkedPage(maker);
    const removed = await sent<{ changeSetId: string }>(
      maker,
      "DELETE",
      pageUrl(page),
    );
    await removePerson(maker, person);

    // When removing the page is undone
    await undone(maker, removed.changeSetId);

    // Then the page and its row are back, without the link
    const [row] = (await read(maker, page)).rows;
    expect(row?.linked).toEqual({});
    expect(row?.numbers).toEqual({ [String(page.firstFieldId)]: 1 });
  });

  it("leaves nothing to put back when the maker undoes clearing the link", async () => {
    const maker = await test.signedIn(makerRole);
    const { page, column, person, rowUrl } = await linkedPage(maker);
    const cleared = await sent<SavedPage>(maker, "PATCH", rowUrl, {
      linked: { [column]: null },
    });
    await removePerson(maker, person);
    await undone(maker, cleared.changeSetId);
    expect((await read(maker, page)).rows[0]?.linked).toEqual({});
  });
});

// Waits until something in the database waits for a lock.
const lockWaited = () =>
  vi.waitFor(
    async () => {
      const waiting = await test.connection.execute<{ total: string }>(
        sql`SELECT count(*) AS total FROM pg_stat_activity WHERE wait_event_type = 'Lock' AND datname = current_database()`,
      );
      expect(Number(waiting.rows[0]?.total)).toBeGreaterThan(0);
    },
    { timeout: 10_000 },
  );

describe("a link saved while its record is being removed", () => {
  it("is refused plainly once the record has gone", async () => {
    // Given a person being removed, and a page with a Record column
    const maker = await test.signedIn(makerRole);
    const { page, column, rowUrl } = await linkedPage(maker);
    const person = await linkedPerson(maker);
    let saving: ReturnType<typeof test.request> | undefined;
    await test.connection.transaction(async (transaction) => {
      await transaction.delete(people).where(eq(people.id, person));

      // When a row is linked to them before the removal is saved
      saving = test.request(maker.cookie, "PATCH", rowUrl, {
        linked: { [column]: [person] },
      });
      await lockWaited();
    });

    // Then the link is refused, and the row keeps its own
    const refused = await (saving as ReturnType<typeof test.request>);
    expect([refused.statusCode, errorOf(refused)]).toEqual([
      400,
      "Mentor links to a record that no longer exists.",
    ]);
    expect(
      Object.keys((await read(maker, page)).rows[0]?.linked ?? {}),
    ).toEqual([column]);
  });

  it("is kept though someone the role can't see, linked beside it, is being removed", async () => {
    // Given a row linked to someone who has left, for a role that doesn't see end dates
    const maker = await test.signedIn(makerRole);
    const [left, staying] = [
      await linkedPerson(maker),
      await linkedPerson(maker),
    ];
    const { page, column, rowUrl } = await severalLinked(maker, left);
    await hideLeaver(maker, left);
    let saving: ReturnType<typeof test.request> | undefined;
    await test.connection.transaction(async (transaction) => {
      await transaction
        .delete(fieldValues)
        .where(eq(fieldValues.linkedPersonId, left));
      await transaction.delete(people).where(eq(people.id, left));

      // When another is linked before that removal is saved
      saving = test.request(maker.cookie, "PATCH", rowUrl, {
        linked: { [column]: [staying] },
      });
      await lockWaited();
    });

    // Then the link is saved
    const saved = await (saving as ReturnType<typeof test.request>);
    expect(saved.statusCode, saved.body).toBe(200);
    expect((await read(maker, page)).rows.map(({ linked }) => linked)).toEqual([
      { [column]: [staying] },
    ]);
  });

  it("never stops the removal, which takes it too", async () => {
    // Given a link to a person being saved
    const maker = await test.signedIn(makerRole);
    const { page, column, rowUrl } = await linkedPage(maker);
    const person = await linkedPerson(maker);
    const rowId = String(rowUrl.split("/").at(-1));
    await sent(maker, "DELETE", `/api/people/${person}`);
    const approver = await test.signedIn("engineering-director");
    let approving: ReturnType<typeof test.request> | undefined;
    await test.connection.transaction(async (transaction) => {
      await transaction.insert(fieldValues).values({
        fieldId: column,
        privateRowId: rowId,
        linkedPersonId: person,
      });
      await transaction
        .select({ id: people.id })
        .from(people)
        .where(eq(people.id, person))
        .for("key share");

      // When their removal is approved before the link is saved
      approving = test.request(
        approver.cookie,
        "POST",
        "/api/drafts/approval",
        { people: [person] },
      );
      await lockWaited();
    });

    // Then they're removed, with the link
    const approved = await (approving as ReturnType<typeof test.request>);
    expect(approved.statusCode, approved.body).toBe(200);
    expect(
      Object.values((await read(maker, page)).rows[0]?.linked ?? {}).flat(),
    ).not.toContain(person);
  });
});

describe("undoing a change to a link to several records", () => {
  it("puts back those not removed since, and records nothing when none is left to put back", async () => {
    // Given a cell linked to two people, with one taken off and then removed
    const maker = await test.signedIn(makerRole);
    const pair = [await linkedPerson(maker), await linkedPerson(maker)];
    const { page } = await makePage(maker, [
      numberColumn("Number"),
      { ...mentor, multiple: true },
    ]);
    const column = String(page.columns[1]?.id);
    const { page: withRow } = await addRow(maker, page, {
      [String(page.firstFieldId)]: 1,
    });
    const rowUrl = `${pageUrl(page)}/rows/${String(withRow.rows[0]?.id)}`;
    const link = (ids: string[]) =>
      sent<SavedPage>(maker, "PATCH", rowUrl, { linked: { [column]: ids } });
    await link(pair);
    const taken = await link(pair.slice(0, 1));
    await removePerson(maker, String(pair[1]));

    // When taking them off is undone
    const response = await undo(maker, taken.changeSetId);

    // Then the cell is as it was, and the history has no change for it
    expect(response.statusCode, response.body).toBe(200);
    expect(response.json()).toEqual({ changeSetId: null });
    expect((await read(maker, page)).rows[0]?.linked).toEqual({
      [column]: pair.slice(0, 1),
    });
  });
});

describe("a Duration column on a private page", () => {
  it("keeps a new unit, and its own when the change or its removal is undone", async () => {
    const maker = await test.signedIn(makerRole);
    const notice = {
      name: "Notice",
      type: "duration",
      visibility: "general",
      unit: "wk",
    };
    const { page } = await makePage(maker, [numberColumn("Number"), notice]);
    const url = `${pageUrl(page)}/columns/${String(page.columns[1]?.id)}`;
    const unitNow = async () => (await read(maker, page)).columns[1]?.unit;

    const changed = await sent<SavedPage>(maker, "PUT", url, {
      ...notice,
      unit: "mo",
    });
    expect(await unitNow()).toBe("mo");
    await undone(maker, changed.changeSetId);
    expect(await unitNow()).toBe("wk");

    const removed = await sent<SavedPage>(maker, "DELETE", url);
    await undone(maker, removed.changeSetId);
    expect(await unitNow()).toBe("wk");
  });
});
