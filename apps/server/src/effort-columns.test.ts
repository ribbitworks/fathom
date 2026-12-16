// SPDX-License-Identifier: Apache-2.0

// Tests for Effort columns against a migrated PostgreSQL server: added with a class of their own,
// required, efforts in hours kept and refused as the built-in Effort's are, kept on a private
// page, and what every type of column shares.

import {
  type Field,
  largestEffortHours,
  type PrivatePage,
} from "@fathom/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { errorOf, ok, startTestApp, type TestApp, unique } from "./test-app.ts";
import {
  addedColumnTests,
  type ColumnKind,
  describeClassedColumn,
  describeColumnValues,
} from "./test-added-columns.ts";

let test: TestApp;

beforeAll(async () => {
  test = await startTestApp();
});

afterAll(async () => {
  await test.close();
});

const effort: ColumnKind = {
  type: "effort",
  map: "efforts",
  name: "Fictional Rework",
  value: 12.5,
  changed: 40,
  inHistory: "12.5",
  changedInHistory: "40",
  noneInHistory: null,
  stored: { column: "number", value: 12.5 },
};

const {
  send,
  editor,
  valued,
  column: effortColumn,
  newPerson,
} = addedColumnTests(() => test, effort);

// First, while there is no one, so a column can be required from the start.
describe("a required Effort column", () => {
  it("refuses a person without an effort, and takes 0 hours as one", async () => {
    const { cookie } = await editor();
    const { field: required } = await ok<{ field: Field }>(
      await send(cookie, "POST", "/api/people/columns", {
        name: unique(effort.name),
        type: "effort",
        visibility: "general",
        required: true,
      }),
      201,
    );
    await test.approveLists();
    const missing = await send(cookie, "POST", "/api/people", newPerson());
    expect(errorOf(missing)).toBe(`${required.name} must be filled in.`);
    const { ids } = await ok<{ ids: string[] }>(
      await send(
        cookie,
        "POST",
        "/api/people",
        newPerson({ [required.id]: 0 }),
      ),
      201,
    );
    // Removed, so the people the other tests add need no effort in it.
    await ok(
      await send(cookie, "DELETE", `/api/people/${String(ids[0])}/draft`),
    );
    await ok(
      await send(cookie, "DELETE", `/api/people/columns/${required.id}`),
    );
    await test.approveLists();
  });
});

describe("adding Effort columns", () => {
  it("adds one with a class of its own, no list and no unit", async () => {
    const { cookie } = await editor();
    expect(
      await effortColumn(cookie, { visibility: "personal" }),
    ).toMatchObject({
      type: "effort",
      listId: null,
      visibility: "personal",
      multiple: false,
      unit: null,
    });
  });
});

describe("an effort", () => {
  it("is kept in hours to hundredths of an hour, as the built-in Effort is", async () => {
    const { cookie } = await editor();
    const { id: fieldId } = await effortColumn(cookie);
    const { ids } = await ok<{ ids: string[] }>(
      await send(
        cookie,
        "POST",
        "/api/people",
        newPerson({ [fieldId]: 7.456 }),
      ),
      201,
    );
    const { people } = await ok<{ people: { id: string; efforts?: object }[] }>(
      await send(cookie, "GET", "/api/people"),
    );
    const person = people.find(({ id }) => id === ids[0]);
    expect(person?.efforts).toEqual({ [fieldId]: 7.46 });
  });

  it("is refused past the largest, as the shared rule says", async () => {
    const { cookie } = await editor();
    const { id: fieldId } = await effortColumn(cookie);
    const person = await send(
      cookie,
      "POST",
      "/api/people",
      newPerson({ [fieldId]: largestEffortHours + 1 }),
    );
    expect(person.statusCode).toBe(400);
  });

  it("is kept in a private page's Effort column", async () => {
    const maker = await editor();
    const { page } = await ok<{ page: PrivatePage }>(
      await send(maker.cookie, "POST", "/api/private-pages", {
        name: unique("Fictional Page"),
        columns: [
          { name: "Title", type: "text", visibility: "general" },
          { name: "Rework", type: "effort", visibility: "general" },
        ],
      }),
      201,
    );
    const [title, rework] = page.columns.map(({ id }) => id);
    const saved = await ok<{ page: PrivatePage }>(
      await send(maker.cookie, "POST", `/api/private-pages/${page.id}/rows`, {
        texts: { [String(title)]: "Fictional Follow-up" },
        ...valued({ [String(rework)]: 16 }),
      }),
      201,
    );
    expect(saved.page.rows[0]?.efforts).toEqual({ [String(rework)]: 16 });
  });
});

describeColumnValues(() => test, effort);
describeClassedColumn(() => test, effort, "confidential");
describeClassedColumn(() => test, effort, "personal");
